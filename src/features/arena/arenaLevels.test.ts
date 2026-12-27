import { describe, expect, it } from "vitest";
import {
  ARENA_TIERS,
  ARENA_TOTAL_LEVELS,
  PLACEMENT_TRIAL_SCENARIO_ID,
  PLACEMENT_TRIAL_SEED,
  applyRunResultToLevelProgress,
  computeArenaProgressStats,
  computeDailyChallengeSeed,
  computeLevelSeed,
  createDefaultArenaLevelProgress,
  evaluateArenaRunStars,
  getArenaLevelMetadata,
  getDailyScenarioId,
  getLevelScenarioId,
  getTierForLevel,
  getTodayUtcDateString,
  isValidDailyDateUtc,
  mergeArenaLevelProgress,
  parseArenaScenarioId,
  resolveGeneratedArenaScenario,
  sanitizeArenaLevelProgress,
} from "./arenaLevels";
import {
  ARENA_SCENARIOS,
  getScenarioById,
} from "./arenaSimulationEngine";
import {
  ARENA_ACTION_TAPE_VERSION,
  replayArenaActionTape,
  type ArenaActionTape,
} from "./arenaActionTape";

describe("Phase 1 Arena 400-Level Deterministic Engine, Placement Trial & Daily Challenge", () => {
  it("defines exactly 400 levels across 4 sequential tiers (Beginner 1-100, Easy 101-200, Intermediate 201-300, Hard 301-400) with plain instructions", () => {
    expect(ARENA_TOTAL_LEVELS).toBe(400);
    expect(ARENA_TIERS).toHaveLength(4);
    expect(ARENA_TIERS.map((t) => [t.id, t.startLevel, t.endLevel])).toEqual([
      ["beginner", 1, 100],
      ["easy", 101, 200],
      ["intermediate", 201, 300],
      ["hard", 301, 400],
    ]);

    for (const tier of ARENA_TIERS) {
      expect(tier.plainHeadline.length).toBeGreaterThan(15);
      expect(tier.plainInstructions.length).toBeGreaterThan(40);
      expect(tier.passSbIq).toBeGreaterThan(62); // Reckless cap (62) can never pass any tier
      expect(tier.twoStarSbIq).toBeGreaterThan(tier.passSbIq);
      expect(tier.threeStarSbIq).toBeGreaterThan(tier.twoStarSbIq);
    }

    expect(getTierForLevel(1).id).toBe("beginner");
    expect(getTierForLevel(100).id).toBe("beginner");
    expect(getTierForLevel(101).id).toBe("easy");
    expect(getTierForLevel(200).id).toBe("easy");
    expect(getTierForLevel(201).id).toBe("intermediate");
    expect(getTierForLevel(300).id).toBe("intermediate");
    expect(getTierForLevel(301).id).toBe("hard");
    expect(getTierForLevel(400).id).toBe("hard");
  });

  it("generates unique deterministic seeds and valid 91-bar scenarios across all 400 levels without altering the 3 classic scenarios", () => {
    // Classic scenarios remain 100% untouched
    expect(ARENA_SCENARIOS).toHaveLength(3);
    expect(ARENA_SCENARIOS.map((s) => s.id)).toEqual([
      "breakout-trap",
      "liquidity-sweep",
      "volatility-squeeze",
    ]);

    const seeds = new Set<number>();
    for (let lvl = 1; lvl <= 400; lvl++) {
      const s = computeLevelSeed(lvl);
      expect(Number.isInteger(s)).toBe(true);
      expect(s).toBeGreaterThan(0);
      seeds.add(s);
    }
    expect(seeds.size).toBe(400);

    // Every one of the 400 levels has a strictly unique mission title (without needing the level number)
    const uniqueMissionTitles = new Set<string>();
    for (let lvl = 1; lvl <= 400; lvl++) {
      const meta = getArenaLevelMetadata(getLevelScenarioId(lvl));
      expect(meta).not.toBeNull();
      uniqueMissionTitles.add(meta!.missionTitle);
    }
    expect(uniqueMissionTitles.size).toBe(400);

    // Tier difficulty parameters strictly escalate Beginner < Easy < Intermediate < Hard
    for (let i = 1; i < ARENA_TIERS.length; i++) {
      const prev = ARENA_TIERS[i - 1].difficultyParams;
      const curr = ARENA_TIERS[i].difficultyParams;
      expect(curr.volatilityScale).toBeGreaterThan(prev.volatilityScale);
      expect(curr.wickHuntRatio).toBeGreaterThan(prev.wickHuntRatio);
      expect(curr.whipsawStrength).toBeGreaterThan(prev.whipsawStrength);
      expect(curr.noiseAmplitude).toBeGreaterThan(prev.noiseAmplitude);
    }

    // Realized bar intrabar range escalates across tiers (not recycled dynamics)
    const avgBarRangePct = (lvl: number) => {
      const sc = resolveGeneratedArenaScenario(getLevelScenarioId(lvl))!;
      const total = sc.bars.reduce((acc, b) => acc + (b.high - b.low) / b.open, 0);
      return total / sc.bars.length;
    };
    const begRange = (avgBarRangePct(1) + avgBarRangePct(10) + avgBarRangePct(25)) / 3;
    const easyRange = (avgBarRangePct(101) + avgBarRangePct(110) + avgBarRangePct(125)) / 3;
    const intRange = (avgBarRangePct(201) + avgBarRangePct(210) + avgBarRangePct(225)) / 3;
    const hardRange = (avgBarRangePct(301) + avgBarRangePct(310) + avgBarRangePct(325)) / 3;
    expect(easyRange).toBeGreaterThan(begRange);
    expect(intRange).toBeGreaterThan(easyRange);
    expect(hardRange).toBeGreaterThan(intRange);

    // Spot-check deterministic bar generation across every tier boundary
    for (const lvl of [1, 50, 100, 101, 200, 201, 300, 301, 400]) {
      const id = getLevelScenarioId(lvl);
      const a = resolveGeneratedArenaScenario(id);
      const b = getScenarioById(id);
      expect(a).not.toBeNull();
      expect(a!.seed).toBe(computeLevelSeed(lvl));
      expect(a!.bars).toHaveLength(91);
      expect(b.bars[0].close).toBe(a!.bars[0].close);
      expect(b.bars[90].close).toBe(a!.bars[90].close);
    }

    // Reject out-of-range level IDs
    expect(parseArenaScenarioId("level-0")).toBeNull();
    expect(parseArenaScenarioId("level-401")).toBeNull();
    expect(parseArenaScenarioId("level-999")).toBeNull();
  });

  it("blocks HOLD-only 0-entry and early-End exploits on levels, Placement Trial, and Daily Challenge while honoring explicit Patient-Wait levels", () => {
    // 1. HOLD-only (0 entries) CANNOT pass Level 1, Placement Trial, or Daily Challenge
    const holdOnlyLevel1 = evaluateArenaRunStars({
      scenarioId: "level-1",
      sbIqScore: 90,
      recklessProfitWarning: false,
      totalEntries: 0,
      holdCount: 4,
      completedAtTick: 60,
    });
    expect(holdOnlyLevel1.passed).toBe(false);
    expect(holdOnlyLevel1.stars).toBe(0);
    expect(holdOnlyLevel1.failedGate).toBe("NO_ENTRIES");
    expect(holdOnlyLevel1.unlockedNextLevel).toBeNull();

    const holdOnlyPlacement = evaluateArenaRunStars({
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      sbIqScore: 90,
      recklessProfitWarning: false,
      totalEntries: 0,
      holdCount: 4,
      completedAtTick: 60,
    });
    expect(holdOnlyPlacement.passed).toBe(false);
    expect(holdOnlyPlacement.stars).toBe(0);
    expect(holdOnlyPlacement.failedGate).toBe("NO_ENTRIES");
    expect(holdOnlyPlacement.placedTier).toBeNull();
    expect(holdOnlyPlacement.placementUnlockedLevel).toBeNull();

    const dailyId = getDailyScenarioId("2026-12-26");
    const holdOnlyDaily = evaluateArenaRunStars({
      scenarioId: dailyId,
      sbIqScore: 90,
      recklessProfitWarning: false,
      totalEntries: 0,
      holdCount: 4,
      completedAtTick: 60,
    });
    expect(holdOnlyDaily.passed).toBe(false);
    expect(holdOnlyDaily.stars).toBe(0);
    expect(holdOnlyDaily.failedGate).toBe("NO_ENTRIES");
    expect(holdOnlyDaily.summary).toContain("Daily Challenge");
    expect(holdOnlyDaily.summary).not.toMatch(/Level cleared/i);

    // 2. Early End (< 30s) CANNOT pass even with an entry
    const earlyEndLevel1 = evaluateArenaRunStars({
      scenarioId: "level-1",
      sbIqScore: 88,
      recklessProfitWarning: false,
      totalEntries: 1,
      holdCount: 2,
      completedAtTick: 12,
    });
    expect(earlyEndLevel1.passed).toBe(false);
    expect(earlyEndLevel1.stars).toBe(0);
    expect(earlyEndLevel1.failedGate).toBe("ENDED_TOO_EARLY");
    expect(earlyEndLevel1.unlockedNextLevel).toBeNull();

    // 3. Explicit Patient-Wait level (level-15) PASSES when flat >= 45s with >= 2 HOLDs,
    //    and FAILS if ended early (< 45s) or if chased with an entry
    const pwPass = evaluateArenaRunStars({
      scenarioId: "level-15",
      sbIqScore: 90,
      recklessProfitWarning: false,
      totalEntries: 0,
      holdCount: 3,
      completedAtTick: 50,
    });
    expect(pwPass.objectiveMode).toBe("patient-wait");
    expect(pwPass.passed).toBe(true);
    expect(pwPass.stars).toBe(3);
    expect(pwPass.unlockedNextLevel).toBe(16);

    const pwEarlyFail = evaluateArenaRunStars({
      scenarioId: "level-15",
      sbIqScore: 90,
      recklessProfitWarning: false,
      totalEntries: 0,
      holdCount: 3,
      completedAtTick: 25,
    });
    expect(pwEarlyFail.passed).toBe(false);
    expect(pwEarlyFail.failedGate).toBe("ENDED_TOO_EARLY");

    const pwChasedFail = evaluateArenaRunStars({
      scenarioId: "level-15",
      sbIqScore: 90,
      recklessProfitWarning: false,
      totalEntries: 1,
      holdCount: 2,
      completedAtTick: 55,
    });
    expect(pwChasedFail.passed).toBe(false);
    expect(pwChasedFail.failedGate).toBe("PATIENT_WAIT_INCOMPLETE");
  });

  it("evaluates 3-star mastery cleanly for qualified runs and blocks reckless discipline-capped runs", () => {
    const reckless = evaluateArenaRunStars({
      scenarioId: "level-1",
      sbIqScore: 62,
      recklessProfitWarning: true,
      totalEntries: 1,
      holdCount: 1,
      completedAtTick: 45,
    });
    expect(reckless.passed).toBe(false);
    expect(reckless.stars).toBe(0);
    expect(reckless.unlockedNextLevel).toBeNull();

    const oneStar = evaluateArenaRunStars({
      scenarioId: "level-1",
      sbIqScore: 66,
      recklessProfitWarning: false,
      totalEntries: 1,
      holdCount: 2,
      completedAtTick: 45,
    });
    expect(oneStar.passed).toBe(true);
    expect(oneStar.stars).toBe(1);
    expect(oneStar.unlockedNextLevel).toBe(2);
    expect(oneStar.starThresholdsText).toContain("1★ ≥ 64");

    const twoStar = evaluateArenaRunStars({
      scenarioId: "level-101",
      sbIqScore: 80,
      recklessProfitWarning: false,
      totalEntries: 1,
      holdCount: 2,
      completedAtTick: 45,
    });
    expect(twoStar.stars).toBe(2);
    expect(twoStar.unlockedNextLevel).toBe(102);

    const threeStarFinal = evaluateArenaRunStars({
      scenarioId: "level-400",
      sbIqScore: 94,
      recklessProfitWarning: false,
      totalEntries: 1,
      holdCount: 2,
      completedAtTick: 60,
    });
    expect(threeStarFinal.passed).toBe(true);
    expect(threeStarFinal.stars).toBe(3);
    expect(threeStarFinal.unlockedNextLevel).toBeNull();
  });

  it("evaluates 1-round Placement Trial tier skip thresholds cleanly, blocks HOLD-only skips, and never downgrades unlocks", () => {
    let prog = createDefaultArenaLevelProgress("2026-12-26T00:00:00.000Z");
    expect(prog.highestUnlockedLevel).toBe(1);

    // HOLD-only placement does NOT mark placement completed or unlock anything
    const holdFail = applyRunResultToLevelProgress(prog, {
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      sbIqScore: 52,
      grade: "C",
      recklessProfitWarning: false,
      totalEntries: 0,
      holdCount: 3,
      completedAtTick: 45,
    });
    expect(holdFail.evaluation.passed).toBe(false);
    expect(holdFail.progress.placement.completed).toBe(false);
    expect(holdFail.progress.highestUnlockedLevel).toBe(1);

    const easyRes = applyRunResultToLevelProgress(prog, {
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      sbIqScore: 68,
      grade: "B",
      recklessProfitWarning: false,
      totalEntries: 1,
      holdCount: 2,
      completedAtTick: 45,
    });
    expect(easyRes.evaluation.placedTier).toBe("easy");
    expect(easyRes.progress.highestUnlockedLevel).toBe(101);

    const hardRes = applyRunResultToLevelProgress(easyRes.progress, {
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      sbIqScore: 90,
      grade: "S",
      recklessProfitWarning: false,
      totalEntries: 1,
      holdCount: 2,
      completedAtTick: 50,
    });
    expect(hardRes.evaluation.placedTier).toBe("hard");
    expect(hardRes.progress.highestUnlockedLevel).toBe(301);

    // Retaking placement with a lower score never downgrades unlock frontier
    const lowRetake = applyRunResultToLevelProgress(hardRes.progress, {
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      sbIqScore: 52,
      grade: "C",
      recklessProfitWarning: false,
      totalEntries: 1,
      holdCount: 0,
      completedAtTick: 45,
    });
    expect(lowRetake.progress.highestUnlockedLevel).toBe(301);
  });

  it("generates deterministic Daily Challenge by UTC date and validates calendar dates strictly", () => {
    const today = getTodayUtcDateString(new Date("2026-12-26T12:00:00Z"));
    expect(today).toBe("2026-12-26");
    expect(isValidDailyDateUtc("2026-12-26")).toBe(true);
    expect(isValidDailyDateUtc("2026-02-30")).toBe(false);
    expect(isValidDailyDateUtc("1999-01-01")).toBe(false);

    const dailyId = getDailyScenarioId("2026-12-26");
    const meta1 = getArenaLevelMetadata(dailyId);
    const meta2 = getArenaLevelMetadata(dailyId);
    expect(meta1).not.toBeNull();
    expect(meta1!.seed).toBe(computeDailyChallengeSeed("2026-12-26"));
    expect(meta1!.seed).toBe(meta2!.seed);
    expect(meta1!.seed).not.toBe(computeDailyChallengeSeed("2026-12-27"));
  });

  it("merges guest and server progress preserving highest unlocks and best stars cleanly", () => {
    let guest = createDefaultArenaLevelProgress("2026-12-26T10:00:00.000Z");
    guest = applyRunResultToLevelProgress(guest, {
      scenarioId: "level-1",
      sbIqScore: 90,
      grade: "S",
      recklessProfitWarning: false,
      totalEntries: 1,
      holdCount: 2,
      completedAtTick: 50,
    }).progress;
    guest = applyRunResultToLevelProgress(guest, {
      scenarioId: getDailyScenarioId("2026-12-26"),
      sbIqScore: 84,
      grade: "A",
      recklessProfitWarning: false,
      totalEntries: 1,
      holdCount: 2,
      completedAtTick: 50,
    }).progress;

    let cloud = createDefaultArenaLevelProgress("2026-12-26T09:00:00.000Z");
    cloud = applyRunResultToLevelProgress(cloud, {
      scenarioId: "level-1",
      sbIqScore: 72,
      grade: "B",
      recklessProfitWarning: false,
      totalEntries: 1,
      holdCount: 1,
      completedAtTick: 45,
      verified: true,
    }).progress;
    cloud = applyRunResultToLevelProgress(cloud, {
      scenarioId: "level-2",
      sbIqScore: 80,
      grade: "A",
      recklessProfitWarning: false,
      totalEntries: 1,
      holdCount: 2,
      completedAtTick: 45,
      verified: true,
    }).progress;

    const merged = mergeArenaLevelProgress(cloud, guest);
    const stats = computeArenaProgressStats(merged);
    expect(merged.highestUnlockedLevel).toBe(3);
    expect(merged.completedLevels["1"].stars).toBe(3);
    expect(merged.completedLevels["2"].stars).toBe(2);
    expect(stats.totalStars).toBe(5);
    expect(stats.dailyCompletedCount).toBe(1);

    // Sanitizer rejects malformed external payloads safely
    const sanitized = sanitizeArenaLevelProgress({
      highestUnlockedLevel: 9999,
      completedLevels: { "500": { stars: 99, bestSbIq: 999 } },
    });
    expect(sanitized.highestUnlockedLevel).toBe(400);
    expect(Object.keys(sanitized.completedLevels)).toHaveLength(0);
  });

  it("enforces HOLD-only exploit rejection, truthful 0-entry debrief, levelSeed, and legit BUY/SELL/HOLD clear inside replayArenaActionTape", () => {
    // 1. HOLD-only exploit tape on Level 1 FAILS to pass and reports 0% stop coverage (no 100% contradiction!)
    const holdExploitTape: ArenaActionTape = {
      version: ARENA_ACTION_TAPE_VERSION,
      scenarioId: "level-1",
      levelSeed: computeLevelSeed(1),
      endTick: 45,
      endReason: "MANUAL",
      events: [
        { tick: 4, kind: "ORDER", action: "HOLD" },
        { tick: 15, kind: "ORDER", action: "HOLD" },
      ],
    };
    const holdReplay = replayArenaActionTape(holdExploitTape);
    expect(holdReplay.ok).toBe(true);
    if (holdReplay.ok) {
      expect(holdReplay.report.stopUsagePct).toBe(0);
      expect(holdReplay.report.sbIqScore).toBeLessThanOrEqual(52);
      expect(holdReplay.report.pillars[0].summary).toContain("0 entries");
      expect(holdReplay.report.pillars[0].summary).not.toContain("100%");
      expect(holdReplay.report.coachingPoints.join(" ")).not.toContain("100% hard-stop");
      expect(holdReplay.starEvaluation.passed).toBe(false);
      expect(holdReplay.starEvaluation.stars).toBe(0);
      expect(holdReplay.starEvaluation.failedGate).toBe("NO_ENTRIES");
      expect(holdReplay.starEvaluation.unlockedNextLevel).toBeNull();
    }

    // 2. Legitimate disciplined BUY + SL/TP + HOLD strategy past >= 30s PASSES & unlocks Level 2!
    const validTape: ArenaActionTape = {
      version: ARENA_ACTION_TAPE_VERSION,
      scenarioId: "level-1",
      levelSeed: computeLevelSeed(1),
      endTick: 50,
      endReason: "MANUAL",
      events: [
        { tick: 0, kind: "CONFIG", sizePct: 25, stopLossPct: 2, takeProfitPct: 4 },
        { tick: 4, kind: "ORDER", action: "HOLD" },
        { tick: 15, kind: "ORDER", action: "HOLD" },
        { tick: 36, kind: "ORDER", action: "BUY" },
      ],
    };

    const okReplay = replayArenaActionTape(validTape);
    expect(okReplay.ok).toBe(true);
    if (okReplay.ok) {
      expect(okReplay.scenarioMeta.levelNumber).toBe(1);
      expect(okReplay.report.stopUsagePct).toBe(100);
      expect(okReplay.starEvaluation.passed).toBe(true);
      expect(okReplay.starEvaluation.stars).toBeGreaterThanOrEqual(2);
      expect(okReplay.starEvaluation.unlockedNextLevel).toBe(2);
    }

    // Tampered seed rejected with 422 TAMPERED_LEVEL_SEED
    const badSeed = replayArenaActionTape({
      ...validTape,
      levelSeed: computeLevelSeed(2),
    });
    expect(badSeed.ok).toBe(false);
    if (badSeed.ok === false) {
      expect(badSeed.status).toBe(422);
      expect(badSeed.code).toBe("TAMPERED_LEVEL_SEED");
    }

    // Spoofed stars on HOLD-only tape rejected with 422 TAMPERED_SCORE
    const spoofedStars = replayArenaActionTape(holdExploitTape, {
      stars: 3,
      sbIqScore: 90,
    });
    expect(spoofedStars.ok).toBe(false);
    if (spoofedStars.ok === false) {
      expect(spoofedStars.status).toBe(422);
      expect(spoofedStars.code).toBe("TAMPERED_SCORE");
    }

    // Placement trial with legit BUY/SL/TP/HOLD strategy passes and skips tiers
    const placementTape: ArenaActionTape = {
      version: ARENA_ACTION_TAPE_VERSION,
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      levelSeed: PLACEMENT_TRIAL_SEED,
      endTick: 52,
      endReason: "MANUAL",
      events: [
        { tick: 0, kind: "CONFIG", sizePct: 25, stopLossPct: 2, takeProfitPct: 4 },
        { tick: 3, kind: "ORDER", action: "HOLD" },
        { tick: 14, kind: "ORDER", action: "HOLD" },
        { tick: 36, kind: "ORDER", action: "BUY" },
      ],
    };
    const placementReplay = replayArenaActionTape(placementTape);
    expect(placementReplay.ok).toBe(true);
    if (placementReplay.ok) {
      expect(placementReplay.starEvaluation.passed).toBe(true);
      expect(placementReplay.starEvaluation.placedTier).not.toBeNull();
    }
  });
});
