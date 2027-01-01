/**
 * Stock Bloc: The Arena — Phase 2 Persistent Leaderboard Express Router
 *
 * Mounts at /api/v1/arena:
 *   GET  /api/v1/arena/leaderboard   — Public separate Human vs. AI Agent boards (honest empty states)
 *   GET  /api/v1/arena/runs/:runId   — Public verifiable run + Ed25519 receipt lookup
 *   GET  /api/v1/arena/profile/me    — Authenticated Human profile, @handle, rank & cross-device progress
 *   PUT  /api/v1/arena/profile/handle — Authenticated Human unique @handle reservation/update
 *   POST /api/v1/arena/runs          — Authenticated Human run submission (server replay + Ed25519 receipt)
 *   POST /api/v1/arena/runs/claim    — Authenticated Guest local runs claim/migration (server replay + dedupe)
 *   POST /api/v1/arena/agent/runs    — Free AI Agent submission (daily rate limit, server replay + Ed25519 receipt)
 *
 * Strict invariants:
 * - Zero x402 payment wall on Arena yet (free daily agent rate limit instead).
 * - Zero subscriptions, Stripe, credits, or registration funnel.
 * - Client can NEVER spoof participantType or bypass deterministic replay anti-cheat.
 */

import express, { type Request, type Response, type NextFunction } from 'express';
import { auth } from '../firebaseAdmin.js';
import { verifyHumanBearerToken } from '../qrDeviceAuth.js';
import {
  claimGuestArenaRuns,
  getAgentDailyLimit,
  getAgentIpDailyLimit,
  getArenaLeaderboard,
  getArenaVerifiedRunById,
  getDailyArenaChallengeInfo,
  getHumanArenaProfile,
  setHumanArenaHandle,
  submitAgentArenaRun,
  submitHumanArenaRun,
  type ArenaParticipantType,
} from './arenaLeaderboardService.js';
import {
  ARENA_RANKING_POLICY,
  type ArenaClaimedSummary,
} from '../../src/features/arena/arenaActionTape.js';

export interface ArenaRouterOptions {
  verifyIdToken?: (token: string) => Promise<{ uid: string; email?: string | null }>;
}

function extractClaimedSummary(body: any): ArenaClaimedSummary | null {
  if (!body || typeof body !== 'object') return null;
  const src =
    body.claimedSummary && typeof body.claimedSummary === 'object'
      ? body.claimedSummary
      : null;

  const summary: ArenaClaimedSummary = {};
  const sbIqRaw = src?.sbIqScore ?? body.sbIqScore;
  const gradeRaw = src?.grade ?? body.grade;
  const equityRaw = src?.endingEquity ?? body.endingEquity;
  const hashRaw = src?.finalReceiptHash ?? body.finalReceiptHash;
  const levelSeedRaw = src?.levelSeed ?? body.levelSeed;
  const starsRaw = src?.stars ?? body.stars;

  if (sbIqRaw !== undefined) summary.sbIqScore = Number(sbIqRaw);
  if (gradeRaw !== undefined) summary.grade = String(gradeRaw) as ArenaClaimedSummary['grade'];
  if (equityRaw !== undefined) summary.endingEquity = Number(equityRaw);
  if (hashRaw !== undefined) summary.finalReceiptHash = String(hashRaw);
  if (levelSeedRaw !== undefined) summary.levelSeed = Number(levelSeedRaw);
  if (starsRaw !== undefined) summary.stars = Number(starsRaw);

  return Object.keys(summary).length > 0 ? summary : null;
}

function resolveClientIp(req: Request): string {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(ip).trim();
}

export function createArenaLeaderboardRouter(options: ArenaRouterOptions = {}) {
  const router = express.Router();
  const verifyToken =
    options.verifyIdToken ??
    ((token: string) => verifyHumanBearerToken(token, (t) => auth.verifyIdToken(t)));

  async function requireHumanAuth(req: Request, res: Response, next: NextFunction) {
    res.setHeader('Cache-Control', 'no-store, private');
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        status: 'error',
        code: 'UNAUTHORIZED',
        error:
          'Sign in with Google, Apple, or Email to save your rank and @handle. Guest play remains 100% open without login.',
      });
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      return res.status(401).json({
        status: 'error',
        code: 'UNAUTHORIZED',
        error: 'Empty Firebase ID bearer token.',
      });
    }
    try {
      const decoded = await verifyToken(token);
      if (!decoded?.uid) {
        return res.status(401).json({
          status: 'error',
          code: 'INVALID_TOKEN',
          error: 'Invalid Firebase ID token.',
        });
      }
      (req as any).arenaHumanUser = {
        uid: String(decoded.uid),
        email: typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : null,
      };
      return next();
    } catch {
      return res.status(401).json({
        status: 'error',
        code: 'INVALID_TOKEN',
        error: 'Invalid or expired Firebase ID token. Please sign in again.',
      });
    }
  }

  // --------------------------------------------------------------------------
  // GET /api/v1/arena/leaderboard?board=human|agent&scenarioId=all|...&limit=50
  // --------------------------------------------------------------------------
  router.get('/leaderboard', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const rawBoard = String(req.query.board ?? 'human').trim().toLowerCase();
      if (rawBoard !== 'human' && rawBoard !== 'agent') {
        return res.status(400).json({
          status: 'error',
          code: 'INVALID_BOARD',
          error: 'Query param "board" must be "human" or "agent".',
        });
      }
      const board = rawBoard as ArenaParticipantType;
      const scenarioId =
        typeof req.query.scenarioId === 'string' ? req.query.scenarioId.trim() : 'all';
      const limit = req.query.limit ? Number(req.query.limit) : 50;

      const data = await getArenaLeaderboard({ board, scenarioId, limit });
      return res.status(200).json({
        status: 'ok',
        simulationOnly: true,
        ...data,
        agentPolicy: {
          dailyFreeRunsPerAgent: getAgentDailyLimit(),
          dailyFreeRunsPerIp: getAgentIpDailyLimit(),
          requiresX402Payment: false,
          submitEndpoint: '/api/v1/arena/agent/runs',
        },
      });
    } catch (err: any) {
      console.error('[ArenaLeaderboard] GET /leaderboard failed:', err?.message || err);
      return res.status(500).json({
        status: 'error',
        code: 'LEADERBOARD_UNAVAILABLE',
        error: 'Failed to load Arena leaderboard.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // GET /api/v1/arena/daily — Today's deterministic UTC Daily Challenge metadata
  // --------------------------------------------------------------------------
  router.get('/daily', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const daily = getDailyArenaChallengeInfo();
    return res.status(200).json({
      status: 'ok',
      simulationOnly: true,
      ...daily,
    });
  });

  // --------------------------------------------------------------------------
  // GET /api/v1/arena/runs/:runId — Public verifiable run + Ed25519 receipt
  // --------------------------------------------------------------------------
  router.get('/runs/:runId', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const run = await getArenaVerifiedRunById(req.params.runId);
      if (!run) {
        return res.status(404).json({
          status: 'error',
          code: 'RUN_NOT_FOUND',
          error: 'Verified Arena run not found.',
        });
      }
      const { ownerUid: _privateUid, ...publicRun } = run;
      return res.status(200).json({
        status: 'ok',
        run: publicRun,
        verifyReceiptUrl: `/api/v1/receipts/verify?receiptId=${encodeURIComponent(run.receiptId)}`,
        publicKeyUrl: '/.well-known/receipts-pubkey.json',
      });
    } catch (err: any) {
      console.error('[ArenaLeaderboard] GET /runs/:runId failed:', err?.message || err);
      return res.status(500).json({
        status: 'error',
        code: 'RUN_LOOKUP_FAILED',
        error: 'Failed to retrieve verified Arena run.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // GET /api/v1/arena/profile/me — Signed-in Human cross-device profile & rank
  // --------------------------------------------------------------------------
  router.get('/profile/me', requireHumanAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).arenaHumanUser as { uid: string; email: string | null };
      const data = await getHumanArenaProfile(user.uid);
      return res.status(200).json({
        status: 'ok',
        simulationOnly: true,
        ...data,
      });
    } catch (err: any) {
      console.error('[ArenaLeaderboard] GET /profile/me failed:', err?.message || err);
      return res.status(500).json({
        status: 'error',
        code: 'PROFILE_FETCH_FAILED',
        error: 'Failed to load your Arena profile.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // PUT /api/v1/arena/profile/handle — Reserve / update unique public @handle
  // --------------------------------------------------------------------------
  router.put('/profile/handle', requireHumanAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).arenaHumanUser as { uid: string; email: string | null };
      const result = await setHumanArenaHandle(user.uid, req.body?.handle);
      if ('error' in result) {
        return res.status(result.status).json({
          status: 'error',
          code: result.code,
          error: result.error,
        });
      }
      return res.status(200).json({
        status: 'ok',
        profile: result.profile,
        rank: result.rank,
      });
    } catch (err: any) {
      console.error('[ArenaLeaderboard] PUT /profile/handle failed:', err?.message || err);
      return res.status(500).json({
        status: 'error',
        code: 'HANDLE_UPDATE_FAILED',
        error: 'Failed to update handle.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // POST /api/v1/arena/runs — Authenticated Human verified run submission
  // --------------------------------------------------------------------------
  router.post('/runs', requireHumanAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).arenaHumanUser as { uid: string; email: string | null };
      const result = await submitHumanArenaRun({
        uid: user.uid,
        actionTape: req.body?.actionTape,
        claimedSummary: extractClaimedSummary(req.body),
        handle: req.body?.handle,
        clientRunId:
          typeof req.body?.clientRunId === 'string' ? req.body.clientRunId : null,
      });

      if ('error' in result) {
        return res.status(result.status).json({
          status: 'error',
          code: result.code,
          error: result.error,
          ...(result.expected ? { expected: result.expected } : {}),
          ...(result.claimed ? { claimed: result.claimed } : {}),
        });
      }

      const { ownerUid: _uid, actionTape: _tape, ...publicRun } = result.run;
      return res.status(result.duplicate ? 200 : 201).json({
        status: 'ok',
        duplicate: Boolean(result.duplicate),
        board: 'human',
        rank: result.rank,
        run: publicRun,
        profile: result.profile,
        levelProgress: result.levelProgress,
        starEvaluation: result.starEvaluation,
        receipt: result.receipt,
        rankingPolicy: ARENA_RANKING_POLICY,
        verifyReceiptUrl: `/api/v1/receipts/verify?receiptId=${encodeURIComponent(result.receipt.receiptId)}`,
      });
    } catch (err: any) {
      console.error('[ArenaLeaderboard] POST /runs failed:', err?.message || err);
      return res.status(500).json({
        status: 'error',
        code: 'RUN_SUBMISSION_FAILED',
        error: 'Failed to verify and persist Arena run.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // POST /api/v1/arena/runs/claim — Migrate local guest runs after login
  // --------------------------------------------------------------------------
  router.post('/runs/claim', requireHumanAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).arenaHumanUser as { uid: string; email: string | null };
      const rawRuns = Array.isArray(req.body?.runs) ? req.body.runs : [];
      const normalized = rawRuns.map((item: any) => ({
        clientRunId: typeof item?.clientRunId === 'string' ? item.clientRunId : undefined,
        actionTape: item?.actionTape,
        claimedSummary: extractClaimedSummary(item),
      }));

      const result = await claimGuestArenaRuns({
        uid: user.uid,
        handle: req.body?.handle,
        runs: normalized,
      });

      if ('error' in result) {
        return res.status(result.status).json({
          status: 'error',
          code: result.code,
          error: result.error,
        });
      }

      // If every submitted guest run was rejected for tampering/invalidity and none claimed/deduped, return 422
      const allRejected =
        result.claimed.length === 0 &&
        result.skippedDuplicates.length === 0 &&
        result.rejected.length > 0;
      const statusCode = allRejected
        ? result.rejected.some(
            (r) => r.code === 'TAMPERED_SCORE' || r.code === 'TAMPERED_LEVEL_SEED'
          )
          ? 422
          : result.rejected.some((r) => r.code === 'LEVEL_LOCKED')
          ? 403
          : 400
        : 200;

      return res.status(statusCode).json({
        status: allRejected ? 'error' : 'ok',
        ...(allRejected ? { code: result.rejected[0].code, error: result.rejected[0].error } : {}),
        board: 'human',
        claimed: result.claimed,
        skippedDuplicates: result.skippedDuplicates,
        rejected: result.rejected,
        profile: result.profile,
        levelProgress: result.levelProgress,
        rank: result.rank,
      });
    } catch (err: any) {
      console.error('[ArenaLeaderboard] POST /runs/claim failed:', err?.message || err);
      return res.status(500).json({
        status: 'error',
        code: 'CLAIM_FAILED',
        error: 'Failed to claim local guest runs.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // POST /api/v1/arena/agent/runs — Machine AI Agent board (free daily cap, no x402 yet)
  // --------------------------------------------------------------------------
  router.post('/agent/runs', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const result = await submitAgentArenaRun({
        agentId: req.body?.agentId,
        handle: req.body?.handle,
        modelLabel: req.body?.modelLabel,
        actionTape: req.body?.actionTape,
        claimedSummary: extractClaimedSummary(req.body),
        clientIp: resolveClientIp(req),
      });

      if ('error' in result) {
        if (result.status === 429 && result.rateLimit) {
          const secsUntilReset = Math.max(
            60,
            Math.ceil((Date.parse(result.rateLimit.resetAtUtc) - Date.now()) / 1000)
          );
          res.setHeader('Retry-After', String(secsUntilReset));
        }
        return res.status(result.status).json({
          status: 'error',
          code: result.code,
          error: result.error,
          ...(result.rateLimit ? { rateLimit: result.rateLimit } : {}),
          ...(result.expected ? { expected: result.expected } : {}),
          ...(result.claimed ? { claimed: result.claimed } : {}),
        });
      }

      const { ownerUid: _uid, actionTape: _tape, ...publicRun } = result.run;
      return res.status(201).json({
        status: 'ok',
        board: 'agent',
        rank: result.rank,
        run: publicRun,
        profile: result.profile,
        receipt: result.receipt,
        rateLimit: result.rateLimit,
        rankingPolicy: ARENA_RANKING_POLICY,
        verifyReceiptUrl: `/api/v1/receipts/verify?receiptId=${encodeURIComponent(result.receipt.receiptId)}`,
      });
    } catch (err: any) {
      console.error('[ArenaLeaderboard] POST /agent/runs failed:', err?.message || err);
      return res.status(500).json({
        status: 'error',
        code: 'AGENT_RUN_SUBMISSION_FAILED',
        error: 'Failed to verify and persist AI Agent Arena run.',
      });
    }
  });

  return router;
}
