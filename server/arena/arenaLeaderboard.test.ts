import fs from 'fs';
import path from 'path';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createArenaLeaderboardRouter } from './arenaLeaderboardRouter.js';
import { clearArenaLeaderboardStoreForTest } from './arenaLeaderboardService.js';
import {
  clearVerifiedReceiptsStore,
  verifyDeliveryReceipt,
} from '../verifiedReceiptsService.js';
import {
  ARENA_ACTION_TAPE_VERSION,
  replayArenaActionTape,
  type ArenaActionTape,
} from '../../src/features/arena/arenaActionTape.js';
import {
  PLACEMENT_TRIAL_SCENARIO_ID,
  PLACEMENT_TRIAL_SEED,
  computeDailyChallengeSeed,
  computeLevelSeed,
  getDailyScenarioId,
  getTodayUtcDateString,
} from '../../src/features/arena/arenaLevels.js';

function buildDisciplinedBreakoutTape(): ArenaActionTape {
  return {
    version: ARENA_ACTION_TAPE_VERSION,
    scenarioId: 'breakout-trap',
    endTick: 65,
    endReason: 'MANUAL',
    events: [
      { tick: 0, kind: 'CONFIG', sizePct: 25, stopLossPct: 2, takeProfitPct: 4 },
      { tick: 0, kind: 'ORDER', action: 'HOLD' },
      { tick: 1, kind: 'ORDER', action: 'HOLD' },
      { tick: 45, kind: 'ORDER', action: 'BUY' },
    ],
  };
}

function buildRecklessYoloProfitTape(): ArenaActionTape {
  return {
    version: ARENA_ACTION_TAPE_VERSION,
    scenarioId: 'breakout-trap',
    endTick: 15,
    endReason: 'MANUAL',
    events: [
      { tick: 0, kind: 'CONFIG', sizePct: 100, stopLossPct: null, takeProfitPct: null },
      { tick: 0, kind: 'ORDER', action: 'BUY' },
      { tick: 12, kind: 'ORDER', action: 'CLOSE' },
    ],
  };
}

function buildLiquiditySweepDisciplinedTape(): ArenaActionTape {
  return {
    version: ARENA_ACTION_TAPE_VERSION,
    scenarioId: 'liquidity-sweep',
    endTick: 60,
    endReason: 'MANUAL',
    events: [
      { tick: 0, kind: 'CONFIG', sizePct: 25, stopLossPct: 2, takeProfitPct: 4 },
      { tick: 2, kind: 'ORDER', action: 'HOLD' },
      { tick: 10, kind: 'ORDER', action: 'HOLD' },
      { tick: 28, kind: 'ORDER', action: 'BUY' },
    ],
  };
}

function buildVolatilitySqueezeTimerTape(): ArenaActionTape {
  return {
    version: ARENA_ACTION_TAPE_VERSION,
    scenarioId: 'volatility-squeeze',
    endTick: 90,
    endReason: 'TIMER',
    events: [
      { tick: 0, kind: 'CONFIG', sizePct: 25, stopLossPct: 2, takeProfitPct: 4 },
      { tick: 4, kind: 'ORDER', action: 'HOLD' },
      { tick: 12, kind: 'ORDER', action: 'HOLD' },
      { tick: 48, kind: 'ORDER', action: 'SELL' },
    ],
  };
}

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/v1/arena',
    createArenaLeaderboardRouter({
      verifyIdToken: async (token: string) => {
        if (token.startsWith('valid-human-')) {
          const uid = token.slice('valid-human-'.length);
          return { uid, email: `${uid}@example.com` };
        }
        throw new Error('Invalid token');
      },
    })
  );
  return app;
}

describe('Stock Bloc: The Arena — Phase 2 Persistent Leaderboard, Replay Anti-Cheat & Security', () => {
  beforeEach(() => {
    clearArenaLeaderboardStoreForTest();
    clearVerifiedReceiptsStore();
  });

  afterEach(() => {
    clearArenaLeaderboardStoreForTest();
    clearVerifiedReceiptsStore();
  });

  it('starts with honest empty Human and AI Agent boards (zero synthetic data) and declares SB IQ ranking policy', async () => {
    const app = createTestApp();

    const humanRes = await request(app).get('/api/v1/arena/leaderboard?board=human');
    expect(humanRes.status).toBe(200);
    expect(humanRes.body.board).toBe('human');
    expect(humanRes.body.entries).toEqual([]);
    expect(humanRes.body.totalParticipants).toBe(0);
    expect(humanRes.body.rankingPolicy.primaryMetric).toBe('verified_sb_iq');
    expect(humanRes.body.rankingPolicy.rankedByEquity).toBe(false);
    expect(humanRes.body.agentPolicy.requiresX402Payment).toBe(false);

    const agentRes = await request(app).get('/api/v1/arena/leaderboard?board=agent');
    expect(agentRes.status).toBe(200);
    expect(agentRes.body.board).toBe('agent');
    expect(agentRes.body.entries).toEqual([]);
    expect(agentRes.body.totalParticipants).toBe(0);

    const badBoard = await request(app).get('/api/v1/arena/leaderboard?board=bots');
    expect(badBoard.status).toBe(400);
    expect(badBoard.body.code).toBe('INVALID_BOARD');
  });

  it('deterministically replays all 3 scenarios, signs verifiable Ed25519 receipts, and strictly separates Human vs AI Agent boards', async () => {
    const app = createTestApp();

    // Unauthenticated human run submission must fail with 401
    const unauthRes = await request(app)
      .post('/api/v1/arena/runs')
      .send({ actionTape: buildDisciplinedBreakoutTape() });
    expect(unauthRes.status).toBe(401);

    // 1. Authenticated Human submits a disciplined Breakout Trap run (even if spoofing participantType: "agent")
    const humanTape = buildDisciplinedBreakoutTape();
    const expectedHuman = replayArenaActionTape(humanTape);
    expect(expectedHuman.ok).toBe(true);
    if (!expectedHuman.ok) return;

    const humanSubmit = await request(app)
      .post('/api/v1/arena/runs')
      .set('Authorization', 'Bearer valid-human-uid_alice')
      .send({
        handle: 'Alice_Risk',
        participantType: 'agent', // spoof attempt MUST be ignored
        actionTape: humanTape,
        claimedSummary: {
          sbIqScore: expectedHuman.report.sbIqScore,
          grade: expectedHuman.report.grade,
          endingEquity: expectedHuman.endingEquity,
          finalReceiptHash: expectedHuman.report.finalReceiptHash,
        },
      });

    expect(humanSubmit.status).toBe(201);
    expect(humanSubmit.body.board).toBe('human');
    expect(humanSubmit.body.rank).toBe(1);
    expect(humanSubmit.body.run.participantType).toBe('human');
    expect(humanSubmit.body.run.handle).toBe('Alice_Risk');
    expect(humanSubmit.body.run.sbIqScore).toBe(expectedHuman.report.sbIqScore);
    expect(humanSubmit.body.receipt.receiptId).toMatch(/^rcpt_/);
    expect(humanSubmit.body.receipt.signature).toBeTruthy();

    // Verify the Ed25519 cryptographic signature directly against verifiedReceiptsService
    const verifyHumanReceipt = await verifyDeliveryReceipt({
      receipt: humanSubmit.body.receipt,
    });
    expect(verifyHumanReceipt.verified).toBe(true);
    expect(verifyHumanReceipt.signatureValid).toBe(true);

    // Public run lookup strips private ownerUid
    const runLookup = await request(app).get(
      `/api/v1/arena/runs/${humanSubmit.body.run.runId}`
    );
    expect(runLookup.status).toBe(200);
    expect(runLookup.body.run.ownerUid).toBeUndefined();
    expect(runLookup.body.run.receiptId).toBe(humanSubmit.body.receipt.receiptId);

    // 2. AI Agent submits Liquidity Sweep + Volatility Squeeze (even if spoofing participantType: "human")
    const agentSubmit = await request(app)
      .post('/api/v1/arena/agent/runs')
      .send({
        agentId: 'aegis-bot-v2',
        handle: 'AegisBotV2',
        modelLabel: 'Gemini 2.5 Pro',
        participantType: 'human', // spoof attempt MUST be ignored
        actionTape: buildLiquiditySweepDisciplinedTape(),
      });
    expect(agentSubmit.status).toBe(201);
    expect(agentSubmit.body.board).toBe('agent');
    expect(agentSubmit.body.run.participantType).toBe('agent');
    expect(agentSubmit.body.run.modelLabel).toBe('Gemini 2.5 Pro');
    expect(agentSubmit.body.rateLimit.remaining).toBe(4);

    const agentSubmit2 = await request(app)
      .post('/api/v1/arena/agent/runs')
      .send({
        agentId: 'aegis-bot-v2',
        handle: 'AegisBotV2',
        modelLabel: 'Gemini 2.5 Pro',
        actionTape: buildVolatilitySqueezeTimerTape(),
      });
    expect(agentSubmit2.status).toBe(201);
    expect(agentSubmit2.body.profile.scenariosCleared).toEqual(
      expect.arrayContaining(['liquidity-sweep', 'volatility-squeeze'])
    );

    const verifyAgentReceipt = await verifyDeliveryReceipt({
      receipt: agentSubmit2.body.receipt,
    });
    expect(verifyAgentReceipt.verified).toBe(true);
    expect(verifyAgentReceipt.signatureValid).toBe(true);

    // Verify strict board separation: Humans board has ONLY Alice_Risk, Agents board has ONLY AegisBotV2
    const humanBoard = await request(app).get('/api/v1/arena/leaderboard?board=human');
    expect(humanBoard.body.entries).toHaveLength(1);
    expect(humanBoard.body.entries[0].handle).toBe('Alice_Risk');
    expect(humanBoard.body.entries[0].participantType).toBe('human');

    const agentBoard = await request(app).get('/api/v1/arena/leaderboard?board=agent');
    expect(agentBoard.body.entries).toHaveLength(1);
    expect(agentBoard.body.entries[0].handle).toBe('AegisBotV2');
    expect(agentBoard.body.entries[0].participantType).toBe('agent');
  });

  it('hard-rejects tampered scores (HTTP 422) and invalid action tapes (HTTP 400) without persisting anything', async () => {
    const app = createTestApp();
    const recklessTape = buildRecklessYoloProfitTape();
    const replayed = replayArenaActionTape(recklessTape);
    expect(replayed.ok).toBe(true);
    if (!replayed.ok) return;
    expect(replayed.report.sbIqScore).toBeLessThanOrEqual(62);

    // Tampered Human score (claims SB IQ 100 / Grade S on a YOLO Discipline-Capped tape)
    const tamperedHuman = await request(app)
      .post('/api/v1/arena/runs')
      .set('Authorization', 'Bearer valid-human-uid_cheater')
      .send({
        handle: 'FakeScoreBro',
        actionTape: recklessTape,
        claimedSummary: {
          sbIqScore: 100,
          grade: 'S',
          endingEquity: 999_999,
        },
      });
    expect(tamperedHuman.status).toBe(422);
    expect(tamperedHuman.body.code).toBe('TAMPERED_SCORE');
    expect(tamperedHuman.body.expected.sbIqScore).toBe(replayed.report.sbIqScore);

    // Tampered AI Agent score (top-level spoofed sbIqScore: 99)
    const tamperedAgent = await request(app)
      .post('/api/v1/arena/agent/runs')
      .send({
        agentId: 'rogue-bot-1',
        handle: 'RogueBot',
        actionTape: recklessTape,
        sbIqScore: 99,
      });
    expect(tamperedAgent.status).toBe(422);
    expect(tamperedAgent.body.code).toBe('TAMPERED_SCORE');

    // Invalid action tapes (non-monotonic ticks, out-of-range size, bad TIMER endTick)
    const nonMonotonic = await request(app)
      .post('/api/v1/arena/agent/runs')
      .send({
        agentId: 'rogue-bot-2',
        handle: 'BadTapeBot',
        actionTape: {
          version: 1,
          scenarioId: 'breakout-trap',
          endTick: 20,
          endReason: 'MANUAL',
          events: [
            { tick: 10, kind: 'ORDER', action: 'BUY' },
            { tick: 5, kind: 'ORDER', action: 'CLOSE' },
          ],
        },
      });
    expect(nonMonotonic.status).toBe(400);
    expect(nonMonotonic.body.code).toBe('TAMPERED_ACTION_TAPE');

    const badSize = await request(app)
      .post('/api/v1/arena/runs')
      .set('Authorization', 'Bearer valid-human-uid_cheater')
      .send({
        actionTape: {
          version: 1,
          scenarioId: 'breakout-trap',
          endTick: 10,
          endReason: 'MANUAL',
          events: [{ tick: 0, kind: 'CONFIG', sizePct: 500, stopLossPct: 2, takeProfitPct: 4 }],
        },
      });
    expect(badSize.status).toBe(400);
    expect(badSize.body.code).toBe('TAMPERED_ACTION_TAPE');

    // Confirm ZERO tampered runs polluted either board
    const humanBoard = await request(app).get('/api/v1/arena/leaderboard?board=human');
    const agentBoard = await request(app).get('/api/v1/arena/leaderboard?board=agent');
    expect(humanBoard.body.entries).toEqual([]);
    expect(agentBoard.body.entries).toEqual([]);
  });

  it('ranks strictly by Verified SB IQ rather than raw fake equity (Disciplined SAFE beats higher-equity YOLO)', async () => {
    const app = createTestApp();

    const yoloRes = await request(app)
      .post('/api/v1/arena/runs')
      .set('Authorization', 'Bearer valid-human-uid_yolo')
      .send({
        handle: 'YoloChaser',
        actionTape: buildRecklessYoloProfitTape(),
      });
    expect(yoloRes.status).toBe(201);

    const safeRes = await request(app)
      .post('/api/v1/arena/runs')
      .set('Authorization', 'Bearer valid-human-uid_safe')
      .send({
        handle: 'SafeCommander',
        actionTape: buildDisciplinedBreakoutTape(),
      });
    expect(safeRes.status).toBe(201);

    // Confirm YOLO made higher raw fake equity, yet SAFE has far higher verified SB IQ and ranks #1!
    expect(yoloRes.body.run.endingEquity).toBeGreaterThan(safeRes.body.run.endingEquity);
    expect(safeRes.body.run.sbIqScore).toBeGreaterThan(yoloRes.body.run.sbIqScore);
    expect(yoloRes.body.run.sbIqScore).toBeLessThanOrEqual(62);

    const board = await request(app).get('/api/v1/arena/leaderboard?board=human');
    expect(board.body.entries).toHaveLength(2);
    expect(board.body.entries[0].handle).toBe('SafeCommander');
    expect(board.body.entries[0].rank).toBe(1);
    expect(board.body.entries[1].handle).toBe('YoloChaser');
    expect(board.body.entries[1].rank).toBe(2);
  });

  it('enforces unique case-insensitive @handles, rejects reserved names, and propagates renamed handles to leaderboard', async () => {
    const app = createTestApp();

    // Reserved handle rejected
    const reserved = await request(app)
      .put('/api/v1/arena/profile/handle')
      .set('Authorization', 'Bearer valid-human-uid_one')
      .send({ handle: 'Aegis' });
    expect(reserved.status).toBe(400);
    expect(reserved.body.code).toBe('INVALID_HANDLE');

    // Reserve handle + submit run
    const okHandle = await request(app)
      .put('/api/v1/arena/profile/handle')
      .set('Authorization', 'Bearer valid-human-uid_one')
      .send({ handle: 'SharpPilot' });
    expect(okHandle.status).toBe(200);
    expect(okHandle.body.profile.handle).toBe('SharpPilot');

    await request(app)
      .post('/api/v1/arena/runs')
      .set('Authorization', 'Bearer valid-human-uid_one')
      .send({ actionTape: buildDisciplinedBreakoutTape() });

    // Second user trying same handle (different case) rejected with 409
    const conflict = await request(app)
      .put('/api/v1/arena/profile/handle')
      .set('Authorization', 'Bearer valid-human-uid_two')
      .send({ handle: 'sharppilot' });
    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe('HANDLE_TAKEN');

    // AI Agent trying same human handle also rejected with 409
    const agentConflict = await request(app)
      .post('/api/v1/arena/agent/runs')
      .send({
        agentId: 'bot-stealer',
        handle: 'SHARPPILOT',
        actionTape: buildDisciplinedBreakoutTape(),
      });
    expect(agentConflict.status).toBe(409);
    expect(agentConflict.body.code).toBe('HANDLE_TAKEN');

    // Rename propagates to Human leaderboard immediately
    const rename = await request(app)
      .put('/api/v1/arena/profile/handle')
      .set('Authorization', 'Bearer valid-human-uid_one')
      .send({ handle: 'SharpPilotV2' });
    expect(rename.status).toBe(200);

    const board = await request(app).get('/api/v1/arena/leaderboard?board=human');
    expect(board.body.entries[0].handle).toBe('SharpPilotV2');
  });

  it('migrates/claims local guest runs after login with server replay verification, tamper rejection, and idempotent dedupe', async () => {
    const app = createTestApp();

    const validTape1 = buildDisciplinedBreakoutTape();
    const validTape2 = buildLiquiditySweepDisciplinedTape();
    const recklessTape = buildRecklessYoloProfitTape();

    // Claim batch with 2 valid runs + 1 tampered guest run
    const claimRes = await request(app)
      .post('/api/v1/arena/runs/claim')
      .set('Authorization', 'Bearer valid-human-uid_migrator')
      .send({
        handle: 'GuestTurnedPro',
        runs: [
          { clientRunId: 'guest-run-1', actionTape: validTape1 },
          { clientRunId: 'guest-run-2', actionTape: validTape2 },
          {
            clientRunId: 'guest-run-tampered',
            actionTape: recklessTape,
            claimedSummary: { sbIqScore: 98, grade: 'S' },
          },
        ],
      });

    expect(claimRes.status).toBe(200);
    expect(claimRes.body.claimed).toHaveLength(2);
    expect(claimRes.body.rejected).toHaveLength(1);
    expect(claimRes.body.rejected[0].code).toBe('TAMPERED_SCORE');
    expect(claimRes.body.profile.verifiedRunsCount).toBe(2);
    expect(claimRes.body.rank).toBe(1);

    // Re-claiming the exact same guest runs must deduplicate (never double-count!)
    const retryClaim = await request(app)
      .post('/api/v1/arena/runs/claim')
      .set('Authorization', 'Bearer valid-human-uid_migrator')
      .send({
        runs: [
          { clientRunId: 'guest-run-1', actionTape: validTape1 },
          { clientRunId: 'guest-run-2', actionTape: validTape2 },
        ],
      });

    expect(retryClaim.status).toBe(200);
    expect(retryClaim.body.claimed).toHaveLength(0);
    expect(retryClaim.body.skippedDuplicates).toEqual(['guest-run-1', 'guest-run-2']);
    expect(retryClaim.body.profile.verifiedRunsCount).toBe(2);

    // Profile cross-device fetch reflects claimed progress
    const meRes = await request(app)
      .get('/api/v1/arena/profile/me')
      .set('Authorization', 'Bearer valid-human-uid_migrator');
    expect(meRes.status).toBe(200);
    expect(meRes.body.profile.handle).toBe('GuestTurnedPro');
    expect(meRes.body.profile.scenariosCleared).toHaveLength(2);
    expect(meRes.body.recentRuns).toHaveLength(2);
  });

  it('enforces daily free AI Agent rate limit (5 runs/agent/UTC day -> 429 on 6th) with zero x402 payment wall', async () => {
    const app = createTestApp();
    const tape = buildDisciplinedBreakoutTape();

    for (let i = 1; i <= 5; i++) {
      const res = await request(app)
        .post('/api/v1/arena/agent/runs')
        .send({
          agentId: 'rate-limit-bot',
          handle: 'RateLimitBot',
          actionTape: tape,
        });
      expect(res.status).toBe(201);
      expect(res.body.rateLimit.used).toBe(i);
      expect(res.body.rateLimit.remaining).toBe(5 - i);
      expect(res.body.rateLimit.tier).toBe('free_daily_no_x402');
      expect(res.body.receipt.amountUsd).toBe(0);
    }

    const sixth = await request(app)
      .post('/api/v1/arena/agent/runs')
      .send({
        agentId: 'rate-limit-bot',
        handle: 'RateLimitBot',
        actionTape: tape,
      });
    expect(sixth.status).toBe(429);
    expect(sixth.body.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(sixth.body.rateLimit.remaining).toBe(0);
    expect(sixth.headers['retry-after']).toBeDefined();
  });

  it('locks all Arena Phase 2 collections in firestore.rules so clients can never forge scores, ranks, handles, or agent profiles', () => {
    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    const rules = fs.readFileSync(rulesPath, 'utf8');

    expect(rules).toMatch(
      /match\s+\/arena_runs\/\{runId\}[\s\S]*?allow\s+read:\s*if\s+true;[\s\S]*?allow\s+write:\s*if\s+false;/
    );
    expect(rules).toMatch(
      /match\s+\/arena_leaderboard\/\{entryId\}[\s\S]*?allow\s+read:\s*if\s+true;[\s\S]*?allow\s+write:\s*if\s+false;/
    );
    expect(rules).toMatch(
      /match\s+\/arena_handles\/\{handleKey\}[\s\S]*?allow\s+read:\s*if\s+true;[\s\S]*?allow\s+write:\s*if\s+false;/
    );
    expect(rules).toMatch(
      /match\s+\/arena_rate_limits\/\{limitKey\}[\s\S]*?allow\s+read,\s*write:\s*if\s+false;/
    );
    expect(rules).toMatch(
      /match\s+\/arena_profiles\/\{profileId\}[\s\S]*?allow\s+create,\s*delete:\s*if\s+false;[\s\S]*?resource\.data\.participantType\s*==\s*'human'[\s\S]*?resource\.data\.ownerUid\s*==\s*request\.auth\.uid[\s\S]*?affectedKeys\(\)\.hasOnly\(\['isPublic',\s*'bio'\]\)/
    );
  });

  it('verifies deterministic level seeds, sequential unlocks, 3-star mastery, and rejects tampered seeds (422) and locked level skips (403)', async () => {
    const app = createTestApp();

    // 1. Tampered levelSeed rejected with 422 TAMPERED_LEVEL_SEED
    const badSeedRes = await request(app)
      .post('/api/v1/arena/runs')
      .set('Authorization', 'Bearer valid-human-lvl-player')
      .send({
        handle: 'LevelPilot1',
        actionTape: {
          version: ARENA_ACTION_TAPE_VERSION,
          scenarioId: 'level-1',
          levelSeed: 9999999,
          endTick: 40,
          endReason: 'MANUAL',
          events: [
            { tick: 4, kind: 'ORDER', action: 'HOLD' },
            { tick: 15, kind: 'ORDER', action: 'HOLD' },
          ],
        },
      });
    expect(badSeedRes.status).toBe(422);
    expect(badSeedRes.body.code).toBe('TAMPERED_LEVEL_SEED');

    // 2. Trying to submit locked Level 5 while only Level 1 is unlocked -> 403 LEVEL_LOCKED
    const lockedRes = await request(app)
      .post('/api/v1/arena/runs')
      .set('Authorization', 'Bearer valid-human-lvl-player')
      .send({
        handle: 'LevelPilot1',
        actionTape: {
          version: ARENA_ACTION_TAPE_VERSION,
          scenarioId: 'level-5',
          levelSeed: computeLevelSeed(5),
          endTick: 40,
          endReason: 'MANUAL',
          events: [
            { tick: 4, kind: 'ORDER', action: 'HOLD' },
            { tick: 15, kind: 'ORDER', action: 'HOLD' },
          ],
        },
      });
    expect(lockedRes.status).toBe(403);
    expect(lockedRes.body.code).toBe('LEVEL_LOCKED');

    // 3a. HOLD-only (0 entries) on Level 1 does NOT pass or unlock Level 2 on the server
    const holdExploitRes = await request(app)
      .post('/api/v1/arena/runs')
      .set('Authorization', 'Bearer valid-human-lvl-player')
      .send({
        handle: 'LevelPilot1',
        actionTape: {
          version: ARENA_ACTION_TAPE_VERSION,
          scenarioId: 'level-1',
          levelSeed: computeLevelSeed(1),
          endTick: 45,
          endReason: 'MANUAL',
          events: [
            { tick: 4, kind: 'ORDER', action: 'HOLD' },
            { tick: 16, kind: 'ORDER', action: 'HOLD' },
          ],
        },
      });
    expect(holdExploitRes.status).toBe(201);
    expect(holdExploitRes.body.starEvaluation.passed).toBe(false);
    expect(holdExploitRes.body.starEvaluation.failedGate).toBe('NO_ENTRIES');
    expect(holdExploitRes.body.levelProgress.highestUnlockedLevel).toBe(1);
    expect(holdExploitRes.body.profile.scenariosCleared).not.toContain('level-1');

    // 3b. Early-End (<30s) even with a BUY entry does NOT pass, unlock, or count as cleared
    const earlyEndRes = await request(app)
      .post('/api/v1/arena/runs')
      .set('Authorization', 'Bearer valid-human-lvl-player')
      .send({
        handle: 'LevelPilot1',
        actionTape: {
          version: ARENA_ACTION_TAPE_VERSION,
          scenarioId: 'level-1',
          levelSeed: computeLevelSeed(1),
          endTick: 15,
          endReason: 'MANUAL',
          events: [
            { tick: 0, kind: 'CONFIG', sizePct: 25, stopLossPct: 2, takeProfitPct: 4 },
            { tick: 4, kind: 'ORDER', action: 'BUY' },
          ],
        },
      });
    expect(earlyEndRes.status).toBe(201);
    expect(earlyEndRes.body.starEvaluation.passed).toBe(false);
    expect(earlyEndRes.body.starEvaluation.failedGate).toBe('ENDED_TOO_EARLY');
    expect(earlyEndRes.body.levelProgress.highestUnlockedLevel).toBe(1);
    expect(earlyEndRes.body.profile.scenariosCleared).not.toContain('level-1');

    // 3c. Clearing Level 1 with legit BUY/SL/TP/HOLD strategy past >= 30s unlocks Level 2, marks cleared, and signs Ed25519 receipt
    const lvl1Tape: ArenaActionTape = {
      version: ARENA_ACTION_TAPE_VERSION,
      scenarioId: 'level-1',
      levelSeed: computeLevelSeed(1),
      endTick: 52,
      endReason: 'MANUAL',
      events: [
        { tick: 0, kind: 'CONFIG', sizePct: 25, stopLossPct: 2, takeProfitPct: 4 },
        { tick: 4, kind: 'ORDER', action: 'HOLD' },
        { tick: 16, kind: 'ORDER', action: 'HOLD' },
        { tick: 36, kind: 'ORDER', action: 'BUY' },
      ],
    };
    const lvl1Res = await request(app)
      .post('/api/v1/arena/runs')
      .set('Authorization', 'Bearer valid-human-lvl-player')
      .send({ handle: 'LevelPilot1', actionTape: lvl1Tape });
    expect(lvl1Res.status).toBe(201);
    expect(lvl1Res.body.starEvaluation.passed).toBe(true);
    expect(lvl1Res.body.starEvaluation.stars).toBeGreaterThanOrEqual(2);
    expect(lvl1Res.body.levelProgress.highestUnlockedLevel).toBe(2);
    expect(lvl1Res.body.levelProgress.completedLevels['1'].verified).toBe(true);
    expect(lvl1Res.body.profile.scenariosCleared).toContain('level-1');
    const verifyLvl1Receipt = await verifyDeliveryReceipt({
      receipt: lvl1Res.body.receipt,
    });
    expect(verifyLvl1Receipt.verified).toBe(true);
    expect(verifyLvl1Receipt.signatureValid).toBe(true);

    // 4. Cross-device profile/me returns authoritative levelProgress
    const profileRes = await request(app)
      .get('/api/v1/arena/profile/me')
      .set('Authorization', 'Bearer valid-human-lvl-player');
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.levelProgress.highestUnlockedLevel).toBe(2);
    expect(profileRes.body.levelProgress.completedLevels['1'].stars).toBeGreaterThanOrEqual(2);
  });

  it('verifies 1-round Placement Trial tier skip, UTC Daily Challenge endpoint, and ordered guest level claim migration', async () => {
    const app = createTestApp();

    // GET /api/v1/arena/daily returns today's deterministic UTC challenge
    const dailyInfoRes = await request(app).get('/api/v1/arena/daily');
    expect(dailyInfoRes.status).toBe(200);
    expect(dailyInfoRes.body.dateUtc).toBe(getTodayUtcDateString());
    expect(dailyInfoRes.body.challenge.seed).toBe(
      computeDailyChallengeSeed(getTodayUtcDateString())
    );

    // Guest played Placement Trial + Level 201 + Today's Daily locally with legit BUY/SL/TP/HOLD -> claims on login in one batch
    const placementTape: ArenaActionTape = {
      version: ARENA_ACTION_TAPE_VERSION,
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      levelSeed: PLACEMENT_TRIAL_SEED,
      endTick: 52,
      endReason: 'MANUAL',
      events: [
        { tick: 0, kind: 'CONFIG', sizePct: 25, stopLossPct: 2, takeProfitPct: 4 },
        { tick: 4, kind: 'ORDER', action: 'HOLD' },
        { tick: 15, kind: 'ORDER', action: 'HOLD' },
        { tick: 36, kind: 'ORDER', action: 'BUY' },
      ],
    };
    const dailyId = getDailyScenarioId(getTodayUtcDateString());
    const dailyTape: ArenaActionTape = {
      version: ARENA_ACTION_TAPE_VERSION,
      scenarioId: dailyId,
      levelSeed: computeDailyChallengeSeed(getTodayUtcDateString()),
      endTick: 52,
      endReason: 'MANUAL',
      events: [
        { tick: 0, kind: 'CONFIG', sizePct: 25, stopLossPct: 2, takeProfitPct: 4 },
        { tick: 4, kind: 'ORDER', action: 'HOLD' },
        { tick: 18, kind: 'ORDER', action: 'HOLD' },
        { tick: 36, kind: 'ORDER', action: 'BUY' },
      ],
    };
    const lvl201Tape: ArenaActionTape = {
      version: ARENA_ACTION_TAPE_VERSION,
      scenarioId: 'level-201',
      levelSeed: computeLevelSeed(201),
      endTick: 52,
      endReason: 'MANUAL',
      events: [
        { tick: 0, kind: 'CONFIG', sizePct: 25, stopLossPct: 2, takeProfitPct: 4 },
        { tick: 4, kind: 'ORDER', action: 'HOLD' },
        { tick: 18, kind: 'ORDER', action: 'HOLD' },
        { tick: 36, kind: 'ORDER', action: 'BUY' },
      ],
    };

    // Intentionally send level-201 BEFORE placement-trial to verify server sorts placement first!
    const claimRes = await request(app)
      .post('/api/v1/arena/runs/claim')
      .set('Authorization', 'Bearer valid-human-placement-guest')
      .send({
        handle: 'PlacedAce',
        runs: [
          { clientRunId: 'guest-lvl-201', actionTape: lvl201Tape },
          { clientRunId: 'guest-daily-today', actionTape: dailyTape },
          { clientRunId: 'guest-placement-1', actionTape: placementTape },
        ],
      });

    expect(claimRes.status).toBe(200);
    expect(claimRes.body.claimed).toHaveLength(3);
    expect(claimRes.body.rejected).toHaveLength(0);
    expect(claimRes.body.levelProgress.placement.completed).toBe(true);
    expect(claimRes.body.levelProgress.highestUnlockedLevel).toBeGreaterThanOrEqual(202);
    expect(
      claimRes.body.levelProgress.dailyCompletions[getTodayUtcDateString()]?.stars
    ).toBeGreaterThanOrEqual(1);
  });
});
