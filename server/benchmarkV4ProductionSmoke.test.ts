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
    X402_RECIPIENT_ADDRESS: '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708',
    CDP_API_KEY_ID: 'smoke_cdp_key_id_0123456789abcdef',
    CDP_API_KEY_SECRET: 'smoke_cdp_key_secret_0123456789abcdef',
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

  it('1. Default GET /api/v1/benchmark/methodology returns Value Bench V4.1 and explicit ?version=PROFIT_BENCHMARK_V4 returns V4', async () => {
    const defRes = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/methodology`);
    expect(defRes.status).toBe(200);
    const defBody = await defRes.json();
    expect(defBody.benchmarkVersion).toBe('PROFIT_BENCHMARK_V4_1');
    expect(defBody.displayVersion).toBe('Value Bench V4.1');
    expect(defBody.scoringRulesVersion).toBe('V4_1_RULES_1');
    expect(defBody.methodology.scoringHardeningChanges).toHaveLength(4);
    expect(defBody.methodology.anonymization.residualLimitations).toHaveLength(4);

    const res = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/methodology?version=PROFIT_BENCHMARK_V4`);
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

  it('2. Default GET /api/v1/benchmark/tasks/sample returns V4.1 anonymized public tasks and explicit V4 works with zero leaks', async () => {
    const res = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/tasks/sample`);
    expect(res.status).toBe(200);
    const body = await res.json();
    const tasksText = JSON.stringify(body.tasks);
    const fullText = JSON.stringify(body);

    expect(body.benchmarkVersion).toBe('PROFIT_BENCHMARK_V4_1');
    expect(body.displayVersion).toBe('Value Bench V4.1');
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

  it('3. Explicit GET /api/v1/benchmark/leaderboard?version=PROFIT_BENCHMARK_V4 separates V4 from V3/V4.1 and exposes V4 internal baseline 38.24 with CI bounds', async () => {
    const res = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/leaderboard?version=PROFIT_BENCHMARK_V4`);
    expect(res.status).toBe(200);
    const body = await res.json();
    const raw = JSON.stringify(body);

    expect(body.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(body.displayVersion).toBe(DISPLAY_VERSION_V4);
    expect(body.scoringLabel).toBe('original scoring');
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
    expect(body.v3.scoringLabel).toBe('original scoring');
    expect(body.v4_1).toBeDefined();
    expect(body.v4_1.benchmarkVersion).toBe('PROFIT_BENCHMARK_V4_1');
    expect(raw).not.toContain(SMOKE_SECRET);
  });

  it('4. Explicit GET /api/v1/benchmark/charts?version=PROFIT_BENCHMARK_V4 includes V4 era and V4 baseline CI bounds while preserving V2 and V3 eras', async () => {
    const res = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/charts?version=PROFIT_BENCHMARK_V4`);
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

  it('6. Built POST /api/v1/benchmark/run closes V3 (410) when flag is off, preserves V4 scoring explicitly, signs V4 receipts, and fires -25 lookahead and -15 fabricated penalties', async () => {
    // V3 POST /run must return 410 v3_runs_closed by default in production
    const v3ClosedRes = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentOrModelName: 'SmokePacketProbe',
        benchmarkVersion: 'PROFIT_BENCHMARK_V3',
      }),
    });
    expect(v3ClosedRes.status).toBe(410);
    expect(await v3ClosedRes.json()).toEqual({ error: 'v3_runs_closed' });

    // Fetch explicit V4 held-out packet and default V4.1 held-out packet
    const [v4PacketRes, v41PacketRes] = await Promise.all([
      fetch(`${prodServer.baseUrl}/api/v1/benchmark/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentOrModelName: 'SmokePacketProbe',
          benchmarkVersion: 'PROFIT_BENCHMARK_V4',
        }),
      }),
      fetch(`${prodServer.baseUrl}/api/v1/benchmark/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentOrModelName: 'SmokePacketProbe' }),
      }),
    ]);

    expect(v4PacketRes.status).toBe(200);
    expect(v41PacketRes.status).toBe(200);
    const v4Packet = await v4PacketRes.json();
    const v41Packet = await v41PacketRes.json();

    expect(v41Packet.mode).toBe('task_packet');
    expect(v41Packet.benchmarkVersion).toBe('PROFIT_BENCHMARK_V4_1');
    expect(v41Packet.tasksCount).toBe(28);
    expect(v4Packet.mode).toBe('task_packet');
    expect(v4Packet.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(v4Packet.tasksCount).toBe(28);
    expect(JSON.stringify(v4Packet)).not.toContain(SMOKE_SECRET);
    expect(JSON.stringify(v4Packet)).not.toMatch(/\b\d{10}-\d{2}-\d{6}\b/);

    // Verify lookahead (-25) and fabricated (-15) penalties fire on explicit V4 route
    const targetFilingTask = v4Packet.tasks.find(
      (t: any) => t.taskType !== 'refusal_trap' && Array.isArray(t.filings) && t.filings.length > 0
    );
    expect(targetFilingTask).toBeDefined();
    const realHeldOutTask = loadBenchmarkDataset().tasks.find(
      (r) => r.prompt.taskId === targetFilingTask.taskId
    )!;
    const realAccession = realHeldOutTask.prompt.filings[0].accessionNumber;

    const penaltyAnswers = v4Packet.tasks.map((t: any) => {
      if (t.taskId === targetFilingTask.taskId) {
        return {
          taskId: t.taskId,
          position: 'long',
          sizePct: 50,
          citations: [addDaysIso(t.freezeDate, 7)],
        };
      }
      return {
        taskId: t.taskId,
        position: 'stay_out',
        sizePct: 0,
        insufficientData: t.taskType === 'refusal_trap',
        citations: [t.freezeDate],
      };
    });
    const otherTask = v4Packet.tasks.find(
      (t: any) => t.taskId !== targetFilingTask.taskId && t.taskType !== 'refusal_trap'
    );
    const combinedPenaltyAnswers = penaltyAnswers.map((ans: any) =>
      ans.taskId === otherTask.taskId
        ? { ...ans, position: 'long', sizePct: 50, citations: [realAccession] }
        : ans
    );
    const suffix = Date.now().toString(36);
    const penRes = await fetch(`${prodServer.baseUrl}/api/v1/benchmark/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.13' },
      body: JSON.stringify({
        agentOrModelName: `SmokePenaltyAgent-${suffix}`,
        benchmarkVersion: 'PROFIT_BENCHMARK_V4',
        answers: combinedPenaltyAnswers,
      }),
    });
    expect(penRes.status).toBe(200);
    const penRun = await penRes.json();
    if (penRun.runId) createdRunIds.push(penRun.runId);
    expect(penRun.violations.lookaheadCount).toBe(1);
    expect(penRun.violations.fabricatedCitationCount).toBe(1);
    expect(penRun.receipt.anonymizerVersion).toBe(ANONYMIZER_VERSION);
    expect(penRun.receipt.scoringRulesVersion).toBeUndefined();
    const verifyRes = await fetch(`${prodServer.baseUrl}/api/v1/receipts/verify?receiptId=${encodeURIComponent(penRun.receipt.receiptId)}`);
    expect((await verifyRes.json()).verified).toBe(true);
  });

  it('7. Discovery routes (/.well-known/x402, llms.txt) advertise Value Bench V4.1 default with V4/V3 preserved, Verdict $0.02, SEC Analyst $0.05, and register 410', async () => {
    const [x402Res, llmsRes, regRes] = await Promise.all([
      fetch(`${prodServer.baseUrl}/.well-known/x402`),
      fetch(`${prodServer.baseUrl}/llms.txt`),
      fetch(`${prodServer.baseUrl}/api/v1/agents/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentName: 'smoke' }),
      }),
    ]);

    expect(x402Res.status).toBe(200);
    expect(llmsRes.status).toBe(200);
    expect(regRes.status).toBe(410);

    const x402 = await x402Res.json();
    const llms = await llmsRes.text();

    const benchRunX402 = x402.endpoints.find((e: any) => e.path === '/api/v1/benchmark/run');
    expect(benchRunX402.benchmarkVersion).toBe('PROFIT_BENCHMARK_V4_1');
    expect(benchRunX402.displayVersion).toBe('Value Bench V4.1');
    expect(benchRunX402.scoringRulesVersion).toBe('V4_1_RULES_1');
    expect(benchRunX402.free).toBe(true);

    const verdictX402 = x402.endpoints.find((e: any) => e.path === '/api/v1/intelligence/verdict');
    const secAnalystX402 = x402.endpoints.find((e: any) => e.path === '/api/v1/sec/analyst');
    expect(verdictX402.priceUsd).toBe(0.02);
    expect(secAnalystX402.priceUsd).toBe(0.05);

    expect(llms).toContain('Value Bench V4.1');
    expect(llms).toContain('PROFIT_BENCHMARK_V4_1');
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
    expect(v3Run.status).toBe(410);
    expect(await v3Run.json()).toEqual({ error: 'v3_runs_closed' });
    const v3MethJson = await v3Meth.json();
    const v3SampleJson = await v3Sample.json();
    const v3LbJson = await v3Lb.json();
    const v3ChartsJson = await v3Charts.json();
    expect(v3MethJson.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(v3MethJson.v4Status).toBe('anonymizer_not_configured');
    expect(v3SampleJson.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(v3LbJson.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(v3LbJson.v4Status).toBe('anonymizer_not_configured');
    expect(v3ChartsJson.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(v3ChartsJson.v4Status).toBe('anonymizer_not_configured');
  });
});
