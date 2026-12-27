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

  it("evaluates 3-star mastery cleanly and blocks reckless discipline-capped runs from passing or unlocking", () => {
    const reckless = evaluateArenaRunStars({
      scenarioId: "level-1",
      sbIqScore: 62,
      recklessProfitWarning: true,
    });
    expect(reckless.passed).toBe(false);
    expect(reckless.stars).toBe(0);
    expect(reckless.unlockedNextLevel).toBeNull();

    const oneStar = evaluateArenaRunStars({
      scenarioId: "level-1",
      sbIqScore: 66,
      recklessProfitWarning: false,
    });
    expect(oneStar.passed).toBe(true);
    expect(oneStar.stars).toBe(1);
    expect(oneStar.unlockedNextLevel).toBe(2);

    const twoStar = evaluateArenaRunStars({
      scenarioId: "level-101",
      sbIqScore: 80,
      recklessProfitWarning: false,
    });
    expect(twoStar.stars).toBe(2);
    expect(twoStar.unlockedNextLevel).toBe(102);

    const threeStarFinal = evaluateArenaRunStars({
      scenarioId: "level-400",
      sbIqScore: 94,
      recklessProfitWarning: false,
    });
    expect(threeStarFinal.passed).toBe(true);
    expect(threeStarFinal.stars).toBe(3);
    expect(threeStarFinal.unlockedNextLevel).toBeNull();
  });

  it("evaluates 1-round Placement Trial tier skip thresholds cleanly and never downgrades existing unlocks", () => {
    let prog = createDefaultArenaLevelProgress("2026-12-26T00:00:00.000Z");
    expect(prog.highestUnlockedLevel).toBe(1);

    const easyRes = applyRunResultToLevelProgress(prog, {
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      sbIqScore: 68,
      grade: "B",
      recklessProfitWarning: false,
    });
    expect(easyRes.evaluation.placedTier).toBe("easy");
    expect(easyRes.progress.highestUnlockedLevel).toBe(101);

    const hardRes = applyRunResultToLevelProgress(easyRes.progress, {
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      sbIqScore: 90,
      grade: "S",
      recklessProfitWarning: false,
    });
    expect(hardRes.evaluation.placedTier).toBe("hard");
    expect(hardRes.progress.highestUnlockedLevel).toBe(301);

    // Retaking placement with a lower score never downgrades unlock frontier
    const lowRetake = applyRunResultToLevelProgress(hardRes.progress, {
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      sbIqScore: 52,
      grade: "C",
      recklessProfitWarning: false,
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
    }).progress;
    guest = applyRunResultToLevelProgress(guest, {
      scenarioId: getDailyScenarioId("2026-12-26"),
      sbIqScore: 84,
      grade: "A",
      recklessProfitWarning: false,
    }).progress;

    let cloud = createDefaultArenaLevelProgress("2026-12-26T09:00:00.000Z");
    cloud = applyRunResultToLevelProgress(cloud, {
      scenarioId: "level-1",
      sbIqScore: 72,
      grade: "B",
      recklessProfitWarning: false,
      verified: true,
    }).progress;
    cloud = applyRunResultToLevelProgress(cloud, {
      scenarioId: "level-2",
      sbIqScore: 80,
      grade: "A",
      recklessProfitWarning: false,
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

  it("enforces levelSeed and star anti-cheat inside replayArenaActionTape", () => {
    const validTape: ArenaActionTape = {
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

    const okReplay = replayArenaActionTape(validTape);
    expect(okReplay.ok).toBe(true);
    if (okReplay.ok) {
      expect(okReplay.scenarioMeta.levelNumber).toBe(1);
      expect(okReplay.starEvaluation.passed).toBe(true);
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

    // Spoofed stars rejected with 422 TAMPERED_SCORE
    const spoofedStars = replayArenaActionTape(validTape, {
      stars: 3,
      sbIqScore: 99,
    });
    expect(spoofedStars.ok).toBe(false);
    if (spoofedStars.ok === false) {
      expect(spoofedStars.status).toBe(422);
      expect(spoofedStars.code).toBe("TAMPERED_SCORE");
    }

    // Placement trial seed verified cleanly
    const placementTape: ArenaActionTape = {
      version: ARENA_ACTION_TAPE_VERSION,
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      levelSeed: PLACEMENT_TRIAL_SEED,
      endTick: 45,
      endReason: "MANUAL",
      events: [
        { tick: 3, kind: "ORDER", action: "HOLD" },
        { tick: 14, kind: "ORDER", action: "HOLD" },
      ],
    };
    const placementReplay = replayArenaActionTape(placementTape);
    expect(placementReplay.ok).toBe(true);
  });
});
