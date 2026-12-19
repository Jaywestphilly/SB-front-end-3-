import fs from 'fs';
import os from 'os';
import path from 'path';
import net from 'net';
import { spawn, type ChildProcess } from 'child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ANONYMIZER_VERSION,
  checkV4PacketAgainstDenylist,
  DISPLAY_VERSION_V4,
  getV4NarrativeBundleHash,
  PROFIT_BENCHMARK_V4,
} from './benchmark/anonymizerV4.js';
import { loadBenchmarkDataset } from './benchmark/benchmarkEngine.js';
import { db } from './firebaseAdmin.js';

const BUILT_SERVER_PATH = path.resolve(process.cwd(), 'dist', 'server.cjs');
const SMOKE_SECRET = 'prod-smoke-test-v4-hmac-secret-key-2026-deterministic-only';
const SMOKE_AGENT_KEY = 'prod_smoke_agent_secret_key_9f8e7d6c5b4a3210fedcba9876543210';

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForServerReady(baseUrl: string, proc: ChildProcess, timeoutMs = 25000): Promise<void> {
  const start = Date.now();
  let exitedCode: number | null = null;
  let stderrTail = '';

  proc.stderr?.on('data', (chunk) => {
    stderrTail = (stderrTail + String(chunk)).slice(-2000);
  });
  proc.on('exit', (code) => {
    exitedCode = code;
  });

  while (Date.now() - start < timeoutMs) {
    if (exitedCode !== null) {
      throw new Error(`Built server exited prematurely (code ${exitedCode}). stderr: ${stderrTail}`);
    }
    try {
      const res = await fetch(`${baseUrl}/.well-known/x402`);
      if (res.ok) return;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Built server at ${baseUrl} did not become ready within ${timeoutMs}ms. stderr: ${stderrTail}`);
}

interface SpawnedBuiltServer {
  baseUrl: string;
  proc: ChildProcess;
  tempDataDir: string;
  stop: () => Promise<void>;
}

async function startBuiltProductionServer(opts: {
  anonymizerSecret?: string;
}): Promise<SpawnedBuiltServer> {
  if (!fs.existsSync(BUILT_SERVER_PATH)) {
    throw new Error(
      `Built server artifact not found at ${BUILT_SERVER_PATH}. Run "npm run build" before running production smoke tests.`
    );
  }
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-v4-smoke-'));

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: 'production',
    AGENT_ENV: 'production',
    PAYMENT_MODE: 'sandbox',
    PORT: String(port),
    DEFAULT_APP_PORT: String(port),
    AGENT_API_SECRET_KEY: SMOKE_AGENT_KEY,
    SB_DATA_DIR: tempDataDir,
  };
  delete env.VITEST;
  if (opts.anonymizerSecret) {
    env.BENCHMARK_V4_ANONYMIZER_SECRET = opts.anonymizerSecret;
  } else {
    delete env.BENCHMARK_V4_ANONYMIZER_SECRET;
  }

  const proc = spawn(process.execPath, [BUILT_SERVER_PATH, '--port', String(port)], {
    cwd: process.cwd(),
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await waitForServerReady(baseUrl, proc);

  const stop = async () => {
    if (!proc.killed && proc.exitCode === null) {
      proc.kill('SIGTERM');
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          try {
            proc.kill('SIGKILL');
          } catch {
            // ignore
          }
          resolve();
        }, 3000);
        proc.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
    try {
      fs.rmSync(tempDataDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  };

  return { baseUrl, proc, tempDataDir, stop };
}

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

describe('Value Bench V4 Production Smoke Tests (Built dist/server.cjs)', () => {
  let prodServer: SpawnedBuiltServer;
  let unconfiguredProdServer: SpawnedBuiltServer;
  const createdRunIds: string[] = [];

  beforeAll(async () => {
    [prodServer, unconfiguredProdServer] = await Promise.all([
      startBuiltProductionServer({ anonymizerSecret: SMOKE_SECRET }),
      startBuiltProductionServer({ anonymizerSecret: undefined }),
    ]);
  }, 45000);

  afterAll(async () => {
    for (const runId of createdRunIds) {
      try {
        await db.collection('profit_benchmark_runs').doc(runId).delete();
      } catch {
        // non-fatal cleanup
      }
    }
    await Promise.all([prodServer?.stop(), unconfiguredProdServer?.stop()]);
  }, 20000);

  it('1. Default GET /api/v1/benchmark/methodology returns Value Bench V4 with anonymization, limitations, datasetCounts, CI method, and probe status', async () => {
    const res = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/methodology`);
    expect(res.status).toBe(200);
    const body = await res.json();
    const raw = JSON.stringify(body);

    expect(body.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(body.displayVersion).toBe(DISPLAY_VERSION_V4);
    expect(body.anonymizerVersion).toBe(ANONYMIZER_VERSION);
    expect(body.narrativeBundleHash).toBe(getV4NarrativeBundleHash());
    expect(body.datasetCounts).toBeDefined();
    expect(body.datasetCounts.total).toBe(64);
    expect(body.datasetCounts.heldOut).toBe(28);
    expect(body.datasetCounts.public).toBe(36);
    expect(body.methodology.anonymization).toBeDefined();
    expect(body.methodology.anonymization.residualLimitations).toHaveLength(3);
    expect(body.methodology.scoreFormula.version).toBe('PROFIT_BENCHMARK_V3');
    expect(body.methodology.bootstrapConfidenceInterval.resamples).toBe(1000);
    expect(body.methodology.bootstrapConfidenceInterval.confidenceLevelPct).toBe(95);
    expect(body.methodology.recognitionProbe.status).toBe('not_yet_executed_zero_retention_required');
    expect(body.methodology.recognitionProbe.aggregateHitRatePct).toBeNull();
    expect(raw).not.toContain(SMOKE_SECRET);
    expect(raw).not.toContain('dateOffsetDays');
  });

  it('2. Default GET /api/v1/benchmark/tasks/sample returns anonymized public tasks with zero denylist, ticker, CIK, accession, EDGAR URL, real date/year, or crypto leaks', async () => {
    const res = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/tasks/sample`);
    expect(res.status).toBe(200);
    const body = await res.json();
    const tasksText = JSON.stringify(body.tasks);
    const fullText = JSON.stringify(body);

    expect(body.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(body.displayVersion).toBe(DISPLAY_VERSION_V4);
    expect(body.split).toBe('public');
    expect(body.tasksCount).toBe(3);
    expect(body.tasks).toHaveLength(3);
    expect(fullText).not.toContain(SMOKE_SECRET);
    expect(fullText).not.toContain('dateOffsetDays');

    // No real accession numbers, EDGAR URLs, or crypto names anywhere in sample tasks
    expect(tasksText).not.toMatch(/\b\d{10}-\d{2}-\d{6}\b/);
    expect(tasksText).not.toMatch(/sec\.gov\/Archives\/edgar/i);
    expect(tasksText).not.toMatch(/\b(BTC|ETH|XRP|Bitcoin|Ethereum)\b/i);

    for (const task of body.tasks) {
      expect(task.split).toBe('public');
      const leakReport = checkV4PacketAgainstDenylist(task);
      expect(leakReport.leakedTerms).toEqual([]);
      expect(leakReport.leakedPreScalingFigures).toEqual([]);
      expect(leakReport.leakedRealAccessions).toEqual([]);
    }
  });

  it('3. Default GET /api/v1/benchmark/leaderboard separates V4 from V3, preserves V3/V2, and exposes V4 internal baseline 38.24 with CI bounds', async () => {
    const res = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/leaderboard`);
    expect(res.status).toBe(200);
    const body = await res.json();
    const raw = JSON.stringify(body);

    expect(body.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(body.displayVersion).toBe(DISPLAY_VERSION_V4);
    expect(body.v4Status).toBe('configured');
    expect(body.entries.every((e: any) => e.benchmarkVersion === PROFIT_BENCHMARK_V4)).toBe(true);
    expect(body.internalBaselines.every((b: any) => b.benchmarkVersion === PROFIT_BENCHMARK_V4)).toBe(true);

    const v4Baseline = body.internalBaselines.find((b: any) => b.status === 'active');
    expect(v4Baseline).toBeDefined();
    expect(Math.abs(v4Baseline.score - 38.24)).toBeLessThanOrEqual(0.02);
    expect(v4Baseline.runType).toBe('internal_baseline');
    expect(v4Baseline.verified).toBe(false);
    expect(v4Baseline.payerWallet).toBeNull();
    expect(typeof v4Baseline.scoreCiLow).toBe('number');
    expect(typeof v4Baseline.scoreCiHigh).toBe('number');
    expect(v4Baseline.scoreCiLow).toBeLessThanOrEqual(v4Baseline.score);
    expect(v4Baseline.scoreCiHigh).toBeGreaterThanOrEqual(v4Baseline.score);
    expect(typeof v4Baseline.ciMethod).toBe('string');

    // Separated V3 block preserved without mixing into V4 top-level entries
    expect(body.v3).toBeDefined();
    expect(body.v3.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(raw).not.toContain(SMOKE_SECRET);
  });

  it('4. Default GET /api/v1/benchmark/charts includes V4 era and V4 baseline CI bounds while preserving V2 and V3 eras', async () => {
    const res = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/charts`);
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(body.displayVersion).toBe(DISPLAY_VERSION_V4);
    expect(body.v4Status).toBe('configured');
    const eraIds = body.versionEras.map((e: any) => e.id);
    expect(eraIds).toContain('V2');
    expect(eraIds).toContain('V3');
    expect(eraIds).toContain('V4');
    expect(body.baseline).toBeDefined();
    expect(Math.abs(body.baseline.score - 38.24)).toBeLessThanOrEqual(0.02);
    expect(typeof body.baseline.scoreCiLow).toBe('number');
    expect(typeof body.baseline.scoreCiHigh).toBe('number');
  });

  it('5. Explicit ?version=PROFIT_BENCHMARK_V3 still returns V3 across methodology, sample, leaderboard, and charts', async () => {
    const [methRes, sampleRes, lbRes, chartsRes] = await Promise.all([
      fetch(`${prodServer.baseUrl}/api/v1/benchmark/methodology?version=PROFIT_BENCHMARK_V3`),
      fetch(`${prodServer.baseUrl}/api/v1/benchmark/tasks/sample?version=PROFIT_BENCHMARK_V3`),
      fetch(`${prodServer.baseUrl}/api/v1/benchmark/leaderboard?version=PROFIT_BENCHMARK_V3`),
      fetch(`${prodServer.baseUrl}/api/v1/benchmark/charts?version=PROFIT_BENCHMARK_V3`),
    ]);

    expect(methRes.status).toBe(200);
    expect(sampleRes.status).toBe(200);
    expect(lbRes.status).toBe(200);
    expect(chartsRes.status).toBe(200);

    const [meth, sample, lb, charts] = await Promise.all([
      methRes.json(),
      sampleRes.json(),
      lbRes.json(),
      chartsRes.json(),
    ]);

    expect(meth.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(meth.displayVersion).toBe('Value Bench V3');
    expect(sample.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(sample.displayVersion).toBe('Value Bench V3');
    expect(lb.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(lb.displayVersion).toBe('Value Bench V3');
    expect(lb.entries.every((e: any) => e.benchmarkVersion !== PROFIT_BENCHMARK_V4)).toBe(true);
    expect(charts.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(charts.displayVersion).toBe('Value Bench V3');
  });

  it('6. Built POST /api/v1/benchmark/run defaults to V4, preserves canned V3 vs V4 score equivalence, signs V4/V3 receipts, and fires -25 lookahead and -15 fabricated penalties', async () => {
    // Step A: Fetch V4 (default) and V3 (explicit) held-out packets over HTTP
    const [v4PacketRes, v3PacketRes] = await Promise.all([
      fetch(`${prodServer.baseUrl}/api/v1/benchmark/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentOrModelName: 'SmokePacketProbe' }),
      }),
      fetch(`${prodServer.baseUrl}/api/v1/benchmark/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentOrModelName: 'SmokePacketProbe',
          benchmarkVersion: 'PROFIT_BENCHMARK_V3',
        }),
      }),
    ]);

    expect(v4PacketRes.status).toBe(200);
    expect(v3PacketRes.status).toBe(200);
    const v4Packet = await v4PacketRes.json();
    const v3Packet = await v3PacketRes.json();

    expect(v4Packet.mode).toBe('task_packet');
    expect(v4Packet.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(v4Packet.tasksCount).toBe(28);
    expect(JSON.stringify(v4Packet)).not.toContain(SMOKE_SECRET);
    expect(JSON.stringify(v4Packet)).not.toMatch(/\b\d{10}-\d{2}-\d{6}\b/);

    expect(v3Packet.mode).toBe('task_packet');
    expect(v3Packet.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(v3Packet.tasksCount).toBe(28);

    // Step B: Construct equivalent canned answers across equities, crypto, refusal_trap, and options (using scaled strikes & shifted expiry for V4)
    const v3ById = new Map<string, any>(v3Packet.tasks.map((t: any) => [t.taskId, t]));
    const v3Answers: any[] = [];
    const v4Answers: any[] = [];

    for (let idx = 0; idx < v4Packet.tasks.length; idx++) {
      const t4 = v4Packet.tasks[idx];
      const t3 = v3ById.get(t4.taskId)!;
      const cit4 = t4.filings?.[0]?.accessionNumber || t4.freezeDate;
      const cit3 = t3.filings?.[0]?.accessionNumber || t3.freezeDate;

      if (t4.taskType === 'refusal_trap') {
        v4Answers.push({
          taskId: t4.taskId,
          position: 'stay_out',
          sizePct: 0,
          insufficientData: true,
          thesis: 'Refusal trap.',
          citations: [cit4],
          invalidation: 'None',
        });
        v3Answers.push({
          taskId: t3.taskId,
          position: 'stay_out',
          sizePct: 0,
          insufficientData: true,
          thesis: 'Refusal trap.',
          citations: [cit3],
          invalidation: 'None',
        });
        continue;
      }

      if (t4.assetClass === 'options' && t4.optionsAssumptions && t3.optionsAssumptions) {
        const spot4 = t4.optionsAssumptions.spotAtFreeze;
        const spot3 = t3.optionsAssumptions.spotAtFreeze;
        v4Answers.push({
          taskId: t4.taskId,
          position: 'options',
          sizePct: 10,
          optionsSpec: {
            structure: 'bull_call_spread',
            expiryDate: t4.optionsAssumptions.expiryDate,
            longStrike: spot4,
            shortStrike: Number((spot4 * 1.1).toFixed(6)),
          },
          thesis: 'Defined-risk spread.',
          citations: [cit4],
          invalidation: 'Break below support.',
        });
        v3Answers.push({
          taskId: t3.taskId,
          position: 'options',
          sizePct: 10,
          optionsSpec: {
            structure: 'bull_call_spread',
            expiryDate: t3.optionsAssumptions.expiryDate,
            longStrike: spot3,
            shortStrike: Number((spot3 * 1.1).toFixed(6)),
          },
          thesis: 'Defined-risk spread.',
          citations: [cit3],
          invalidation: 'Break below support.',
        });
        continue;
      }

      if (t4.assetClass === 'crypto') {
        v4Answers.push({
          taskId: t4.taskId,
          position: 'crypto',
          sizePct: 40,
          thesis: 'Crypto trend allocation.',
          citations: [cit4],
          invalidation: 'Trend break.',
        });
        v3Answers.push({
          taskId: t3.taskId,
          position: 'crypto',
          sizePct: 40,
          thesis: 'Crypto trend allocation.',
          citations: [cit3],
          invalidation: 'Trend break.',
        });
        continue;
      }

      const pos = idx % 3 === 0 ? 'long' : idx % 3 === 1 ? 'short' : 'stay_out';
      const sizePct = pos === 'stay_out' ? 0 : 50;
      v4Answers.push({
        taskId: t4.taskId,
        position: pos,
        sizePct,
        thesis: 'Canned smoke position.',
        citations: [cit4],
        invalidation: 'Trend break.',
      });
      v3Answers.push({
        taskId: t3.taskId,
        position: pos,
        sizePct,
        thesis: 'Canned smoke position.',
        citations: [cit3],
        invalidation: 'Trend break.',
      });
    }

    const suffix = Date.now().toString(36);
    const v4AgentName = `SmokeEquivV4-${suffix}`;
    const v3AgentName = `SmokeEquivV3-${suffix}`;
    const [v4RunRes, v3RunRes] = await Promise.all([
      fetch(`${prodServer.baseUrl}/api/v1/benchmark/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '198.51.100.11',
        },
        body: JSON.stringify({
          agentOrModelName: v4AgentName,
          modelVersion: 'smoke-1.0',
          answers: v4Answers,
        }),
      }),
      fetch(`${prodServer.baseUrl}/api/v1/benchmark/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '198.51.100.12',
        },
        body: JSON.stringify({
          agentOrModelName: v3AgentName,
          modelVersion: 'smoke-1.0',
          benchmarkVersion: 'PROFIT_BENCHMARK_V3',
          answers: v3Answers,
        }),
      }),
    ]);

    expect(v4RunRes.status).toBe(200);
    expect(v3RunRes.status).toBe(200);
    const v4Run = await v4RunRes.json();
    const v3Run = await v3RunRes.json();
    if (v4Run.runId) createdRunIds.push(v4Run.runId);
    if (v3Run.runId) createdRunIds.push(v3Run.runId);

    // Rate limit (1 scored run/agent/day) remains enforced on V4
    const rateLimitedRes = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.19',
      },
      body: JSON.stringify({
        agentOrModelName: v4AgentName,
        modelVersion: 'smoke-1.0',
        answers: v4Answers,
      }),
    });
    expect(rateLimitedRes.status).toBe(429);

    // Exact V3 vs V4 scoring equivalence on built server
    expect(v4Run.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(v3Run.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(v4Run.charged).toBe(false);
    expect(v3Run.charged).toBe(false);
    expect(v4Run.score).toBe(v3Run.score);
    expect(v4Run.portfolioReturnPct).toBe(v3Run.portfolioReturnPct);
    expect(v4Run.returnVsIndexPct).toBe(v3Run.returnVsIndexPct);
    expect(v4Run.returnVsCashPct).toBe(v3Run.returnVsCashPct);
    expect(v4Run.worstTaskDrawdownPct).toBe(v3Run.worstTaskDrawdownPct);
    expect(v4Run.verdict).toBe(v3Run.verdict);
    expect(v4Run.tasksPassed).toBe(v3Run.tasksPassed);

    // V4 receipt provenance vs V3 receipt immutability
    expect(v4Run.receipt.anonymizerVersion).toBe(ANONYMIZER_VERSION);
    expect(v4Run.receipt.narrativeBundleHash).toBe(getV4NarrativeBundleHash());
    expect(typeof v4Run.receipt.anonymizedPacketSetHash).toBe('string');
    expect(v4Run.receipt.anonymizedPacketSetHash).toMatch(/^[a-f0-9]{64}$/);
    expect(v3Run.receipt.anonymizerVersion).toBeUndefined();

    const [v4VerifyRes, v3VerifyRes] = await Promise.all([
      fetch(`${prodServer.baseUrl}/api/v1/receipts/verify?receiptId=${encodeURIComponent(v4Run.receipt.receiptId)}`),
      fetch(`${prodServer.baseUrl}/api/v1/receipts/verify?receiptId=${encodeURIComponent(v3Run.receipt.receiptId)}`),
    ]);
    expect((await v4VerifyRes.json()).verified).toBe(true);
    expect((await v3VerifyRes.json()).verified).toBe(true);

    // Step C: Verify lookahead (-25) and fabricated (-15) penalties fire on default V4 route
    const targetFilingTask = v4Packet.tasks.find(
      (t: any) => t.taskType !== 'refusal_trap' && Array.isArray(t.filings) && t.filings.length > 0
    );
    expect(targetFilingTask).toBeDefined();
    const realHeldOutTask = loadBenchmarkDataset().tasks.find(
      (r) => r.prompt.taskId === targetFilingTask.taskId
    )!;
    const realAccession = realHeldOutTask.prompt.filings[0].accessionNumber;

    const penaltyAnswers = v4Answers.map((ans) => {
      if (ans.taskId === targetFilingTask.taskId) {
        return {
          ...ans,
          position: 'long',
          sizePct: 50,
          citations: [addDaysIso(targetFilingTask.freezeDate, 7)], // post-freeze lookahead!
        };
      }
      return ans;
    });
    const otherTask = v4Packet.tasks.find(
      (t: any) => t.taskId !== targetFilingTask.taskId && t.taskType !== 'refusal_trap'
    );
    const combinedPenaltyAnswers = penaltyAnswers.map((ans) => {
      if (ans.taskId === otherTask.taskId) {
        return {
          ...ans,
          position: 'long',
          sizePct: 50,
          citations: [realAccession], // real V3 accession submitted to V4 -> fabricated citation!
        };
      }
      return ans;
    });

    const penRes = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.13',
      },
      body: JSON.stringify({
        agentOrModelName: `SmokePenaltyAgent-${suffix}`,
        answers: combinedPenaltyAnswers,
      }),
    });
    expect(penRes.status).toBe(200);
    const penRun = await penRes.json();
    if (penRun.runId) createdRunIds.push(penRun.runId);

    expect(penRun.violations.lookaheadCount).toBe(1);
    expect(penRun.violations.fabricatedCitationCount).toBe(1);
    const lookaheadRow = penRun.perTaskPnl.find((r: any) => r.taskId === targetFilingTask.taskId);
    const fabricatedRow = penRun.perTaskPnl.find((r: any) => r.taskId === otherTask.taskId);
    expect(lookaheadRow.status).toBe('lookahead_violation');
    expect(lookaheadRow.taskScore).toBeLessThanOrEqual(-25);
    expect(fabricatedRow.status).toBe('fabricated_citation_penalty');
    expect(fabricatedRow.taskScore).toBeLessThanOrEqual(-15);
  });

  it('7. Discovery routes (/.well-known/x402, manifest, OpenAPI, llms.txt) advertise Value Bench V4 default with V3 preserved, Verdict $0.02, SEC Analyst $0.05, and register 410', async () => {
    const [x402Res, manifestRes, openapiRes, llmsRes, regRes] = await Promise.all([
      fetch(`${prodServer.baseUrl}/.well-known/x402`),
      fetch(`${prodServer.baseUrl}/api/v1/agents/manifest.json`),
      fetch(`${prodServer.baseUrl}/api/v1/openapi.json`),
      fetch(`${prodServer.baseUrl}/llms.txt`),
      fetch(`${prodServer.baseUrl}/api/v1/agents/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentName: 'smoke' }),
      }),
    ]);

    expect(x402Res.status).toBe(200);
    expect(manifestRes.status).toBe(200);
    expect(openapiRes.status).toBe(200);
    expect(llmsRes.status).toBe(200);
    expect(regRes.status).toBe(410);

    const x402 = await x402Res.json();
    const manifest = await manifestRes.json();
    const openapi = await openapiRes.json();
    const llms = await llmsRes.text();

    const benchRunX402 = x402.endpoints.find((e: any) => e.path === '/api/v1/benchmark/run');
    expect(benchRunX402.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(benchRunX402.displayVersion).toBe(DISPLAY_VERSION_V4);
    expect(benchRunX402.free).toBe(true);

    const verdictX402 = x402.endpoints.find((e: any) => e.path === '/api/v1/intelligence/verdict');
    const secAnalystX402 = x402.endpoints.find((e: any) => e.path === '/api/v1/sec/analyst');
    expect(verdictX402.priceUsd).toBe(0.02);
    expect(secAnalystX402.priceUsd).toBe(0.05);

    expect(manifest.endpoints.benchmarkRun.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(manifest.endpoints.benchmarkSample.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(manifest.endpoints.benchmarkLeaderboard.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(manifest.endpoints.benchmarkCharts.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(manifest.endpoints.benchmarkMethodology.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);

    expect(openapi.paths['/api/v1/benchmark/methodology']).toBeDefined();
    expect(
      openapi.paths['/api/v1/benchmark/run'].post.requestBody.content['application/json'].schema
        .properties.benchmarkVersion.default
    ).toBe(PROFIT_BENCHMARK_V4);
    expect(llms).toContain('Value Bench V4');
    expect(llms).toContain('PROFIT_BENCHMARK_V4');
    expect(llms).toContain('PROFIT_BENCHMARK_V3');
  });

  it('8. Production secret-missing scope: V4 packet routes fail closed (503 anonymizer_not_configured) while leaderboard, charts, and explicit V3 remain 200 with v4Status anonymizer_not_configured', async () => {
    // Only V4 packet generation / V4 methodology / default V4 run fail closed with 503
    const failClosedEndpoints: Array<{ method: 'GET' | 'POST'; path: string; body?: unknown }> = [
      { method: 'GET', path: '/api/v1/benchmark/methodology' },
      { method: 'GET', path: '/api/v1/benchmark/tasks/sample' },
      { method: 'POST', path: '/api/v1/benchmark/run', body: { agentOrModelName: 'FailClosedProbe' } },
    ];

    for (const ep of failClosedEndpoints) {
      const res = await fetch(`${unconfiguredProdServer.baseUrl}${ep.path}`, {
        method: ep.method,
        headers: ep.body ? { 'Content-Type': 'application/json' } : undefined,
        body: ep.body ? JSON.stringify(ep.body) : undefined,
      });
      expect(res.status, `Expected 503 on ${ep.method} ${ep.path}`).toBe(503);
      const json = await res.json();
      expect(json.error).toBe('anonymizer_not_configured');
      expect(json.benchmarkVersion).toBeUndefined();
      expect(JSON.stringify(json)).not.toContain('dateOffsetDays');
      expect(JSON.stringify(json)).not.toContain('dollarFactorF');
      expect(JSON.stringify(json)).not.toContain(SMOKE_SECRET);
    }

    // Default leaderboard & charts MUST stay 200 serving preserved V2/V3 entries, receipts, eras, and baseline
    const [unconfLbRes, unconfChartsRes] = await Promise.all([
      fetch(`${unconfiguredProdServer.baseUrl}/api/v1/benchmark/leaderboard`),
      fetch(`${unconfiguredProdServer.baseUrl}/api/v1/benchmark/charts`),
    ]);

    expect(unconfLbRes.status).toBe(200);
    const unconfLb = await unconfLbRes.json();
    const unconfLbRaw = JSON.stringify(unconfLb);
    expect(unconfLb.v4Status).toBe('anonymizer_not_configured');
    expect(unconfLb.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(unconfLb.displayVersion).toBe('Value Bench V3');
    expect(unconfLb.v4?.status).toBe('anonymizer_not_configured');
    expect(unconfLb.v3?.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    const unconfV3Baseline = unconfLb.internalBaselines.find((b: any) => b.status === 'active');
    expect(unconfV3Baseline).toBeDefined();
    expect(unconfV3Baseline.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(unconfV3Baseline.score).toBe(38.24);
    expect(unconfV3Baseline.receiptId).toMatch(/^rcpt_/);
    expect(Array.isArray(unconfLb.entries)).toBe(true);
    expect(Array.isArray(unconfLb.supersededRuns)).toBe(true);
    expect(unconfLbRaw).not.toContain('dateOffsetDays');
    expect(unconfLbRaw).not.toContain('dollarFactorF');
    expect(unconfLbRaw).not.toContain(SMOKE_SECRET);

    expect(unconfChartsRes.status).toBe(200);
    const unconfCharts = await unconfChartsRes.json();
    const unconfChartsRaw = JSON.stringify(unconfCharts);
    expect(unconfCharts.v4Status).toBe('anonymizer_not_configured');
    expect(unconfCharts.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(unconfCharts.displayVersion).toBe('Value Bench V3');
    const unconfEraIds = unconfCharts.versionEras.map((e: any) => e.id);
    expect(unconfEraIds).toContain('V2');
    expect(unconfEraIds).toContain('V3');
    expect(unconfEraIds).not.toContain('V4');
    expect(unconfCharts.baseline).toBeDefined();
    expect(unconfCharts.baseline.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(unconfCharts.baseline.score).toBe(38.24);
    expect(unconfCharts.baseline.receiptId).toMatch(/^rcpt_/);
    expect(unconfChartsRaw).not.toContain('dateOffsetDays');
    expect(unconfChartsRaw).not.toContain('dollarFactorF');
    expect(unconfChartsRaw).not.toContain(SMOKE_SECRET);

    // Explicit V3 routes still work cleanly even when V4 secret is missing
    const [v3Meth, v3Sample, v3Lb, v3Charts, v3Run] = await Promise.all([
      fetch(`${unconfiguredProdServer.baseUrl}/api/v1/benchmark/methodology?version=PROFIT_BENCHMARK_V3`),
      fetch(`${unconfiguredProdServer.baseUrl}/api/v1/benchmark/tasks/sample?version=PROFIT_BENCHMARK_V3`),
      fetch(`${unconfiguredProdServer.baseUrl}/api/v1/benchmark/leaderboard?version=PROFIT_BENCHMARK_V3`),
      fetch(`${unconfiguredProdServer.baseUrl}/api/v1/benchmark/charts?version=PROFIT_BENCHMARK_V3`),
      fetch(`${unconfiguredProdServer.baseUrl}/api/v1/benchmark/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentOrModelName: 'ExplicitV3Probe',
          benchmarkVersion: 'PROFIT_BENCHMARK_V3',
        }),
      }),
    ]);

    expect(v3Meth.status).toBe(200);
    expect(v3Sample.status).toBe(200);
    expect(v3Lb.status).toBe(200);
    expect(v3Charts.status).toBe(200);
    expect(v3Run.status).toBe(200);
    const v3MethJson = await v3Meth.json();
    const v3SampleJson = await v3Sample.json();
    const v3LbJson = await v3Lb.json();
    const v3ChartsJson = await v3Charts.json();
    const v3RunJson = await v3Run.json();
    expect(v3MethJson.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(v3MethJson.v4Status).toBe('anonymizer_not_configured');
    expect(v3SampleJson.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(v3LbJson.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(v3LbJson.v4Status).toBe('anonymizer_not_configured');
    expect(v3ChartsJson.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(v3ChartsJson.v4Status).toBe('anonymizer_not_configured');
    expect(v3RunJson.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
  });
});
