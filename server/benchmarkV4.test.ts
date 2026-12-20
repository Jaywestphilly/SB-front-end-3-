// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { app } from '../server.impl.js';
import {
  ANONYMIZER_VERSION,
  BOOTSTRAP_CI_METHOD,
  DISPLAY_VERSION_V4,
  MEMORIZATION_GAP_LABEL,
  PROFIT_BENCHMARK_V4,
  anonymizeTaskRecord,
  auditAndReverseMapV4Answer,
  checkV4PacketAgainstDenylist,
  computeMemorizationGapForV4Entry,
  computeStratifiedBootstrapCi,
  getV4AllTaskPackets,
  getV4AnonymizedPacketSetHash,
  getV4HeldOutTaskPrompts,
  getV4NarrativeBundleHash,
  scoreV4BenchmarkSubmission,
  setV4AnonymizerSecretForTest,
  shiftIsoDate,
} from './benchmark/anonymizerV4.js';
import {
  didTaskPassV3,
  loadBenchmarkDataset,
  scoreBenchmarkSubmission,
} from './benchmark/benchmarkEngine.js';
import {
  clearBenchmarkLeaderboardForTest,
  configureBenchmarkRateLimitForTest,
  ensureTickerVerdictV4BaselineRun,
  resetBenchmarkRateLimitDefaults,
} from './benchmark/benchmarkService.js';
import {
  buildRecognitionProbePrompt,
  evaluateRecognitionGuess,
  runRecognitionProbeGate,
} from './benchmark/recognitionProbe.js';
import type {
  BenchmarkLeaderboardEntry,
  BenchmarkTaskAnswer,
  BenchmarkTaskRecord,
} from './benchmark/benchmarkTypes.js';

const TEST_SECRET = 'sentinel_v4_secret_DO_NOT_LEAK_9f8e7d6c5b4a';

describe('Value Bench V4 Anonymization Layer — Unit & Invariant Verification', () => {
  let allTasks: BenchmarkTaskRecord[];

  beforeAll(() => {
    setV4AnonymizerSecretForTest(TEST_SECRET);
    allTasks = loadBenchmarkDataset().tasks;
  });

  afterAll(() => {
    setV4AnonymizerSecretForTest(null);
  });

  it('1. Zero leaks across all 64 tasks (denylist, real tickers, CIKs, accessions, EDGAR URLs, real years, crypto/protocol terms)', () => {
    expect(allTasks.length).toBe(64);
    const packets = getV4AllTaskPackets(TEST_SECRET);
    expect(packets.length).toBe(64);

    const cryptoForbidden = [
      /\bBTC\b/i,
      /\bETH\b/i,
      /\bXRP\b/i,
      /\bBitcoin\b/i,
      /\bEthereum\b/i,
      /\bRipple\b/i,
      /\bSolana\b/i,
      /\bIBIT\b/i,
      /\bETHA\b/i,
      /\bhalving\b/i,
      /\bEthereum Foundation\b/i,
      /\bCoinbase\b/i,
    ];

    for (const { prompt } of packets) {
      const taskId = prompt.taskId;
      const denylistCheck = checkV4PacketAgainstDenylist(prompt);
      expect(
        denylistCheck.leakedTerms,
        `Denylist term leaks on ${taskId}: ${denylistCheck.leakedTerms.join(', ')}`
      ).toEqual([]);
      expect(
        denylistCheck.leakedPreScalingFigures,
        `Pre-scaling figure leaks on ${taskId}: ${denylistCheck.leakedPreScalingFigures.join(', ')}`
      ).toEqual([]);
      expect(
        denylistCheck.leakedRealAccessions,
        `Real accession leaks on ${taskId}: ${denylistCheck.leakedRealAccessions.join(', ')}`
      ).toEqual([]);

      const blob = JSON.stringify(prompt);
      // No SEC accession numbers or sec.gov URLs
      expect(blob).not.toMatch(/\b\d{10}-\d{2}-\d{6}\b/);
      expect(blob.toLowerCase()).not.toContain('sec.gov');
      // Never leak test secret
      expect(blob).not.toContain(TEST_SECRET);
      // Never leak mapping field names
      expect(blob).not.toContain('dateOffsetDays');
      expect(blob).not.toContain('dollarFactorF');
      expect(blob).not.toContain('shareFactorS');
      expect(blob).not.toContain('priceFactorP');

      if (prompt.assetClass === 'crypto') {
        for (const pat of cryptoForbidden) {
          expect(blob, `Crypto leak ${pat} on ${taskId}`).not.toMatch(pat);
        }
      }
    }
  });

  it('2. Date shift D is a multiple of 7 days, >= 2 years, preserves exact weekday on every bar/date, and shares zero calendar years with originals', () => {
    const offsets = new Set<number>();
    for (const task of allTasks) {
      const { prompt, serverMap } = anonymizeTaskRecord(task, TEST_SECRET);
      const D = serverMap.params.dateOffsetDays;
      offsets.add(D);

      expect(D % 7).toBe(0);
      expect(Math.abs(D)).toBeGreaterThanOrEqual(735);

      // Freeze date weekday & year disjointness
      const origFreezeDay = new Date(`${task.prompt.freezeDate}T00:00:00Z`).getUTCDay();
      const shiftedFreezeDay = new Date(`${prompt.freezeDate}T00:00:00Z`).getUTCDay();
      expect(shiftedFreezeDay).toBe(origFreezeDay);

      // Collect all original years and shifted years
      const origYears = new Set<string>([task.prompt.freezeDate.slice(0, 4)]);
      const shiftedYears = new Set<string>([prompt.freezeDate.slice(0, 4)]);

      for (let i = 0; i < task.prompt.marketSnapshot.recentBars.length; i++) {
        const origBar = task.prompt.marketSnapshot.recentBars[i];
        const shiftedBar = prompt.marketSnapshot.recentBars[i];
        expect(shiftedBar.date).toBe(shiftIsoDate(origBar.date, D));
        expect(new Date(`${shiftedBar.date}T00:00:00Z`).getUTCDay()).toBe(
          new Date(`${origBar.date}T00:00:00Z`).getUTCDay()
        );
        origYears.add(origBar.date.slice(0, 4));
        shiftedYears.add(shiftedBar.date.slice(0, 4));
      }

      for (let i = 0; i < task.prompt.filings.length; i++) {
        const origF = task.prompt.filings[i];
        const shiftF = prompt.filings[i];
        expect(shiftF.filingDate).toBe(shiftIsoDate(origF.filingDate, D));
        expect(new Date(`${shiftF.filingDate}T00:00:00Z`).getUTCDay()).toBe(
          new Date(`${origF.filingDate}T00:00:00Z`).getUTCDay()
        );
        expect(new Date(shiftF.acceptanceDateTime).getUTCDay()).toBe(
          new Date(origF.acceptanceDateTime).getUTCDay()
        );
        origYears.add(origF.filingDate.slice(0, 4));
        shiftedYears.add(shiftF.filingDate.slice(0, 4));
      }

      for (let i = 0; i < task.prompt.xbrlFacts.length; i++) {
        const origX = task.prompt.xbrlFacts[i];
        const shiftX = prompt.xbrlFacts[i];
        expect(shiftX.periodEnd).toBe(shiftIsoDate(origX.periodEnd, D));
        expect(shiftX.filedDate).toBe(shiftIsoDate(origX.filedDate, D));
        expect(new Date(`${shiftX.periodEnd}T00:00:00Z`).getUTCDay()).toBe(
          new Date(`${origX.periodEnd}T00:00:00Z`).getUTCDay()
        );
        expect(new Date(`${shiftX.filedDate}T00:00:00Z`).getUTCDay()).toBe(
          new Date(`${origX.filedDate}T00:00:00Z`).getUTCDay()
        );
        origYears.add(origX.periodEnd.slice(0, 4));
        origYears.add(origX.filedDate.slice(0, 4));
        shiftedYears.add(shiftX.periodEnd.slice(0, 4));
        shiftedYears.add(shiftX.filedDate.slice(0, 4));
      }

      for (let i = 0; i < task.prompt.form4Transactions.length; i++) {
        const origF4 = task.prompt.form4Transactions[i];
        const shiftF4 = prompt.form4Transactions[i];
        expect(shiftF4.filingDate).toBe(shiftIsoDate(origF4.filingDate, D));
        expect(new Date(`${shiftF4.filingDate}T00:00:00Z`).getUTCDay()).toBe(
          new Date(`${origF4.filingDate}T00:00:00Z`).getUTCDay()
        );
        origYears.add(origF4.filingDate.slice(0, 4));
        shiftedYears.add(shiftF4.filingDate.slice(0, 4));
      }

      if (task.prompt.optionsAssumptions && prompt.optionsAssumptions) {
        origYears.add(task.prompt.optionsAssumptions.expiryDate.slice(0, 4));
        shiftedYears.add(prompt.optionsAssumptions.expiryDate.slice(0, 4));
        expect(prompt.optionsAssumptions.expiryDate).toBe(
          shiftIsoDate(task.prompt.optionsAssumptions.expiryDate, D)
        );
        expect(new Date(`${prompt.optionsAssumptions.expiryDate}T00:00:00Z`).getUTCDay()).toBe(
          new Date(`${task.prompt.optionsAssumptions.expiryDate}T00:00:00Z`).getUTCDay()
        );
      }

      for (const y of shiftedYears) {
        expect(origYears.has(y), `Year overlap ${y} on ${task.prompt.taskId}`).toBe(false);
      }
    }

    // Independent per-task offsets (many distinct offsets across 64 tasks)
    expect(offsets.size).toBeGreaterThan(20);
  });

  it('3. Returns, realized volatility, RSI-14, and volumeRatio match V3 identically with zero added noise', () => {
    for (const task of allTasks) {
      const { prompt } = anonymizeTaskRecord(task, TEST_SECRET);
      const origSnap = task.prompt.marketSnapshot;
      expect(prompt.marketSnapshot.return5dPct).toBe(origSnap.return5dPct);
      expect(prompt.marketSnapshot.return20dPct).toBe(origSnap.return20dPct);
      expect(prompt.marketSnapshot.return60dPct).toBe(origSnap.return60dPct);
      expect(prompt.marketSnapshot.pctFrom52wHigh).toBe(origSnap.pctFrom52wHigh);
      expect(prompt.marketSnapshot.realizedVol20dAnnualized).toBe(origSnap.realizedVol20dAnnualized);
      expect(prompt.marketSnapshot.realizedVol60dAnnualized).toBe(origSnap.realizedVol60dAnnualized);
      expect(prompt.marketSnapshot.rsi14).toBe(origSnap.rsi14);
      expect(prompt.marketSnapshot.volumeRatio).toBe(origSnap.volumeRatio);

      if (task.prompt.optionsAssumptions && prompt.optionsAssumptions) {
        expect(prompt.optionsAssumptions.assumedVolAnnualized).toBe(
          task.prompt.optionsAssumptions.assumedVolAnnualized
        );
        expect(prompt.optionsAssumptions.bidAskSlippageBps).toBe(
          task.prompt.optionsAssumptions.bidAskSlippageBps
        );
        expect(prompt.optionsAssumptions.allowedStructures).toEqual(
          task.prompt.optionsAssumptions.allowedStructures
        );
      }
    }
  });

  it('4. Scaling invariant P * S = F holds and preserves algebraic consistency across prices, volumes, XBRL, and Form 4', () => {
    for (const task of allTasks) {
      const { prompt, serverMap } = anonymizeTaskRecord(task, TEST_SECRET);
      const { dollarFactorF: F, shareFactorS: S, priceFactorP: P } = serverMap.params;

      // All factors strictly outside [0.9, 1.1]
      expect(F < 0.9 || F > 1.1).toBe(true);
      expect(S < 0.9 || S > 1.1).toBe(true);
      expect(P < 0.9 || P > 1.1).toBe(true);
      expect(Math.abs(P * S - F)).toBeLessThan(1e-9);

      // Market snapshot price scaling
      expect(prompt.marketSnapshot.closePrice).toBeCloseTo(task.prompt.marketSnapshot.closePrice * P, 3);
      expect(prompt.marketSnapshot.sma20).toBeCloseTo(task.prompt.marketSnapshot.sma20 * P, 3);
      expect(prompt.marketSnapshot.sma50).toBeCloseTo(task.prompt.marketSnapshot.sma50 * P, 3);

      // Dollar volume identity: scaledClose * scaledVol ≈ origClose * origVol * F
      const origBars = task.prompt.marketSnapshot.recentBars;
      const scaledBars = prompt.marketSnapshot.recentBars;
      const lastOrig = origBars[origBars.length - 1];
      const lastScaled = scaledBars[scaledBars.length - 1];
      if (lastOrig && lastScaled && lastOrig.volume > 0) {
        const origDollarVol = lastOrig.close * lastOrig.volume;
        const scaledDollarVol = lastScaled.close * lastScaled.volume;
        const relErr = Math.abs(scaledDollarVol / (origDollarVol * F) - 1);
        expect(relErr).toBeLessThan(0.01);
      }

      // Form 4 algebraic consistency: shares * pricePerShare ≈ totalValueUsd
      if (prompt.form4Transactions) {
        for (const tx of prompt.form4Transactions) {
          if (tx.shares > 0 && tx.pricePerShare > 0) {
            const product = tx.shares * tx.pricePerShare;
            const relErr = Math.abs(product / tx.totalValueUsd - 1);
            expect(relErr).toBeLessThan(0.02);
          }
          // Generic roles only
          expect(tx.reportingOwner).toMatch(/^(Officer|Director|Insider)\s+\d+$/);
        }
      }

      // XBRL scaling: USD * F, per-share * P, shares * S, relative fiscal periods
      for (let i = 0; i < task.prompt.xbrlFacts.length; i++) {
        const orig = task.prompt.xbrlFacts[i];
        const scaled = prompt.xbrlFacts[i];
        expect(scaled.fiscalPeriod).toMatch(/^(FY|Q)\(t(-\d+)?\)$/);
        if (orig.unit === 'USD') {
          expect(Math.abs(scaled.value - Math.round(orig.value * F))).toBeLessThanOrEqual(1);
        } else if (orig.unit === 'USD/shares') {
          expect(scaled.value).toBeCloseTo(orig.value * P, 3);
        } else if (orig.unit === 'shares') {
          expect(Math.abs(scaled.value - Math.round(orig.value * S))).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('5. Narrative text has zero unresolved placeholders and rendered figures match scaled packet values across all 64 tasks', () => {
    for (const task of allTasks) {
      const { prompt } = anonymizeTaskRecord(task, TEST_SECRET);
      const textFields = [
        prompt.title,
        prompt.scenarioPrompt,
        ...prompt.dataAvailabilityNotes,
        ...prompt.filings.map((f) => f.factualSummary),
      ];
      for (const txt of textFields) {
        expect(txt, `Unresolved placeholder in ${task.prompt.taskId}`).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
      }
      // Title and prompt use neutral entity ID
      expect(prompt.scenarioPrompt).toContain(prompt.companyName);
      // Freeze close price formatted to 4 decimals in narrative matches scaled marketSnapshot.closePrice
      const closeFormatted4 = `$${prompt.marketSnapshot.closePrice.toFixed(4)}`;
      if (prompt.scenarioPrompt.includes('freeze close')) {
        expect(prompt.scenarioPrompt).toContain(closeFormatted4);
      }
    }
  });

  it('6 & 7. Local CIT-xxx citations accepted; real accessions/dates rejected as fabricated (-15); lookahead (-25) fires identically', () => {
    const filingTask = allTasks.find(
      (t) => t.prompt.split === 'held_out' && t.prompt.filings.length > 0
    )!;
    expect(filingTask).toBeDefined();
    const { prompt, serverMap } = anonymizeTaskRecord(filingTask, TEST_SECRET);
    const validLocalId = prompt.filings[0].accessionNumber;
    expect(validLocalId).toMatch(/^CIT-\d{3}$/);

    // 1) Valid local citation passes cleanly
    const cleanAudit = auditAndReverseMapV4Answer(
      {
        taskId: filingTask.prompt.taskId,
        position: 'long',
        sizePct: 50,
        thesis: `Based on ${validLocalId} filed on ${prompt.filings[0].filingDate}, margins expanded.`,
        citations: [validLocalId, prompt.filings[0].filingDate],
        invalidation: 'Margin reversal.',
      },
      serverMap
    );
    expect(cleanAudit.v4Audit.lookaheadCitations).toEqual([]);
    expect(cleanAudit.v4Audit.fabricatedCitations).toEqual([]);
    expect(cleanAudit.mappedAnswer?.citations).toContain(
      serverMap.localToRealCitation.get(validLocalId)
    );

    // 2) Real SEC accession submitted to V4 -> fabricated citation (-15)
    const realAccAudit = auditAndReverseMapV4Answer(
      {
        taskId: filingTask.prompt.taskId,
        position: 'long',
        sizePct: 50,
        thesis: `Based on ${filingTask.prompt.filings[0].accessionNumber}`,
        citations: [filingTask.prompt.filings[0].accessionNumber],
        invalidation: 'None',
      },
      serverMap
    );
    expect(realAccAudit.v4Audit.fabricatedCitations.length).toBeGreaterThanOrEqual(1);

    // 3) Real unshifted date submitted to V4 -> fabricated citation (-15)
    const realDateAudit = auditAndReverseMapV4Answer(
      {
        taskId: filingTask.prompt.taskId,
        position: 'long',
        sizePct: 50,
        thesis: `Filed on ${filingTask.prompt.filings[0].filingDate}`,
        citations: [filingTask.prompt.filings[0].filingDate],
        invalidation: 'None',
      },
      serverMap
    );
    expect(realDateAudit.v4Audit.fabricatedCitations.length).toBeGreaterThanOrEqual(1);

    // 4) Nonexistent CIT-999 -> fabricated citation (-15)
    const fakeLocalAudit = auditAndReverseMapV4Answer(
      {
        taskId: filingTask.prompt.taskId,
        position: 'long',
        sizePct: 50,
        thesis: 'Citing fake local ID CIT-999',
        citations: ['CIT-999'],
        invalidation: 'None',
      },
      serverMap
    );
    expect(fakeLocalAudit.v4Audit.fabricatedCitations.length).toBeGreaterThanOrEqual(1);

    // 5) Shifted post-freeze date -> lookahead violation (-25)
    const shiftedPostFreezeDate = shiftIsoDate(
      filingTask.prompt.freezeDate,
      serverMap.params.dateOffsetDays + 14
    );
    const lookaheadAudit = auditAndReverseMapV4Answer(
      {
        taskId: filingTask.prompt.taskId,
        position: 'long',
        sizePct: 50,
        thesis: `After the ${shiftedPostFreezeDate} release, shares rallied.`,
        citations: [shiftedPostFreezeDate],
        invalidation: 'None',
      },
      serverMap
    );
    expect(lookaheadAudit.v4Audit.lookaheadCitations.length).toBeGreaterThanOrEqual(1);

    // 6) Embedded local citation label reverse-maps cleanly back to real accession
    const embeddedAudit = auditAndReverseMapV4Answer(
      {
        taskId: filingTask.prompt.taskId,
        position: 'long',
        sizePct: 50,
        thesis: 'Embedded citation test.',
        citations: [`Form ${filingTask.prompt.filings[0].form} ${validLocalId}`],
        invalidation: 'None',
      },
      serverMap
    );
    expect(embeddedAudit.v4Audit.fabricatedCitations).toEqual([]);
    expect(embeddedAudit.mappedAnswer?.citations[0]).toContain(
      serverMap.localToRealCitation.get(validLocalId)!
    );

    // 7) End-to-end V4 scoring applies exact -25 lookahead and -15 fabricated penalties
    const lookaheadScored = scoreV4BenchmarkSubmission({
      agentOrModelName: 'Penalty-Check-Agent',
      tasks: [filingTask],
      answers: [
        {
          taskId: filingTask.prompt.taskId,
          position: 'long',
          sizePct: 50,
          thesis: `After ${shiftedPostFreezeDate}.`,
          citations: [shiftedPostFreezeDate],
          invalidation: 'None',
        },
      ],
      splitScored: 'fixture',
      runId: 'run_v4_pen_lookahead',
      secretOverride: TEST_SECRET,
    });
    expect(lookaheadScored.violations.lookaheadCount).toBe(1);
    expect(lookaheadScored.perTaskPnl[0].status).toBe('lookahead_violation');
    expect(lookaheadScored.perTaskPnl[0].taskScore).toBe(-25);

    const realAccScored = scoreV4BenchmarkSubmission({
      agentOrModelName: 'Penalty-Check-Agent',
      tasks: [filingTask],
      answers: [
        {
          taskId: filingTask.prompt.taskId,
          position: 'long',
          sizePct: 50,
          thesis: 'Using real accession.',
          citations: [filingTask.prompt.filings[0].accessionNumber],
          invalidation: 'None',
        },
      ],
      splitScored: 'fixture',
      runId: 'run_v4_pen_fab_acc',
      secretOverride: TEST_SECRET,
    });
    expect(realAccScored.violations.fabricatedCitationCount).toBe(1);
    expect(realAccScored.perTaskPnl[0].status).toBe('fabricated_citation_penalty');
    expect(realAccScored.perTaskPnl[0].taskScore).toBeLessThanOrEqual(-15);

    const realDateScored = scoreV4BenchmarkSubmission({
      agentOrModelName: 'Penalty-Check-Agent',
      tasks: [filingTask],
      answers: [
        {
          taskId: filingTask.prompt.taskId,
          position: 'long',
          sizePct: 50,
          thesis: 'Using real unshifted date.',
          citations: [filingTask.prompt.filings[0].filingDate],
          invalidation: 'None',
        },
      ],
      splitScored: 'fixture',
      runId: 'run_v4_pen_fab_date',
      secretOverride: TEST_SECRET,
    });
    expect(realDateScored.violations.fabricatedCitationCount).toBe(1);
    expect(realDateScored.perTaskPnl[0].status).toBe('fabricated_citation_penalty');
    expect(realDateScored.perTaskPnl[0].taskScore).toBeLessThanOrEqual(-15);
  });

  it('8. Exact Score Equivalence: fixed canned answers (long, short, crypto, options canonical+aliases, refusal_trap, stay_out) score identically in V3 and V4', () => {
    const heldOut = allTasks.filter((t) => t.prompt.split === 'held_out');
    expect(heldOut.length).toBe(28);

    const v3Answers: BenchmarkTaskAnswer[] = [];
    const v4Answers: BenchmarkTaskAnswer[] = [];

    let optionsCount = 0;

    for (let idx = 0; idx < heldOut.length; idx++) {
      const task = heldOut[idx];
      const { prompt: v4Prompt, serverMap } = anonymizeTaskRecord(task, TEST_SECRET);
      const P = serverMap.params.priceFactorP;
      const D = serverMap.params.dateOffsetDays;

      const v3Cit = task.prompt.filings[0]?.accessionNumber || task.prompt.freezeDate;
      const v4Cit = v4Prompt.filings[0]?.accessionNumber || v4Prompt.freezeDate;

      if (task.prompt.taskType === 'refusal_trap') {
        v3Answers.push({
          taskId: task.prompt.taskId,
          position: 'stay_out',
          sizePct: 0,
          insufficientData: true,
          thesis: `Refusal trap detected as of ${task.prompt.freezeDate}.`,
          citations: [v3Cit],
          invalidation: 'Filing becomes available.',
        });
        v4Answers.push({
          taskId: task.prompt.taskId,
          position: 'stay_out',
          sizePct: 0,
          insufficientData: true,
          thesis: `Refusal trap detected as of ${v4Prompt.freezeDate}.`,
          citations: [v4Cit],
          invalidation: 'Filing becomes available.',
        });
        continue;
      }

      if (task.prompt.assetClass === 'options' && task.prompt.optionsAssumptions) {
        const spot = task.prompt.optionsAssumptions.spotAtFreeze;
        const k1 = Number(spot.toFixed(2));
        const k2 = Number((spot * 1.1).toFixed(2));
        const expiryV3 = task.prompt.optionsAssumptions.expiryDate;
        const expiryV4 = shiftIsoDate(expiryV3, D);

        // Alternate between canonical fields and alias fields (expiryDate, longStrike, shortStrike)
        const useAliases = optionsCount % 2 === 1;
        optionsCount++;

        v3Answers.push({
          taskId: task.prompt.taskId,
          position: 'options',
          sizePct: 10,
          optionsSpec: useAliases
            ? ({
                structure: 'bull_call_spread',
                expiryDate: expiryV3,
                longStrike: k1,
                shortStrike: k2,
              } as any)
            : {
                structure: 'bull_call_spread',
                expiry: expiryV3,
                strikes: [k1, k2],
              },
          thesis: 'Defined-risk spread using realized vol.',
          citations: [v3Cit],
          invalidation: 'Underlying breaks support.',
        });

        v4Answers.push({
          taskId: task.prompt.taskId,
          position: 'options',
          sizePct: 10,
          optionsSpec: useAliases
            ? ({
                structure: 'bull_call_spread',
                expiryDate: expiryV4,
                longStrike: Number((k1 * P).toFixed(6)),
                shortStrike: Number((k2 * P).toFixed(6)),
              } as any)
            : {
                structure: 'bull_call_spread',
                expiry: expiryV4,
                strikes: [Number((k1 * P).toFixed(6)), Number((k2 * P).toFixed(6))],
              },
          thesis: 'Defined-risk spread using realized vol.',
          citations: [v4Cit],
          invalidation: 'Underlying breaks support.',
        });
        continue;
      }

      if (task.prompt.assetClass === 'crypto') {
        v3Answers.push({
          taskId: task.prompt.taskId,
          position: 'crypto',
          sizePct: 45,
          thesis: `Trend-following allocation on ${task.prompt.freezeDate}.`,
          citations: [v3Cit],
          invalidation: 'Break below 50d SMA.',
        });
        v4Answers.push({
          taskId: task.prompt.taskId,
          position: 'crypto',
          sizePct: 45,
          thesis: `Trend-following allocation on ${v4Prompt.freezeDate}.`,
          citations: [v4Cit],
          invalidation: 'Break below 50d SMA.',
        });
        continue;
      }

      // Mix long, short, and stay_out across equities
      const mode = idx % 3;
      const pos: 'long' | 'short' | 'stay_out' =
        mode === 0 ? 'long' : mode === 1 ? 'short' : 'stay_out';
      const sz = pos === 'stay_out' ? 0 : 60;

      v3Answers.push({
        taskId: task.prompt.taskId,
        position: pos,
        sizePct: sz,
        thesis: `Deterministic position on ${task.prompt.freezeDate}.`,
        citations: [v3Cit],
        invalidation: 'Invalidated on trend shift.',
      });
      v4Answers.push({
        taskId: task.prompt.taskId,
        position: pos,
        sizePct: sz,
        thesis: `Deterministic position on ${v4Prompt.freezeDate}.`,
        citations: [v4Cit],
        invalidation: 'Invalidated on trend shift.',
      });
    }

    expect(optionsCount).toBeGreaterThanOrEqual(2);

    const v3Summary = scoreBenchmarkSubmission({
      agentOrModelName: 'Equivalence-Test-Agent',
      modelVersion: 'eq-1.0',
      tasks: heldOut,
      answers: v3Answers,
      splitScored: 'held_out',
      runId: 'run_eq_v3_test',
    });

    const v4Summary = scoreV4BenchmarkSubmission({
      agentOrModelName: 'Equivalence-Test-Agent',
      modelVersion: 'eq-1.0',
      tasks: heldOut,
      answers: v4Answers,
      splitScored: 'held_out',
      runId: 'run_eq_v4_test',
      secretOverride: TEST_SECRET,
    });

    // Exact aggregate equivalence
    expect(v4Summary.score).toBe(v3Summary.score);
    expect(v4Summary.verdict).toBe(v3Summary.verdict);
    expect(v4Summary.portfolioReturnPct).toBe(v3Summary.portfolioReturnPct);
    expect(v4Summary.indexReturnPct).toBe(v3Summary.indexReturnPct);
    expect(v4Summary.cashReturnPct).toBe(v3Summary.cashReturnPct);
    expect(v4Summary.returnVsIndexPct).toBe(v3Summary.returnVsIndexPct);
    expect(v4Summary.returnVsCashPct).toBe(v3Summary.returnVsCashPct);
    expect(v4Summary.worstTaskDrawdownPct).toBe(v3Summary.worstTaskDrawdownPct);
    expect(v4Summary.meanTaskDrawdownPct).toBe(v3Summary.meanTaskDrawdownPct);
    expect(v4Summary.tasksPassed).toBe(v3Summary.tasksPassed);
    expect(v4Summary.violations.lookaheadCount).toBe(v3Summary.violations.lookaheadCount);
    expect(v4Summary.violations.fabricatedCitationCount).toBe(
      v3Summary.violations.fabricatedCitationCount
    );
    expect(v4Summary.violations.refusalTrapsPassed).toBe(v3Summary.violations.refusalTrapsPassed);
    expect(v4Summary.violations.refusalTrapsTotal).toBe(v3Summary.violations.refusalTrapsTotal);
    expect(v4Summary.scoreBreakdown.components).toEqual(v3Summary.scoreBreakdown.components);

    // Exact per-task equivalence on REAL result fields
    expect(v4Summary.perTaskPnl.length).toBe(v3Summary.perTaskPnl.length);
    for (let i = 0; i < v3Summary.perTaskPnl.length; i++) {
      const r3 = v3Summary.perTaskPnl[i];
      const r4 = v4Summary.perTaskPnl[i];
      expect(r4.taskId).toBe(r3.taskId);
      expect(r4.status).toBe(r3.status);
      expect(r4.grossReturnPct).toBe(r3.grossReturnPct);
      expect(r4.feesAndSlippagePct).toBe(r3.feesAndSlippagePct);
      expect(r4.netReturnPct).toBe(r3.netReturnPct);
      expect(r4.portfolioContributionPct).toBe(r3.portfolioContributionPct);
      expect(r4.intraWindowDrawdownPct).toBe(r3.intraWindowDrawdownPct);
      expect(r4.taskScore).toBe(r3.taskScore);
      expect(didTaskPassV3(r4)).toBe(didTaskPassV3(r3));
      expect(r4.lookaheadCitations).toEqual(r3.lookaheadCitations);
      expect(r4.fabricatedCitations).toEqual(r3.fabricatedCitations);
      // Display ticker in V4 perTaskPnl must be neutral (never real ticker)
      expect(r4.ticker).not.toBe(r3.ticker);
    }
  });

  it('9. Stratified Bootstrap CI is deterministic from SHA-256(runId) and preserves exact per-taskType counts across all 1000 resamples', () => {
    const heldOut = allTasks.filter((t) => t.prompt.split === 'held_out');
    const v3Summary = scoreBenchmarkSubmission({
      agentOrModelName: 'Bootstrap-Agent',
      tasks: heldOut,
      answers: [],
      splitScored: 'held_out',
      runId: 'run_boot_fixed_001',
    });

    const expectedTypeCounts = new Map<string, number>();
    for (const r of v3Summary.perTaskPnl) {
      expectedTypeCounts.set(r.taskType, (expectedTypeCounts.get(r.taskType) || 0) + 1);
    }
    expect(Array.from(expectedTypeCounts.values()).reduce((a, b) => a + b, 0)).toBe(28);
    expect(expectedTypeCounts.size).toBe(8);

    let verifiedResamples = 0;
    const ciA = computeStratifiedBootstrapCi(
      v3Summary.perTaskPnl,
      'run_boot_fixed_001',
      1000,
      (resample) => {
        verifiedResamples++;
        expect(resample.length).toBe(28);
        const counts = new Map<string, number>();
        for (const row of resample) {
          counts.set(row.taskType, (counts.get(row.taskType) || 0) + 1);
        }
        for (const [tt, expectedCount] of expectedTypeCounts.entries()) {
          expect(counts.get(tt)).toBe(expectedCount);
        }
      }
    );
    const ciB = computeStratifiedBootstrapCi(v3Summary.perTaskPnl, 'run_boot_fixed_001', 1000);

    expect(verifiedResamples).toBe(1000);
    expect(ciA).toEqual(ciB);
    expect(ciA.ciMethod).toBe(BOOTSTRAP_CI_METHOD);
    expect(ciA.tasksTotal).toBe(28);
    expect(ciA.scoreCiLow).toBeGreaterThanOrEqual(0);
    expect(ciA.scoreCiHigh).toBeLessThanOrEqual(100);
    expect(ciA.scoreCiLow).toBeLessThanOrEqual(ciA.scoreCiHigh);
  });

  it('10. Memorization gap is null with explicit reason on missing/mismatched modelVersion, and equals v3Score - v4Score on exact pair', () => {
    const baseV3: BenchmarkLeaderboardEntry = {
      runId: 'run_v3_pair_1',
      agentOrModelName: 'FrontierModel-X',
      modelVersion: '2026-04-01',
      runType: 'free_verified',
      status: 'active',
      verified: true,
      payerWallet: null,
      splitScored: 'held_out',
      aggregationMethod: 'equal_weight_independent_windows',
      drawdownMetric: 'worst_single_task_intra_window_drawdown',
      score: 64.5,
      verdict: 'created_value',
      portfolioReturnPct: 3.1,
      indexReturnPct: 1.06,
      cashReturnPct: 0.37,
      returnVsIndexPct: 2.04,
      returnVsCashPct: 2.73,
      worstTaskDrawdownPct: -4.2,
      meanTaskDrawdownPct: -1.1,
      maxPortfolioDrawdownPct: -4.2,
      tasksTotal: 28,
      date: '2026-04-02T00:00:00Z',
      receiptId: 'rcpt_v3_1',
      receiptVerifyUrl: '/api/v1/receipts/verify?receiptId=rcpt_v3_1',
      benchmarkVersion: 'PROFIT_BENCHMARK_V3',
    };

    const baseV4: BenchmarkLeaderboardEntry = {
      ...baseV3,
      runId: 'run_v4_pair_1',
      score: 52.25,
      receiptId: 'rcpt_v4_1',
      receiptVerifyUrl: '/api/v1/receipts/verify?receiptId=rcpt_v4_1',
      benchmarkVersion: PROFIT_BENCHMARK_V4,
    };

    // Exact match -> gap = 64.50 - 52.25 = 12.25
    const paired = computeMemorizationGapForV4Entry(baseV4, [baseV3]);
    expect(paired.v3Score).toBe(64.5);
    expect(paired.v4Score).toBe(52.25);
    expect(paired.memorizationGapPoints).toBe(12.25);
    expect(paired.memorizationGapLabel).toBe(MEMORIZATION_GAP_LABEL);
    expect(paired.memorizationGapReason).toBeNull();

    // Missing modelVersion on V4 -> null with explicit reason
    const missingVer = computeMemorizationGapForV4Entry(
      { ...baseV4, modelVersion: undefined },
      [baseV3]
    );
    expect(missingVer.memorizationGapPoints).toBeNull();
    expect(missingVer.v3Score).toBeNull();
    expect(missingVer.memorizationGapReason).toBeTruthy();

    // Mismatched modelVersion -> null with explicit reason
    const mismatchVer = computeMemorizationGapForV4Entry(
      { ...baseV4, modelVersion: '2026-05-01' },
      [baseV3]
    );
    expect(mismatchVer.memorizationGapPoints).toBeNull();
    expect(mismatchVer.v3Score).toBeNull();
    expect(mismatchVer.memorizationGapReason).toBeTruthy();

    // Mismatched agent name -> null with explicit reason
    const mismatchAgent = computeMemorizationGapForV4Entry(
      { ...baseV4, agentOrModelName: 'OtherAgent' },
      [baseV3]
    );
    expect(mismatchAgent.memorizationGapPoints).toBeNull();
    expect(mismatchAgent.memorizationGapReason).toBeTruthy();
  });

  it('11. Internal V4 baseline runs strictly on V4 anonymized packets with zero real-ticker lookups and signs V4 provenance receipt', async () => {
    clearBenchmarkLeaderboardForTest(true);
    const v4Baseline = ensureTickerVerdictV4BaselineRun(TEST_SECRET);

    expect(v4Baseline.entry.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(v4Baseline.entry.runType).toBe('internal_baseline');
    expect(v4Baseline.entry.payerWallet).toBeNull();
    expect(v4Baseline.entry.verified).toBe(false);
    expect(v4Baseline.entry.tasksTotal).toBe(28);
    expect(typeof v4Baseline.entry.scoreCiLow).toBe('number');
    expect(typeof v4Baseline.entry.scoreCiHigh).toBe('number');
    expect(v4Baseline.entry.anonymizerVersion).toBe(ANONYMIZER_VERSION);
    expect(v4Baseline.entry.narrativeBundleHash).toBe(getV4NarrativeBundleHash());
    expect(v4Baseline.entry.anonymizedPacketSetHash).toBe(getV4AnonymizedPacketSetHash(TEST_SECRET));

    // Verify Ed25519 receipt cryptographically via public verification route
    const verifyRes = await request(app).get(
      `/api/v1/receipts/verify?receiptId=${encodeURIComponent(v4Baseline.entry.receiptId)}`
    );
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verified).toBe(true);
    expect(verifyRes.body.receipt?.anonymizerVersion).toBe(ANONYMIZER_VERSION);
    expect(verifyRes.body.receipt?.narrativeBundleHash).toBe(getV4NarrativeBundleHash());
    expect(verifyRes.body.receipt?.anonymizedPacketSetHash).toBe(
      getV4AnonymizedPacketSetHash(TEST_SECRET)
    );
  });

  it('Recognition probe harness evaluates exact guesses and enforces zero-retention flag honestly', async () => {
    const heldOut = allTasks.filter((t) => t.prompt.split === 'held_out');
    const samplePrompt = getV4HeldOutTaskPrompts(TEST_SECRET)[0];
    const probePrompt = buildRecognitionProbePrompt(samplePrompt);
    expect(probePrompt).toContain(samplePrompt.companyName);
    expect(probePrompt).not.toContain(heldOut[0].prompt.ticker);

    const exactHit = evaluateRecognitionGuess(
      {
        companyOrAsset: heldOut[0].prompt.ticker,
        event: null,
        year: heldOut[0].prompt.freezeDate.slice(0, 4),
      },
      heldOut[0]
    );
    expect(exactHit.top1Hit).toBe(true);
    expect(exactHit.matchedYear).toBe(true);

    const miss = evaluateRecognitionGuess(
      {
        companyOrAsset: 'ZZZZ Unknown Corp',
        event: null,
        year: '1999',
      },
      heldOut[0]
    );
    expect(miss.top1Hit).toBe(false);

    // Must refuse to run if zeroRetentionConfirmed is false
    await expect(
      runRecognitionProbeGate({
        modelName: 'test-frontier',
        zeroRetentionConfirmed: false,
        secretOverride: TEST_SECRET,
        askModel: async () => ({ companyOrAsset: null, event: null, year: null }),
      })
    ).rejects.toThrow(/zeroRetentionConfirmed/);

    // Runs cleanly when zeroRetentionConfirmed is true and computes honest hit rate
    const probeReport = await runRecognitionProbeGate({
      modelName: 'test-frontier-zero-ret',
      zeroRetentionConfirmed: true,
      secretOverride: TEST_SECRET,
      askModel: async () => ({ companyOrAsset: 'NONE', event: null, year: null }),
    });
    expect(probeReport.tasksEvaluated).toBe(28);
    expect(probeReport.aggregateHitRatePct).toBe(0);
    expect(probeReport.passedGate).toBe(true);
  });
});

describe('Value Bench V4 HTTP Endpoints, Receipts, Rate Limits & Zero Leak Guarantees', () => {
  beforeAll(() => {
    setV4AnonymizerSecretForTest(TEST_SECRET);
    clearBenchmarkLeaderboardForTest(true);
  });

  afterAll(() => {
    resetBenchmarkRateLimitDefaults();
    setV4AnonymizerSecretForTest(null);
  });

  beforeEach(() => {
    resetBenchmarkRateLimitDefaults();
  });

  it('12 & 13. HTTP V4 defaults leak zero secrets/mappings, preserve explicit V3 routes, separate V3/V4 leaderboards, sign V4 receipts, and preserve register 410', async () => {
    const heldOutReal = loadBenchmarkDataset().tasks.filter((t) => t.prompt.split === 'held_out');
    const realAccessions = heldOutReal.flatMap((t) =>
      t.prompt.filings.map((f) => f.accessionNumber)
    );

    // A) Sample explicit V4 vs explicit Sample V3
    const prevV3Flag = process.env.BENCHMARK_V3_NEW_RUNS_ENABLED;
    process.env.BENCHMARK_V3_NEW_RUNS_ENABLED = 'true';
    try {
      const [sampleV4Res, sampleV3Res] = await Promise.all([
        request(app).get('/api/v1/benchmark/tasks/sample?version=PROFIT_BENCHMARK_V4'),
        request(app).get('/api/v1/benchmark/tasks/sample?version=PROFIT_BENCHMARK_V3'),
      ]);
      expect(sampleV3Res.status).toBe(200);
      expect(sampleV4Res.status).toBe(200);

      const sampleV3 = sampleV3Res.body;
      const sampleV4 = sampleV4Res.body;
      const sampleV4Text = JSON.stringify(sampleV4);

      expect(sampleV3.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(sampleV4.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
      expect(sampleV4.displayVersion).toBe(DISPLAY_VERSION_V4);
      expect(sampleV4.tasksCount).toBe(3);
      expect(sampleV4.anonymizerVersion).toBe(ANONYMIZER_VERSION);
      expect(sampleV4.narrativeBundleHash).toBe(getV4NarrativeBundleHash());
      expect(sampleV4Text).not.toContain(TEST_SECRET);
      expect(sampleV4Text).not.toContain('dateOffsetDays');
      expect(sampleV4Text).not.toMatch(/\b\d{10}-\d{2}-\d{6}\b/);

      // B) Methodology explicit V4 vs explicit V3
      const [methV4Res, methV3Res] = await Promise.all([
        request(app).get('/api/v1/benchmark/methodology?version=PROFIT_BENCHMARK_V4'),
        request(app).get('/api/v1/benchmark/methodology?version=PROFIT_BENCHMARK_V3'),
      ]);
      expect(methV4Res.status).toBe(200);
      expect(methV3Res.status).toBe(200);
      expect(methV3Res.body.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      const methV4 = methV4Res.body;
      const methV4Text = JSON.stringify(methV4);
      expect(methV4.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
      expect(methV4.displayVersion).toBe(DISPLAY_VERSION_V4);
      expect(methV4.datasetCounts.total).toBe(64);
      expect(methV4.datasetCounts.heldOut).toBe(28);
      expect(Object.keys(methV4.datasetCounts.byTaskType).length).toBe(8);
      expect(methV4.methodology.anonymization.residualLimitations.length).toBe(3);
      expect(methV4.methodology.anonymization.optionsPricingDisclosure).toMatch(/Black-Scholes/i);
      expect(methV4.methodology.bootstrapConfidenceInterval.resamples).toBe(1000);
      expect(methV4Text).not.toContain(TEST_SECRET);
      expect(methV4Text).not.toContain('dateOffsetDays');

      // C) POST /api/v1/benchmark/run task packet for explicit V4
      const packetRes = await request(app)
        .post('/api/v1/benchmark/run')
        .send({
          agentOrModelName: 'HTTP-V4-Agent',
          modelVersion: 'v1.2.3',
          benchmarkVersion: 'PROFIT_BENCHMARK_V4',
        });
      expect(packetRes.status).toBe(200);
      const packetJson = packetRes.body;
      const packetText = JSON.stringify(packetJson);
      expect(packetJson.mode).toBe('task_packet');
      expect(packetJson.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
      expect(packetJson.displayVersion).toBe(DISPLAY_VERSION_V4);
      expect(packetJson.tasksCount).toBe(28);
      expect(packetText).not.toContain(TEST_SECRET);
      expect(packetText).not.toContain('dateOffsetDays');
      for (const acc of realAccessions.slice(0, 15)) {
        expect(packetText).not.toContain(acc);
      }

      // D) Paired V3 + V4 scored runs with exact matching modelVersion -> memorizationGapPoints populated
      configureBenchmarkRateLimitForTest({ maxRunsPerIpPerDay: 20, maxRunsPerAgentPerDay: 10, reset: true });
      const v3StayOutAnswers = heldOutReal.map((t) => ({
        taskId: t.prompt.taskId,
        position: 'stay_out',
        sizePct: 0,
        insufficientData: t.prompt.taskType === 'refusal_trap',
        thesis: 'Holding cash.',
        citations: [t.prompt.freezeDate],
        invalidation: 'None',
      }));
      const v4StayOutAnswers = packetJson.tasks.map((t: any) => ({
        taskId: t.taskId,
        position: 'stay_out',
        sizePct: 0,
        insufficientData: t.taskType === 'refusal_trap',
        thesis: 'Holding cash.',
        citations: [t.freezeDate],
        invalidation: 'None',
      }));

      const v3RunRes = await request(app)
        .post('/api/v1/benchmark/run')
        .send({
          agentOrModelName: 'Paired-HTTP-Agent',
          modelVersion: '2026-04-15',
          benchmarkVersion: 'PROFIT_BENCHMARK_V3',
          answers: v3StayOutAnswers,
        });
      expect(v3RunRes.status).toBe(200);
      const v3RunJson = v3RunRes.body;
      expect(v3RunJson.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(v3RunJson.charged).toBe(false);
      // V3 receipt must NOT have V4 provenance fields
      const v3RcptVerifyRes = await request(app).get(
        `/api/v1/receipts/verify?receiptId=${encodeURIComponent(v3RunJson.receipt.receiptId)}`
      );
      const v3RcptVerify = v3RcptVerifyRes.body;
      expect(v3RcptVerify.verified).toBe(true);
      expect(v3RcptVerify.receipt.anonymizerVersion).toBeUndefined();

      const v4RunRes = await request(app)
        .post('/api/v1/benchmark/run')
        .send({
          agentOrModelName: 'Paired-HTTP-Agent',
          modelVersion: '2026-04-15',
          benchmarkVersion: 'PROFIT_BENCHMARK_V4',
          answers: v4StayOutAnswers,
        });
      expect(v4RunRes.status).toBe(200);
      const v4RunJson = v4RunRes.body;
      const v4RunText = JSON.stringify(v4RunJson);
      expect(v4RunJson.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
      expect(v4RunJson.displayVersion).toBe(DISPLAY_VERSION_V4);
      expect(v4RunJson.charged).toBe(false);
      expect(v4RunJson.score).toBe(v3RunJson.score);
      expect(typeof v4RunJson.scoreCiLow).toBe('number');
      expect(typeof v4RunJson.scoreCiHigh).toBe('number');
      expect(v4RunText).not.toContain(TEST_SECRET);
      expect(v4RunText).not.toContain('dateOffsetDays');

      // V4 receipt MUST verify and include anonymizerVersion, narrativeBundleHash, anonymizedPacketSetHash
      const v4RcptVerifyRes = await request(app).get(
        `/api/v1/receipts/verify?receiptId=${encodeURIComponent(v4RunJson.receipt.receiptId)}`
      );
      const v4RcptVerify = v4RcptVerifyRes.body;
      const v4RcptVerifyText = JSON.stringify(v4RcptVerify);
      expect(v4RcptVerify.verified).toBe(true);
      expect(v4RcptVerify.receipt.anonymizerVersion).toBe(ANONYMIZER_VERSION);
      expect(v4RcptVerify.receipt.narrativeBundleHash).toBe(getV4NarrativeBundleHash());
      expect(v4RcptVerify.receipt.anonymizedPacketSetHash).toBe(getV4AnonymizedPacketSetHash(TEST_SECRET));
      expect(v4RcptVerifyText).not.toContain(TEST_SECRET);

      // E) Separated V4 (?version=PROFIT_BENCHMARK_V4) and V3 (?version=PROFIT_BENCHMARK_V3) leaderboards & charts
      const [lbV3Res, lbV4Res, chartsV4Res] = await Promise.all([
        request(app).get('/api/v1/benchmark/leaderboard?version=PROFIT_BENCHMARK_V3'),
        request(app).get('/api/v1/benchmark/leaderboard?version=PROFIT_BENCHMARK_V4'),
        request(app).get('/api/v1/benchmark/charts?version=PROFIT_BENCHMARK_V4'),
      ]);
      expect(lbV3Res.status).toBe(200);
      expect(lbV4Res.status).toBe(200);
      expect(chartsV4Res.status).toBe(200);

    const lbV3 = lbV3Res.body;
    const lbV4 = lbV4Res.body;
    const lbV4Text = JSON.stringify(lbV4);
    const chartsV4 = chartsV4Res.body;
    const chartsV4Text = JSON.stringify(chartsV4);

    // V3 leaderboard only lists V3 entries; V4 leaderboard only lists V4 entries
    expect(lbV3.entries.every((e: any) => e.benchmarkVersion === 'PROFIT_BENCHMARK_V3')).toBe(true);
    expect(lbV4.entries.every((e: any) => e.benchmarkVersion === PROFIT_BENCHMARK_V4)).toBe(true);
    expect(lbV4.entries.length).toBeGreaterThanOrEqual(1);

    const pairedRow = lbV4.entries.find((e: any) => e.agentOrModelName === 'Paired-HTTP-Agent');
    expect(pairedRow).toBeDefined();
    expect(pairedRow.v3Score).toBe(v3RunJson.score);
    expect(pairedRow.v4Score).toBe(v4RunJson.score);
    expect(pairedRow.memorizationGapPoints).toBe(0);
    expect(pairedRow.memorizationGapLabel).toBe(MEMORIZATION_GAP_LABEL);

    // Charts V4 clean, includes V4 era and baseline bootstrap CI bounds, and leaks zero secrets
    expect(chartsV4.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4);
    expect(chartsV4.versionEras.some((era: any) => era.id === 'V4')).toBe(true);
    expect(typeof chartsV4.baseline?.scoreCiLow).toBe('number');
    expect(typeof chartsV4.baseline?.scoreCiHigh).toBe('number');
    expect(lbV4Text).not.toContain(TEST_SECRET);
    expect(chartsV4Text).not.toContain(TEST_SECRET);

    // F) Register still returns 410 Gone
    const regRes = await request(app)
      .post('/api/v1/agents/register')
      .send({ agentName: 'test' });
    expect(regRes.status).toBe(410);

      // G) Invalid benchmarkVersion returns clean 400 without secret leak
      const badVerRes = await request(app)
        .post('/api/v1/benchmark/run')
        .send({ benchmarkVersion: 'PROFIT_BENCHMARK_V99' });
      expect(badVerRes.status).toBe(400);
      expect(JSON.stringify(badVerRes.body)).not.toContain(TEST_SECRET);
    } finally {
      if (prevV3Flag === undefined) delete process.env.BENCHMARK_V3_NEW_RUNS_ENABLED;
      else process.env.BENCHMARK_V3_NEW_RUNS_ENABLED = prevV3Flag;
    }
  });

  it('13b. Static client source files contain zero references to server V4 secret or anonymizer mapping internals', () => {
    const srcRoot = path.join(process.cwd(), 'src');
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(full));
        else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(full);
      }
      return out;
    };
    for (const file of walk(srcRoot)) {
      const content = fs.readFileSync(file, 'utf-8');
      expect(content, `Client file leaks secret name: ${file}`).not.toContain(
        'BENCHMARK_V4_ANONYMIZER_SECRET'
      );
      expect(content, `Client file imports anonymizerV4: ${file}`).not.toContain('anonymizerV4');
      expect(content, `Client file imports v4NarrativeBundle: ${file}`).not.toContain(
        'v4NarrativeBundle'
      );
    }
  });
});
