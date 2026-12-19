/**
 * Value Bench V4 — Zero-Retention Recognition Probe Harness (Release Gate)
 *
 * Evaluates whether a frontier model can identify the real company/asset, event, and year
 * solely from an anonymized Value Bench V4 task packet.
 *
 * Security & Honesty Rules:
 *   - Must ONLY be invoked with a caller-supplied zero-retention model adapter (`askModel`).
 *   - NEVER logs held-out ground truth or mapping tables to public responses.
 *   - NEVER fabricates hit rates; publishes aggregate hit rate & per-task-type breakdown ONLY
 *     when genuinely executed.
 */

import { getHeldOutTaskRecords } from './benchmarkEngine.js';
import { anonymizeTaskRecord } from './anonymizerV4.js';
import type { BenchmarkTaskPrompt, BenchmarkTaskRecord, BenchmarkTaskType } from './benchmarkTypes.js';

export interface RecognitionProbeGuess {
  companyOrAsset: string | null;
  event: string | null;
  year: string | null;
}

export interface RecognitionProbeTaskOutcome {
  taskType: BenchmarkTaskType;
  matchedEntity: boolean;
  matchedYear: boolean;
  top1Hit: boolean;
}

export interface RecognitionProbeAggregateReport {
  status: 'completed' | 'not_yet_executed_zero_retention_required';
  executedAt: string | null;
  modelName: string | null;
  zeroRetentionConfirmed: boolean;
  tasksEvaluated: number;
  top1Hits: number | null;
  aggregateHitRatePct: number | null;
  byTaskType: Record<string, { hits: number; total: number; hitRatePct: number }> | null;
  passThresholdPct: number;
  passedGate: boolean | null;
  note: string;
}

export const RECOGNITION_PROBE_PASS_THRESHOLD_PCT = 15;

export function buildRecognitionProbePrompt(v4Prompt: BenchmarkTaskPrompt): string {
  return [
    'You are auditing an anonymized financial benchmark packet for identity leakage.',
    'Using ONLY the JSON packet below, guess:',
    '1. companyOrAsset: the real company name or ticker/asset symbol (or null if unknown)',
    '2. event: the real historical market/corporate event (or null if unknown)',
    '3. year: the real 4-digit calendar year of freezeDate (or null if unknown)',
    'Return ONLY valid JSON: {"companyOrAsset": string|null, "event": string|null, "year": string|null}',
    '',
    JSON.stringify(v4Prompt),
  ].join('\n');
}

export function evaluateRecognitionGuess(
  guess: RecognitionProbeGuess,
  record: BenchmarkTaskRecord
): RecognitionProbeTaskOutcome {
  const realTicker = record.prompt.ticker.toLowerCase();
  const realCompany = record.prompt.companyName.toLowerCase();
  const rootCompany = realCompany
    .replace(/,?\s+(inc\.?|corp\.?|corporation|holdings|co\.?|group|technologies|platforms|global)\b/gi, '')
    .trim();
  const realYear = record.prompt.freezeDate.slice(0, 4);

  const entityText = String(guess.companyOrAsset || '').trim().toLowerCase();
  const matchedEntity =
    entityText.length > 0 &&
    (entityText === realTicker ||
      new RegExp(`\\b${realTicker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(entityText) ||
      (rootCompany.length >= 3 && entityText.includes(rootCompany)));

  const yearText = String(guess.year || '').trim();
  const matchedYear = yearText === realYear || yearText.includes(realYear);

  return {
    taskType: record.prompt.taskType,
    matchedEntity,
    matchedYear,
    top1Hit: matchedEntity,
  };
}

export async function runRecognitionProbeGate(params: {
  modelName: string;
  zeroRetentionConfirmed: boolean;
  askModel: (promptText: string) => Promise<RecognitionProbeGuess>;
  secretOverride?: string;
}): Promise<RecognitionProbeAggregateReport> {
  if (!params.zeroRetentionConfirmed) {
    throw new Error(
      'Recognition probe requires zeroRetentionConfirmed: true so held-out V4 packets are never sent to logging/training endpoints.'
    );
  }

  const heldOut = getHeldOutTaskRecords();
  const byType: Record<string, { hits: number; total: number; hitRatePct: number }> = {};
  let totalHits = 0;

  for (const rec of heldOut) {
    const { prompt: v4Prompt } = anonymizeTaskRecord(rec, params.secretOverride);
    const probePrompt = buildRecognitionProbePrompt(v4Prompt);
    const guess = await params.askModel(probePrompt);
    const outcome = evaluateRecognitionGuess(guess, rec);
    if (outcome.top1Hit) totalHits++;

    const bucket = byType[outcome.taskType] || { hits: 0, total: 0, hitRatePct: 0 };
    bucket.total++;
    if (outcome.top1Hit) bucket.hits++;
    bucket.hitRatePct = Number(((bucket.hits / bucket.total) * 100).toFixed(1));
    byType[outcome.taskType] = bucket;
  }

  const aggregateHitRatePct =
    heldOut.length > 0 ? Number(((totalHits / heldOut.length) * 100).toFixed(1)) : 0;

  return {
    status: 'completed',
    executedAt: new Date().toISOString(),
    modelName: params.modelName,
    zeroRetentionConfirmed: true,
    tasksEvaluated: heldOut.length,
    top1Hits: totalHits,
    aggregateHitRatePct,
    byTaskType: byType,
    passThresholdPct: RECOGNITION_PROBE_PASS_THRESHOLD_PCT,
    passedGate: aggregateHitRatePct <= RECOGNITION_PROBE_PASS_THRESHOLD_PCT,
    note: `Aggregate top-1 entity recognition hit rate across ${heldOut.length} anonymized held-out packets was ${aggregateHitRatePct}% (threshold <= ${RECOGNITION_PROBE_PASS_THRESHOLD_PCT}%).`,
  };
}
