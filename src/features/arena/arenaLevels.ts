/**
 * Stock Bloc: The Arena — Phase 1 Deterministic 400-Level Progression,
 * 1-Round Placement Trial, 3-Star Mastery, and Daily Challenge Engine.
 *
 * 100% deterministic procedural generation from integer seeds.
 * Zero static level datasets, zero live market feeds, zero real money.
 * Shared identically between browser cockpit and Express anti-cheat replay server.
 */

export type ArenaTierId = "beginner" | "easy" | "intermediate" | "hard";

export type ArenaRunMode = "classic" | "level" | "placement" | "daily";

export type ArenaConceptName =
  | "Breakout Trap"
  | "Liquidity Sweep"
  | "Volatility Squeeze";

export type ArenaObjectiveMode = "execute-setup" | "patient-wait";

export type ArenaFailedGate =
  | "NONE"
  | "ENDED_TOO_EARLY"
  | "NO_ENTRIES"
  | "PATIENT_WAIT_INCOMPLETE"
  | "DISCIPLINE_CAP"
  | "SCORE_BELOW_PASS";

export interface ArenaTierDifficultyParams {
  volatilityScale: number;
  driftScale: number;
  wickHuntRatio: number;
  fakeoutWaves: 1 | 2 | 3;
  whipsawStrength: number;
  noiseAmplitude: number;
}

export interface ArenaTierDefinition {
  id: ArenaTierId;
  label: string;
  shortLabel: string;
  startLevel: number;
  endLevel: number;
  accentHex: string;
  difficultyLabel: "Standard" | "Elevated" | "High Volatility";
  plainHeadline: string;
  plainInstructions: string;
  coachingRule: string;
  passSbIq: number;
  twoStarSbIq: number;
  threeStarSbIq: number;
  difficultyParams: ArenaTierDifficultyParams;
}

export const ARENA_TOTAL_LEVELS = 400;
export const ARENA_LEVEL_PROGRESS_STORAGE_KEY = "sb_arena_level_progress_v1";
export const PLACEMENT_TRIAL_SCENARIO_ID = "placement-trial" as const;
export const PLACEMENT_TRIAL_SEED = 84020261;

/** Minimum mission elapsed seconds required to qualify for clear/unlock/Daily/Placement */
export const ARENA_MIN_DECISION_SECONDS = 30;
/** Minimum mission elapsed seconds required on explicit Patient-Wait trap levels */
export const ARENA_MIN_PATIENT_WAIT_SECONDS = 45;
/** Minimum BUY/SELL entries required on standard Execute-Setup missions */
export const ARENA_MIN_ENTRIES_EXECUTE = 1;
/** Minimum HOLD presses required on explicit Patient-Wait missions */
export const ARENA_MIN_HOLDS_PATIENT_WAIT = 2;

export const ARENA_TIERS: readonly ArenaTierDefinition[] = [
  {
    id: "beginner",
    label: "Beginner",
    shortLabel: "BEG",
    startLevel: 1,
    endLevel: 100,
    accentHex: "#00f5d4",
    difficultyLabel: "Standard",
    plainHeadline: "Learn patience, stop-loss safety, and clean first entries.",
    plainInstructions:
      "Do not chase the first green spike. Arm a 2% Stop Loss, keep size at 10%–25%, wait out the fakeout with HOLD, then take at least 1 planned BUY/SELL entry and stay past 30s (except explicit Patient-Wait levels).",
    coachingRule:
      "1★ ≥ 64 · 2★ ≥ 76 · 3★ ≥ 88 SB IQ · Requires ≥1 BUY/SELL & ≥30s (or ≥45s flat on Patient-Wait traps). HOLD-only 0 entries cannot clear standard levels.",
    passSbIq: 64,
    twoStarSbIq: 76,
    threeStarSbIq: 88,
    difficultyParams: {
      volatilityScale: 0.92,
      driftScale: 0.94,
      wickHuntRatio: 0.28,
      fakeoutWaves: 1,
      whipsawStrength: 0.08,
      noiseAmplitude: 0.16,
    },
  },
  {
    id: "easy",
    label: "Easy",
    shortLabel: "EASY",
    startLevel: 101,
    endLevel: 200,
    accentHex: "#38bdf8",
    difficultyLabel: "Standard",
    plainHeadline: "Survive deeper stop-runs and bottom sweeps.",
    plainInstructions:
      "Deeper wicks flush crowded floors before the snapback. Stay calm with HOLD through the sweep, then execute a sized BUY/SELL with Stop Loss and hold past 30s.",
    coachingRule:
      "1★ ≥ 68 · 2★ ≥ 78 · 3★ ≥ 89 SB IQ · Requires ≥1 BUY/SELL & ≥30s (or ≥45s flat on Patient-Wait traps). Deeper stop-hunt wicks test stop placement.",
    passSbIq: 68,
    twoStarSbIq: 78,
    threeStarSbIq: 89,
    difficultyParams: {
      volatilityScale: 1.18,
      driftScale: 1.12,
      wickHuntRatio: 0.52,
      fakeoutWaves: 1,
      whipsawStrength: 0.24,
      noiseAmplitude: 0.26,
    },
  },
  {
    id: "intermediate",
    label: "Intermediate",
    shortLabel: "INT",
    startLevel: 201,
    endLevel: 300,
    accentHex: "#f59e0b",
    difficultyLabel: "Elevated",
    plainHeadline: "Master dual-wave fakeouts, whipsaws, and short setups.",
    plainInstructions:
      "Two-way whipsaw coils erupt both directions before the real break. Size small (10%–25%), never over-trade, execute a protected BUY or SELL after confirmation, and stay past 30s.",
    coachingRule:
      "1★ ≥ 72 · 2★ ≥ 82 · 3★ ≥ 90 SB IQ · Requires ≥1 BUY/SELL & ≥30s. Dual-wave fakeouts + sharper whipsaws punish early chases.",
    passSbIq: 72,
    twoStarSbIq: 82,
    threeStarSbIq: 90,
    difficultyParams: {
      volatilityScale: 1.48,
      driftScale: 1.32,
      wickHuntRatio: 0.78,
      fakeoutWaves: 2,
      whipsawStrength: 0.48,
      noiseAmplitude: 0.38,
    },
  },
  {
    id: "hard",
    label: "Hard",
    shortLabel: "HARD",
    startLevel: 301,
    endLevel: 400,
    accentHex: "#f43f5e",
    difficultyLabel: "High Volatility",
    plainHeadline: "High-speed tri-wave trap cascade & volatility gauntlet.",
    plainInstructions:
      "Three layered trap waves and aggressive stop-hunting wicks shred oversized bets. Protect every entry with a hard Stop Loss, stay small, execute a real setup, and survive past 30s.",
    coachingRule:
      "1★ ≥ 75 · 2★ ≥ 85 · 3★ ≥ 92 SB IQ · Requires ≥1 BUY/SELL & ≥30s. Maximum volatility, tri-wave fakeouts, and institutional discipline required.",
    passSbIq: 75,
    twoStarSbIq: 85,
    threeStarSbIq: 92,
    difficultyParams: {
      volatilityScale: 1.84,
      driftScale: 1.54,
      wickHuntRatio: 1.08,
      fakeoutWaves: 3,
      whipsawStrength: 0.74,
      noiseAmplitude: 0.52,
    },
  },
] as const;

export const DAILY_CHALLENGE_STAR_THRESHOLDS = {
  passSbIq: 68,
  twoStarSbIq: 80,
  threeStarSbIq: 90,
} as const;

export const PLACEMENT_SKIP_THRESHOLDS = {
  hardSbIq: 88,
  hardUnlockLevel: 301,
  intermediateSbIq: 76,
  intermediateUnlockLevel: 201,
  easySbIq: 64,
  easyUnlockLevel: 101,
  beginnerUnlockLevel: 1,
} as const;

export interface ParsedArenaScenarioMeta {
  mode: ArenaRunMode;
  scenarioId: string;
  levelNumber: number | null;
  tierId: ArenaTierId | null;
  dailyDateUtc: string | null;
  expectedSeed: number | null;
}

export interface ArenaScenarioObjectiveSpec {
  mode: ArenaRunMode;
  objectiveMode: ArenaObjectiveMode;
  minMissionSeconds: number;
  minEntries: number;
  minHolds: number;
  badgeLabel: string;
  plainRule: string;
}

export interface ArenaLevelMetadata {
  mode: "level" | "placement" | "daily";
  scenarioId: string;
  levelNumber: number | null;
  tierId: ArenaTierId;
  tierLabel: string;
  dailyDateUtc: string | null;
  seed: number;
  title: string;
  missionTitle: string;
  symbol: string;
  conceptName: ArenaConceptName;
  objectiveMode: ArenaObjectiveMode;
  minMissionSeconds: number;
  minEntries: number;
  plainInstructions: string;
  passSbIq: number;
  twoStarSbIq: number;
  threeStarSbIq: number;
  difficultyParams: ArenaTierDifficultyParams;
}

export interface ArenaLevelCompletionRecord {
  stars: 1 | 2 | 3;
  bestSbIq: number;
  bestGrade: "S" | "A" | "B" | "C" | "D";
  receiptId?: string;
  verified?: boolean;
  updatedAt: string;
}

export interface ArenaDailyCompletionRecord {
  dateUtc: string;
  stars: 1 | 2 | 3;
  sbIqScore: number;
  grade: "S" | "A" | "B" | "C" | "D";
  receiptId?: string;
  verified?: boolean;
  completedAt: string;
}

export interface ArenaPlacementState {
  completed: boolean;
  placedTier: ArenaTierId | null;
  unlockedLevel: number;
  sbIqScore: number | null;
  receiptId?: string;
  verified?: boolean;
  completedAt?: string;
}

export interface ArenaLevelProgressState {
  highestUnlockedLevel: number;
  completedLevels: Record<string, ArenaLevelCompletionRecord>;
  placement: ArenaPlacementState;
  dailyCompletions: Record<string, ArenaDailyCompletionRecord>;
  updatedAt: string;
}

export interface ArenaStarEvaluation {
  mode: ArenaRunMode;
  objectiveMode: ArenaObjectiveMode;
  passed: boolean;
  stars: 0 | 1 | 2 | 3;
  failedGate: ArenaFailedGate;
  passSbIq: number;
  twoStarSbIq: number;
  threeStarSbIq: number;
  minMissionSeconds: number;
  minEntries: number;
  starThresholdsText: string;
  unlockedNextLevel: number | null;
  placedTier: ArenaTierId | null;
  placementUnlockedLevel: number | null;
  summary: string;
}

export interface GeneratedArenaBar {
  tick: number;
  timeLabel: string;
  open: number;
  high: number;
  low: number;
  close: number;
  ema: number;
  volume: number;
  regime: "Compression" | "Expansion" | "Sweep" | "Trend" | "Mean Revert";
  catalyst?: string;
}

export interface GeneratedArenaScenario {
  id: string;
  name: string;
  symbol: string;
  instrumentLabel: string;
  difficulty: "Standard" | "Elevated" | "High Volatility";
  durationSeconds: number;
  startingCapital: number;
  basePrice: number;
  seed: number;
  conceptName: ArenaConceptName;
  conceptPlainSummary: string;
  conceptWhatHappened: string;
  brief: string;
  disciplineObjective: string;
  bars: GeneratedArenaBar[];
}

const LEVEL_ID_REGEX = /^level-([1-9]\d{0,2})$/;
const DAILY_ID_REGEX = /^daily-(\d{4}-\d{2}-\d{2})$/;
const DATE_UTC_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

const SCENARIO_CACHE_LIMIT = 24;
const scenarioCache = new Map<string, GeneratedArenaScenario>();

function deterministicSeedHash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const unsigned = (h >>> 0) % 2_000_000_000;
  return unsigned === 0 ? 101_390_423 : unsigned;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatTickClock(tick: number): string {
  const mins = Math.floor(tick / 60);
  const secs = tick % 60;
  return `T+${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function getTierForLevel(levelNumber: number): ArenaTierDefinition {
  const safe = Math.min(ARENA_TOTAL_LEVELS, Math.max(1, Math.floor(levelNumber)));
  if (safe <= 100) return ARENA_TIERS[0];
  if (safe <= 200) return ARENA_TIERS[1];
  if (safe <= 300) return ARENA_TIERS[2];
  return ARENA_TIERS[3];
}

export function getTierById(tierId: ArenaTierId): ArenaTierDefinition {
  return ARENA_TIERS.find((t) => t.id === tierId) ?? ARENA_TIERS[0];
}

export function computeLevelSeed(levelNumber: number): number {
  const safe = Math.min(ARENA_TOTAL_LEVELS, Math.max(1, Math.floor(levelNumber)));
  return deterministicSeedHash(`SB_ARENA_LVL_V1:${safe}`);
}

export function getLevelScenarioId(levelNumber: number): `level-${number}` {
  const safe = Math.min(ARENA_TOTAL_LEVELS, Math.max(1, Math.floor(levelNumber)));
  return `level-${safe}`;
}

export function getTodayUtcDateString(now: Date = new Date()): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function getYesterdayUtcDateString(now: Date = new Date()): string {
  const prev = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  return getTodayUtcDateString(prev);
}

export function isValidDailyDateUtc(dateUtc: string): boolean {
  const m = DATE_UTC_REGEX.exec(dateUtc);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 2024 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function computeDailyChallengeSeed(dateUtc: string): number {
  return deterministicSeedHash(`SB_ARENA_DAILY_V1:${dateUtc}`);
}

export function getDailyScenarioId(dateUtc: string = getTodayUtcDateString()): `daily-${string}` {
  return `daily-${dateUtc}`;
}

export function parseArenaScenarioId(scenarioId: string): ParsedArenaScenarioMeta | null {
  if (
    scenarioId === "breakout-trap" ||
    scenarioId === "liquidity-sweep" ||
    scenarioId === "volatility-squeeze"
  ) {
    return {
      mode: "classic",
      scenarioId,
      levelNumber: null,
      tierId: null,
      dailyDateUtc: null,
      expectedSeed:
        scenarioId === "breakout-trap"
          ? 41029
          : scenarioId === "liquidity-sweep"
          ? 78213
          : 93511,
    };
  }

  if (scenarioId === PLACEMENT_TRIAL_SCENARIO_ID) {
    return {
      mode: "placement",
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      levelNumber: null,
      tierId: "intermediate",
      dailyDateUtc: null,
      expectedSeed: PLACEMENT_TRIAL_SEED,
    };
  }

  const levelMatch = LEVEL_ID_REGEX.exec(scenarioId);
  if (levelMatch) {
    const levelNumber = Number(levelMatch[1]);
    if (
      Number.isInteger(levelNumber) &&
      levelNumber >= 1 &&
      levelNumber <= ARENA_TOTAL_LEVELS
    ) {
      const tier = getTierForLevel(levelNumber);
      return {
        mode: "level",
        scenarioId,
        levelNumber,
        tierId: tier.id,
        dailyDateUtc: null,
        expectedSeed: computeLevelSeed(levelNumber),
      };
    }
    return null;
  }

  const dailyMatch = DAILY_ID_REGEX.exec(scenarioId);
  if (dailyMatch) {
    const dateUtc = dailyMatch[1];
    if (isValidDailyDateUtc(dateUtc)) {
      const seed = computeDailyChallengeSeed(dateUtc);
      const tierIdx = seed % ARENA_TIERS.length;
      return {
        mode: "daily",
        scenarioId,
        levelNumber: null,
        tierId: ARENA_TIERS[tierIdx].id,
        dailyDateUtc: dateUtc,
        expectedSeed: seed,
      };
    }
    return null;
  }

  return null;
}

const CONCEPT_CYCLE: readonly ArenaConceptName[] = [
  "Breakout Trap",
  "Liquidity Sweep",
  "Volatility Squeeze",
];

const SECTOR_PREFIXES = [
  "CYB",
  "ORB",
  "GRD",
  "NXS",
  "VLT",
  "QNT",
  "SOL",
  "AEX",
  "PLS",
  "KRN",
] as const;

/**
 * 4 Tier-Specific Unique Title Banks (20 distinct adjectives × 5 distinct structures = 100
 * unique mission names per tier → 400 strictly unique level names across Lv 1–400).
 */
const TIER_TITLE_BANKS: Record<
  ArenaTierId,
  { prefixes: readonly string[]; suffixes: readonly string[] }
> = {
  beginner: {
    prefixes: [
      "Opening Bell",
      "First Green",
      "Retail Chase",
      "Morning Gap",
      "Rookie Spike",
      "Early Wick",
      "Shallow Floor",
      "Breakout Bait",
      "Quiet Base",
      "Candle Tease",
      "Mid-Morning",
      "Hype Impulse",
      "Impulse Peak",
      "Range Edge",
      "Support Step",
      "Pullback Test",
      "Clean Shelf",
      "Reclaim Line",
      "Patience Drill",
      "Entry Gate",
    ],
    suffixes: [
      "Trap",
      "Fakeout",
      "Snapback",
      "Reclaim",
      "Snare",
    ],
  },
  easy: {
    prefixes: [
      "Double-Tap",
      "Floor Sweep",
      "Stop-Run",
      "Midday Wash",
      "False Support",
      "Deep Wick",
      "Panic Flush",
      "Liquidity Dip",
      "Undercut",
      "Shadow Drop",
      "Pocket Drain",
      "Bear Bait",
      "Demand Probe",
      "Shakeout Low",
      "Shelf Sweep",
      "Spring Load",
      "Range Flush",
      "Vault Bounce",
      "Bid Absorb",
      "Rebound Pivot",
    ],
    suffixes: [
      "Sweep",
      "Flush",
      "Washout",
      "Spring",
      "Rotation",
    ],
  },
  intermediate: {
    prefixes: [
      "Two-Way Coil",
      "Gamma Pinch",
      "Inverted Ridge",
      "Whipsaw Knot",
      "Dual Fakeout",
      "Squeeze Vise",
      "Crossfire Tape",
      "Delta Twist",
      "Compression Arc",
      "False Breakout",
      "Mid-Session Flip",
      "Mean-Revert Hook",
      "Trend Inversion",
      "Volatility Hinge",
      "Twin Spike",
      "Trap Corridor",
      "Split Impulse",
      "Knife-Edge Coil",
      "Reversal Shelf",
      "Range Fracture",
    ],
    suffixes: [
      "Whipsaw",
      "Gauntlet",
      "Squeeze",
      "Inversion",
      "Break",
    ],
  },
  hard: {
    prefixes: [
      "Apex Tri-Wave",
      "Flash Cascade",
      "Margin Shredder",
      "Blackout Wick",
      "Venom Sweep",
      "Hyper-Slip",
      "Iron Condor",
      "Razor Liquidity",
      "Phantom Bid",
      "Stop-Cluster",
      "Vortex Reversal",
      "Shockwave Tape",
      "Zero-Mercy",
      "Crimson Flush",
      "Overload Coil",
      "Triple Ambush",
      "Obsidian Spike",
      "Fracture Zone",
      "Omega Squeeze",
      "Final Crucible",
    ],
    suffixes: [
      "Cascade",
      "Ambush",
      "Tempest",
      "Gauntlet",
      "Crucible",
    ],
  },
};

export function getUniqueMissionTitleForLevel(levelNumber: number): string {
  const clamped = Math.min(ARENA_TOTAL_LEVELS, Math.max(1, Math.round(levelNumber)));
  const tier = getTierForLevel(clamped);
  const bank = TIER_TITLE_BANKS[tier.id];
  const localIdx = clamped - tier.startLevel; // 0..99
  const prefixIdx = Math.floor(localIdx / bank.suffixes.length) % bank.prefixes.length;
  const suffixIdx = localIdx % bank.suffixes.length;
  return `${bank.prefixes[prefixIdx]} ${bank.suffixes[suffixIdx]}`;
}

/**
 * Only a small, explicitly-labeled set of Beginner/Easy pure-trap levels (10 of 400:
 * Lv 15, 30, 45, 60, 75, 90, 105, 120, 135, 150) use the explicit "patient-wait" objective.
 * Level 1, Placement Trial, Daily Challenge, and all other 390 levels require active
 * BUY/SELL execution (>= 1 entry) + >= 30s elapsed.
 */
export function isExplicitPatientWaitLevel(levelNumber: number | null): boolean {
  return (
    levelNumber !== null &&
    levelNumber >= 15 &&
    levelNumber <= 150 &&
    levelNumber % 15 === 0
  );
}

export function getScenarioObjectiveSpec(scenarioId: string): ArenaScenarioObjectiveSpec {
  const parsed = parseArenaScenarioId(scenarioId);
  if (!parsed || parsed.mode === "classic") {
    return {
      mode: "classic",
      objectiveMode: "execute-setup",
      minMissionSeconds: ARENA_MIN_DECISION_SECONDS,
      minEntries: ARENA_MIN_ENTRIES_EXECUTE,
      minHolds: 0,
      badgeLabel: "ACTIVE SETUP · ≥1 ENTRY & ≥30s",
      plainRule:
        "Wait out the fakeout, then execute at least 1 sized BUY or SELL with a Stop Loss and stay past 30s.",
    };
  }

  if (parsed.mode === "level" && isExplicitPatientWaitLevel(parsed.levelNumber)) {
    return {
      mode: "level",
      objectiveMode: "patient-wait",
      minMissionSeconds: ARENA_MIN_PATIENT_WAIT_SECONDS,
      minEntries: 0,
      minHolds: ARENA_MIN_HOLDS_PATIENT_WAIT,
      badgeLabel: "PATIENT-WAIT TRAP · HOLD ≥45s",
      plainRule:
        "Explicit Patient-Wait Objective: Stay flat (no chasing) using ≥2 HOLD presses through at least 45s to clear this pure trap.",
    };
  }

  if (parsed.mode === "placement") {
    return {
      mode: "placement",
      objectiveMode: "execute-setup",
      minMissionSeconds: ARENA_MIN_DECISION_SECONDS,
      minEntries: ARENA_MIN_ENTRIES_EXECUTE,
      minHolds: 0,
      badgeLabel: "PLACEMENT CHECK · ≥1 ENTRY & ≥30s",
      plainRule:
        "Placement Trial requires ≥1 sized BUY or SELL with a Stop Loss and ≥30s elapsed. HOLD-only (0 entries) cannot skip tiers.",
    };
  }

  if (parsed.mode === "daily") {
    return {
      mode: "daily",
      objectiveMode: "execute-setup",
      minMissionSeconds: ARENA_MIN_DECISION_SECONDS,
      minEntries: ARENA_MIN_ENTRIES_EXECUTE,
      minHolds: 0,
      badgeLabel: "DAILY CHALLENGE · ≥1 ENTRY & ≥30s",
      plainRule:
        "Daily Challenge requires ≥1 sized BUY or SELL with a Stop Loss and ≥30s elapsed. HOLD-only (0 entries) cannot clear today's challenge.",
    };
  }

  return {
    mode: "level",
    objectiveMode: "execute-setup",
    minMissionSeconds: ARENA_MIN_DECISION_SECONDS,
    minEntries: ARENA_MIN_ENTRIES_EXECUTE,
    minHolds: 0,
    badgeLabel: "ACTIVE SETUP · ≥1 ENTRY & ≥30s",
    plainRule:
      "Wait through the trap, then execute ≥1 sized BUY or SELL with a Stop Loss and stay past 30s. HOLD-only (0 entries) cannot unlock the next level.",
  };
}

function pickConceptForLevel(levelNumber: number, seed: number): ArenaConceptName {
  if (levelNumber <= 100) {
    const slot = (levelNumber - 1) % 5;
    if (slot === 0 || slot === 2) return "Breakout Trap";
    if (slot === 1 || slot === 3) return "Liquidity Sweep";
    return "Volatility Squeeze";
  }
  if (levelNumber <= 200) {
    const slot = (levelNumber - 1) % 3;
    return slot === 0
      ? "Liquidity Sweep"
      : slot === 1
      ? "Breakout Trap"
      : "Volatility Squeeze";
  }
  return CONCEPT_CYCLE[(levelNumber + seed) % CONCEPT_CYCLE.length];
}

export function getArenaLevelMetadata(scenarioId: string): ArenaLevelMetadata | null {
  const parsed = parseArenaScenarioId(scenarioId);
  if (!parsed || parsed.mode === "classic" || parsed.expectedSeed === null) {
    return null;
  }

  const seed = parsed.expectedSeed;
  const objSpec = getScenarioObjectiveSpec(scenarioId);

  if (parsed.mode === "placement") {
    const intTier = getTierById("intermediate");
    return {
      mode: "placement",
      scenarioId: PLACEMENT_TRIAL_SCENARIO_ID,
      levelNumber: null,
      tierId: "intermediate",
      tierLabel: "Placement Trial",
      dailyDateUtc: null,
      seed,
      title: "1-Round Placement Trial",
      missionTitle: "Placement Skill Check",
      symbol: "SYN-TRIAL",
      conceptName: "Breakout Trap",
      objectiveMode: objSpec.objectiveMode,
      minMissionSeconds: objSpec.minMissionSeconds,
      minEntries: objSpec.minEntries,
      plainInstructions:
        "One 90-second skill check to skip tiers: dodge the opening spike, arm a 2% Stop Loss, execute at least 1 sized BUY/SELL (10%–25%), and stay past 30s. Score 64+ for Easy (Lv 101), 76+ for Intermediate (Lv 201), or 88+ for Hard (Lv 301). HOLD-only 0 entries cannot skip tiers.",
      passSbIq: PLACEMENT_SKIP_THRESHOLDS.easySbIq,
      twoStarSbIq: PLACEMENT_SKIP_THRESHOLDS.intermediateSbIq,
      threeStarSbIq: PLACEMENT_SKIP_THRESHOLDS.hardSbIq,
      difficultyParams: intTier.difficultyParams,
    };
  }

  if (parsed.mode === "daily" && parsed.dailyDateUtc) {
    const tier = getTierById(parsed.tierId ?? "easy");
    const concept = CONCEPT_CYCLE[seed % CONCEPT_CYCLE.length];
    const code = parsed.dailyDateUtc.replace(/-/g, "").slice(4);
    return {
      mode: "daily",
      scenarioId: parsed.scenarioId,
      levelNumber: null,
      tierId: tier.id,
      tierLabel: `Daily · ${tier.label}`,
      dailyDateUtc: parsed.dailyDateUtc,
      seed,
      title: `Daily Challenge · ${parsed.dailyDateUtc}`,
      missionTitle: `Daily ${concept} (${parsed.dailyDateUtc})`,
      symbol: `SYN-D${code}`,
      conceptName: concept,
      objectiveMode: objSpec.objectiveMode,
      minMissionSeconds: objSpec.minMissionSeconds,
      minEntries: objSpec.minEntries,
      plainInstructions: `Today's global UTC simulation (${concept} · ${tier.label} pace). Execute ≥1 sized BUY/SELL with a Stop Loss and stay past 30s — 1★ ≥ ${DAILY_CHALLENGE_STAR_THRESHOLDS.passSbIq} · 2★ ≥ ${DAILY_CHALLENGE_STAR_THRESHOLDS.twoStarSbIq} · 3★ ≥ ${DAILY_CHALLENGE_STAR_THRESHOLDS.threeStarSbIq} SB IQ.`,
      passSbIq: DAILY_CHALLENGE_STAR_THRESHOLDS.passSbIq,
      twoStarSbIq: DAILY_CHALLENGE_STAR_THRESHOLDS.twoStarSbIq,
      threeStarSbIq: DAILY_CHALLENGE_STAR_THRESHOLDS.threeStarSbIq,
      difficultyParams: tier.difficultyParams,
    };
  }

  if (parsed.mode === "level" && parsed.levelNumber !== null) {
    const levelNumber = parsed.levelNumber;
    const tier = getTierForLevel(levelNumber);
    const concept = pickConceptForLevel(levelNumber, seed);
    const prefix = SECTOR_PREFIXES[seed % SECTOR_PREFIXES.length];
    const missionTitle = getUniqueMissionTitleForLevel(levelNumber);
    const padded = String(levelNumber).padStart(3, "0");
    return {
      mode: "level",
      scenarioId: parsed.scenarioId,
      levelNumber,
      tierId: tier.id,
      tierLabel: tier.label,
      dailyDateUtc: null,
      seed,
      title: `Level ${levelNumber} · ${missionTitle}`,
      missionTitle,
      symbol: `SYN-${prefix}${padded}`,
      conceptName: concept,
      objectiveMode: objSpec.objectiveMode,
      minMissionSeconds: objSpec.minMissionSeconds,
      minEntries: objSpec.minEntries,
      plainInstructions:
        objSpec.objectiveMode === "patient-wait"
          ? `PATIENT-WAIT TRAP LEVEL: Do not chase any spike. Tap HOLD at least twice and stay disciplined past 45s to clear this pure trap (${tier.passSbIq}+ SB IQ for 1★).`
          : tier.plainInstructions,
      passSbIq: tier.passSbIq,
      twoStarSbIq: tier.twoStarSbIq,
      threeStarSbIq: tier.threeStarSbIq,
      difficultyParams: tier.difficultyParams,
    };
  }

  return null;
}

function buildGeneratedBars(
  basePrice: number,
  seed: number,
  concept: ArenaConceptName,
  tierIndex: number, // 0=beginner, 1=easy, 2=intermediate, 3=hard
  levelProgressRatio: number // 0..1 within tier
): GeneratedArenaBar[] {
  const rng = createMulberry32(seed);
  const tierDef = ARENA_TIERS[Math.min(ARENA_TIERS.length - 1, Math.max(0, tierIndex))];
  const dp = tierDef.difficultyParams;
  const bars: GeneratedArenaBar[] = [];
  let prevClose = basePrice;
  let ema = basePrice;

  // Real escalating difficulty parameters per tier + subtle progression inside each 100-level band
  const volScale = dp.volatilityScale * (1 + levelProgressRatio * 0.14);
  const driftScale = dp.driftScale * (1 + levelProgressRatio * 0.08);
  const wickScale = 0.85 + dp.wickHuntRatio * (1 + levelProgressRatio * 0.12);
  const whipsawAmp = dp.whipsawStrength;
  const fakeoutWaves = dp.fakeoutWaves;

  const p1End = 12 + Math.floor(rng() * 7); // 12..18
  const p2End = p1End + 13 + Math.floor(rng() * 7); // ~26..37
  const p3End = p2End + 10 + Math.floor(rng() * 7); // ~38..52
  const p4End = Math.min(82, p3End + 22 + Math.floor(rng() * 8)); // ~64..82
  const invertBias = tierIndex >= 2 && rng() > 0.52;

  for (let tick = 0; tick <= 90; tick++) {
    let driftPct = 0;
    let volPct = 0.002 * volScale;
    let regime: GeneratedArenaBar["regime"] = "Compression";
    let catalyst: string | undefined;

    if (concept === "Breakout Trap") {
      if (tick <= p1End) {
        driftPct = 0.004 * driftScale;
        volPct = 0.0021 * volScale;
        regime = "Expansion";
        if (tick === Math.round(p1End * 0.6)) catalyst = "Simulated Opening Impulse";
      } else if (tick <= p2End) {
        driftPct = -0.0054 * driftScale;
        volPct = 0.0033 * volScale;
        regime = "Sweep";
        if (tick === p1End + 5) catalyst = "Simulated Bull Trap Flush";
      } else if (tick <= p3End) {
        // Intermediate/Hard inject a second fakeout head-fake inside the base
        const isSecondFakeout = fakeoutWaves >= 2 && tick >= p2End + 3 && tick <= p2End + 6;
        driftPct = isSecondFakeout
          ? (tick % 2 === 0 ? 0.0036 : -0.0041) * driftScale
          : 0.0005 * driftScale;
        volPct = (isSecondFakeout ? 0.0034 : 0.0018) * volScale;
        regime = isSecondFakeout ? "Sweep" : "Compression";
        if (tick === Math.round((p2End + p3End) / 2)) {
          catalyst =
            fakeoutWaves >= 2
              ? "Simulated Secondary Fakeout Sweep"
              : "Simulated Bid Absorption";
        }
      } else if (tick <= p4End) {
        // Hard tier injects a mid-trend stop-hunt shakeout wave (3rd wave)
        const isThirdWave = fakeoutWaves >= 3 && tick >= p3End + 11 && tick <= p3End + 14;
        driftPct = isThirdWave
          ? (invertBias ? 0.0045 : -0.0048) * driftScale
          : (invertBias ? -0.0033 : 0.0034) * driftScale;
        volPct = (isThirdWave ? 0.004 : 0.0021) * volScale;
        regime = isThirdWave ? "Sweep" : "Trend";
        if (tick === p3End + 6) catalyst = "Simulated Confirmed Reclaim";
        if (isThirdWave && tick === p3End + 12) catalyst = "Simulated Hard-Tier Stop Hunt";
      } else {
        driftPct = (invertBias ? 0.001 : -0.0009) * driftScale;
        volPct = 0.002 * volScale;
        regime = "Mean Revert";
        if (tick === p4End + 4) catalyst = "Simulated Late Profit Taking";
      }
    } else if (concept === "Liquidity Sweep") {
      if (tick <= p1End + 2) {
        driftPct = -0.0047 * driftScale;
        volPct = 0.003 * volScale;
        regime = "Sweep";
        if (tick === Math.round(p1End * 0.7)) catalyst = "Simulated Support Stop-Run";
      } else if (tick <= p2End + 1) {
        const isDoubleSweep = fakeoutWaves >= 2 && tick >= p1End + 8 && tick <= p1End + 11;
        driftPct = isDoubleSweep ? -0.0042 * driftScale : 0.0013 * driftScale;
        volPct = (isDoubleSweep ? 0.0036 : 0.0024) * volScale;
        regime = isDoubleSweep ? "Sweep" : "Mean Revert";
        if (tick === p1End + 7) catalyst = "Simulated Demand Stabilization";
        if (isDoubleSweep && tick === p1End + 9) catalyst = "Simulated Secondary Liquidity Flush";
      } else if (tick <= p4End - 4) {
        const isThirdShake = fakeoutWaves >= 3 && tick >= p2End + 15 && tick <= p2End + 18;
        driftPct = isThirdShake ? -0.0046 * driftScale : 0.0035 * driftScale;
        volPct = (isThirdShake ? 0.0039 : 0.0021) * volScale;
        regime = isThirdShake ? "Sweep" : "Trend";
        if (tick === p2End + 10) catalyst = "Simulated Range Re-Entry";
      } else {
        driftPct = -0.0018 * driftScale;
        volPct = 0.0026 * volScale;
        regime = "Mean Revert";
        if (tick === p4End) catalyst = "Simulated Upper Liquidity Test";
      }
    } else {
      // Volatility Squeeze
      if (tick <= p1End + 5) {
        driftPct = (tick % 4 < 2 ? 1 : -1) * 0.0009 * driftScale;
        volPct = 0.0014 * volScale;
        regime = "Compression";
        if (tick === Math.round(p1End * 0.8)) catalyst = "Simulated Coil Tightening";
      } else if (tick <= p3End - 2) {
        const flipCadence = fakeoutWaves >= 3 ? 4 : fakeoutWaves === 2 ? 5 : 6;
        driftPct =
          (tick % flipCadence < Math.ceil(flipCadence / 2) ? 1 : -1) *
          0.0046 *
          driftScale *
          (1 + whipsawAmp * 0.35);
        volPct = 0.0042 * volScale;
        regime = "Expansion";
        if (tick === p1End + 10) catalyst = "Simulated Two-Way Whipsaw";
      } else if (tick <= p4End) {
        const isCounterSnap = fakeoutWaves >= 3 && tick >= p3End + 9 && tick <= p3End + 12;
        driftPct = isCounterSnap ? 0.0048 * driftScale : -0.0037 * driftScale;
        volPct = (isCounterSnap ? 0.0041 : 0.0025) * volScale;
        regime = isCounterSnap ? "Sweep" : "Trend";
        if (tick === p3End + 4) catalyst = "Simulated Breakdown Cascade";
      } else {
        driftPct = 0.0015 * driftScale;
        volPct = 0.0022 * volScale;
        regime = "Mean Revert";
        if (tick === p4End + 3) catalyst = "Simulated Short Cover Bounce";
      }
    }

    // Tier-specific whipsaw micro-shock & deeper stop-hunt wicks on Sweep/Expansion bars
    const whipsawJitter =
      whipsawAmp > 0 && tick > 4 && tick % (6 - Math.min(3, tierIndex)) === 0
        ? (rng() > 0.5 ? 1 : -1) * whipsawAmp * 0.0026
        : 0;
    const noise = (rng() - 0.5) * 2 * volPct * (0.85 + dp.noiseAmplitude * 0.65);
    const open = round2(prevClose);
    const close = round2(Math.max(12, open * (1 + driftPct + noise + whipsawJitter)));
    const sweepWickBoost = regime === "Sweep" || regime === "Expansion" ? 1.38 : 1.0;
    const wickUp = Math.abs((0.25 + rng()) * volPct * wickScale * sweepWickBoost);
    const wickDown = Math.abs((0.25 + rng()) * volPct * wickScale * sweepWickBoost);
    const high = round2(Math.max(open, close) * (1 + wickUp));
    const low = round2(Math.max(6, Math.min(open, close) * (1 - wickDown)));
    ema = tick === 0 ? close : round2(ema * 0.82 + close * 0.18);
    const volume =
      1400 +
      Math.round(
        Math.abs(driftPct + noise + whipsawJitter) * (420_000 + tierIndex * 85_000) +
          rng() * 1900
      );

    bars.push({
      tick,
      timeLabel: formatTickClock(tick),
      open,
      high,
      low,
      close,
      ema,
      volume,
      regime,
      catalyst,
    });
    prevClose = close;
  }

  return bars;
}

function getConceptCopy(concept: ArenaConceptName): {
  summary: string;
  whatHappened: string;
  brief: string;
  objective: string;
} {
  if (concept === "Liquidity Sweep") {
    return {
      summary:
        "Price dips below an obvious floor to trigger panic sells and crowded stop orders, then snaps back higher.",
      whatHappened:
        "A Liquidity Sweep played out: price plunged under early support to flush crowded stops and shake out Paper Hands at the bottom, then rotated cleanly higher.",
      brief:
        "A sharp stop-run breaks range lows early, followed by disciplined accumulation into an upside reclaim.",
      objective:
        "Avoid panic selling the bottom sweep, honor hard stops if early, and pair entries with a 2:1 reward-to-risk target.",
    };
  }
  if (concept === "Volatility Squeeze") {
    return {
      summary:
        "Price coils into a tight range like a loaded spring, then erupts with violent whipsaws before the true break.",
      whatHappened:
        "A Volatility Squeeze played out: price coiled tightly, whipped both ways to wreck oversized bets, then broke decisively lower.",
      brief:
        "Compressed coiling erupts into two-way whipsaw spikes before breaking decisively. Oversized accounts get shredded.",
      objective:
        "Stay patient in the coil, cap size at 10%–25%, and use disciplined SHORT or protective stops when breakdown confirms.",
    };
  }
  return {
    summary:
      "Price spikes above resistance to lure buyers in, then drops back to trap chasers before the real trend starts.",
    whatHappened:
      "A Breakout Trap played out: an opening green spike lured FOMO buyers above resistance, snapped back to liquidate unprotected chasers, then stabilized into a clean trend.",
    brief:
      "Opening spike lures impulsive chasers above resistance, then snaps back to flush weak stops before establishing a clean trend.",
    objective:
      "Wait through the opening trap with HOLD, arm a clear stop loss, and scale into the post-flush reclaim with controlled size.",
  };
}

export function resolveGeneratedArenaScenario(
  scenarioId: string
): GeneratedArenaScenario | null {
  const cached = scenarioCache.get(scenarioId);
  if (cached) return cached;

  const meta = getArenaLevelMetadata(scenarioId);
  if (!meta) return null;

  const tierIdx = ARENA_TIERS.findIndex((t) => t.id === meta.tierId);
  const safeTierIdx = tierIdx >= 0 ? tierIdx : 0;
  const tier = ARENA_TIERS[safeTierIdx];
  const progressWithinTier =
    meta.levelNumber !== null
      ? (meta.levelNumber - tier.startLevel) / 99
      : meta.mode === "placement"
      ? 0.5
      : 0.45;

  const rng = createMulberry32(meta.seed ^ 0x5f3759df);
  const basePrice = round2(95 + rng() * 290);
  const copy = getConceptCopy(meta.conceptName);
  const bars = buildGeneratedBars(
    basePrice,
    meta.seed,
    meta.conceptName,
    safeTierIdx,
    progressWithinTier
  );

  const instrumentLabel =
    meta.mode === "placement"
      ? "Synthetic Placement Benchmark · 1-Round Skill Trial"
      : meta.mode === "daily"
      ? `Synthetic Daily Challenge (${meta.dailyDateUtc} UTC)`
      : `Synthetic ${tier.label} Tier · Level ${meta.levelNumber} of ${ARENA_TOTAL_LEVELS}`;

  const disciplineObjective =
    meta.objectiveMode === "patient-wait"
      ? `PATIENT-WAIT OBJECTIVE: Stay flat (avoid chasing this trap) with ≥${ARENA_MIN_HOLDS_PATIENT_WAIT} HOLD presses through at least ${ARENA_MIN_PATIENT_WAIT_SECONDS}s.`
      : `${copy.objective} (Requires ≥1 sized BUY/SELL with Stop Loss and ≥${ARENA_MIN_DECISION_SECONDS}s elapsed.)`;

  const scenario: GeneratedArenaScenario = {
    id: meta.scenarioId,
    name: meta.title,
    symbol: meta.symbol,
    instrumentLabel,
    difficulty: tier.difficultyLabel,
    durationSeconds: 90,
    startingCapital: 100_000,
    basePrice,
    seed: meta.seed,
    conceptName: meta.conceptName,
    conceptPlainSummary: copy.summary,
    conceptWhatHappened: copy.whatHappened,
    brief: meta.plainInstructions,
    disciplineObjective,
    bars,
  };

  if (scenarioCache.size >= SCENARIO_CACHE_LIMIT) {
    const oldestKey = scenarioCache.keys().next().value;
    if (oldestKey) scenarioCache.delete(oldestKey);
  }
  scenarioCache.set(scenarioId, scenario);
  return scenario;
}

export function evaluateArenaRunStars(params: {
  scenarioId: string;
  sbIqScore: number;
  recklessProfitWarning: boolean;
  totalEntries?: number;
  holdCount?: number;
  completedAtTick?: number;
}): ArenaStarEvaluation {
  const parsed = parseArenaScenarioId(params.scenarioId);
  const objSpec = getScenarioObjectiveSpec(params.scenarioId);
  const totalEntries = params.totalEntries ?? 0;
  const holdCount = params.holdCount ?? 0;
  const completedAtTick = params.completedAtTick ?? 0;

  const isTooEarly = completedAtTick < objSpec.minMissionSeconds;
  const isMissingRequiredEntries =
    objSpec.objectiveMode === "execute-setup" && totalEntries < objSpec.minEntries;
  const isPatientWaitIncomplete =
    objSpec.objectiveMode === "patient-wait" &&
    (holdCount < objSpec.minHolds || totalEntries > 0);
  const disciplineCapped =
    params.recklessProfitWarning || params.sbIqScore <= 62;

  const formatThresholdText = (p1: number, p2: number, p3: number) =>
    objSpec.objectiveMode === "patient-wait"
      ? `1★ ≥ ${p1} · 2★ ≥ ${p2} · 3★ ≥ ${p3} SB IQ · Patient-Wait: stay flat ≥${objSpec.minMissionSeconds}s & ≥${objSpec.minHolds} HOLDs`
      : `1★ ≥ ${p1} · 2★ ≥ ${p2} · 3★ ≥ ${p3} SB IQ · Requires ≥${objSpec.minEntries} BUY/SELL with Stop Loss & ≥${objSpec.minMissionSeconds}s`;

  const mode = parsed?.mode ?? "classic";

  if (mode === "classic") {
    const passSbIq = 64;
    const twoStarSbIq = 76;
    const threeStarSbIq = 88;
    const starThresholdsText = formatThresholdText(passSbIq, twoStarSbIq, threeStarSbIq);

    if (isTooEarly) {
      return {
        mode: "classic",
        objectiveMode: objSpec.objectiveMode,
        passed: false,
        stars: 0,
        failedGate: "ENDED_TOO_EARLY",
        passSbIq,
        twoStarSbIq,
        threeStarSbIq,
        minMissionSeconds: objSpec.minMissionSeconds,
        minEntries: objSpec.minEntries,
        starThresholdsText,
        unlockedNextLevel: null,
        placedTier: null,
        placementUnlockedLevel: null,
        summary: `Classic practice ended too early (${completedAtTick}s / ${objSpec.minMissionSeconds}s minimum) — stay past ${objSpec.minMissionSeconds}s and execute ≥1 protected entry.`,
      };
    }
    if (isMissingRequiredEntries) {
      return {
        mode: "classic",
        objectiveMode: objSpec.objectiveMode,
        passed: false,
        stars: 0,
        failedGate: "NO_ENTRIES",
        passSbIq,
        twoStarSbIq,
        threeStarSbIq,
        minMissionSeconds: objSpec.minMissionSeconds,
        minEntries: objSpec.minEntries,
        starThresholdsText,
        unlockedNextLevel: null,
        placedTier: null,
        placementUnlockedLevel: null,
        summary:
          "HOLD-only (0 entries) cannot clear a classic practice mission — wait out the trap, then execute ≥1 sized BUY or SELL with a Stop Loss.",
      };
    }

    const stars: 0 | 1 | 2 | 3 = disciplineCapped
      ? 0
      : params.sbIqScore >= threeStarSbIq
      ? 3
      : params.sbIqScore >= twoStarSbIq
      ? 2
      : params.sbIqScore >= passSbIq
      ? 1
      : 0;
    const passed = stars > 0;
    return {
      mode: "classic",
      objectiveMode: objSpec.objectiveMode,
      passed,
      stars,
      failedGate: passed
        ? "NONE"
        : disciplineCapped
        ? "DISCIPLINE_CAP"
        : "SCORE_BELOW_PASS",
      passSbIq,
      twoStarSbIq,
      threeStarSbIq,
      minMissionSeconds: objSpec.minMissionSeconds,
      minEntries: objSpec.minEntries,
      starThresholdsText,
      unlockedNextLevel: null,
      placedTier: null,
      placementUnlockedLevel: null,
      summary: passed
        ? `Classic practice cleared with ${stars}★ (${params.sbIqScore} SB IQ).`
        : disciplineCapped
        ? "Classic practice capped — arm a Stop Loss and keep size under 75% to clear."
        : `Classic practice needs ${passSbIq}+ SB IQ with ≥1 protected entry to pass.`,
    };
  }

  if (mode === "placement") {
    const passSbIq = PLACEMENT_SKIP_THRESHOLDS.easySbIq;
    const twoStarSbIq = PLACEMENT_SKIP_THRESHOLDS.intermediateSbIq;
    const threeStarSbIq = PLACEMENT_SKIP_THRESHOLDS.hardSbIq;
    const starThresholdsText = `Easy (Lv 101): 1★ ≥ ${passSbIq} · Int (Lv 201): 2★ ≥ ${twoStarSbIq} · Hard (Lv 301): 3★ ≥ ${threeStarSbIq} · Requires ≥1 BUY/SELL & ≥${objSpec.minMissionSeconds}s`;

    if (isTooEarly) {
      return {
        mode: "placement",
        objectiveMode: objSpec.objectiveMode,
        passed: false,
        stars: 0,
        failedGate: "ENDED_TOO_EARLY",
        passSbIq,
        twoStarSbIq,
        threeStarSbIq,
        minMissionSeconds: objSpec.minMissionSeconds,
        minEntries: objSpec.minEntries,
        starThresholdsText,
        unlockedNextLevel: null,
        placedTier: null,
        placementUnlockedLevel: null,
        summary: `Placement Trial not qualified — ended too early at ${completedAtTick}s (minimum ${objSpec.minMissionSeconds}s required). No tier skip granted.`,
      };
    }

    if (isMissingRequiredEntries) {
      return {
        mode: "placement",
        objectiveMode: objSpec.objectiveMode,
        passed: false,
        stars: 0,
        failedGate: "NO_ENTRIES",
        passSbIq,
        twoStarSbIq,
        threeStarSbIq,
        minMissionSeconds: objSpec.minMissionSeconds,
        minEntries: objSpec.minEntries,
        starThresholdsText,
        unlockedNextLevel: null,
        placedTier: null,
        placementUnlockedLevel: null,
        summary:
          "Placement Trial not qualified — HOLD-only (0 entries) cannot skip tiers. Execute ≥1 sized BUY or SELL with a Stop Loss and stay past 30s.",
      };
    }

    if (disciplineCapped || params.sbIqScore < passSbIq) {
      return {
        mode: "placement",
        objectiveMode: objSpec.objectiveMode,
        passed: false,
        stars: 0,
        failedGate: disciplineCapped ? "DISCIPLINE_CAP" : "SCORE_BELOW_PASS",
        passSbIq,
        twoStarSbIq,
        threeStarSbIq,
        minMissionSeconds: objSpec.minMissionSeconds,
        minEntries: objSpec.minEntries,
        starThresholdsText,
        unlockedNextLevel: null,
        placedTier: null,
        placementUnlockedLevel: null,
        summary: disciplineCapped
          ? "Placement Trial not qualified — Discipline Cap active (missing stop or 75%+ sizing). No tier skip granted."
          : `Placement Trial not qualified (${params.sbIqScore}/${passSbIq} SB IQ needed for Easy tier skip). Stay in Beginner (Lv 1) or retake.`,
      };
    }

    if (params.sbIqScore >= threeStarSbIq) {
      return {
        mode: "placement",
        objectiveMode: objSpec.objectiveMode,
        passed: true,
        stars: 3,
        failedGate: "NONE",
        passSbIq,
        twoStarSbIq,
        threeStarSbIq,
        minMissionSeconds: objSpec.minMissionSeconds,
        minEntries: objSpec.minEntries,
        starThresholdsText,
        unlockedNextLevel: PLACEMENT_SKIP_THRESHOLDS.hardUnlockLevel,
        placedTier: "hard",
        placementUnlockedLevel: PLACEMENT_SKIP_THRESHOLDS.hardUnlockLevel,
        summary:
          "Placement Trial Complete (3★) — Skipped straight to Hard Tier (Levels 1–301 unlocked).",
      };
    }

    if (params.sbIqScore >= twoStarSbIq) {
      return {
        mode: "placement",
        objectiveMode: objSpec.objectiveMode,
        passed: true,
        stars: 2,
        failedGate: "NONE",
        passSbIq,
        twoStarSbIq,
        threeStarSbIq,
        minMissionSeconds: objSpec.minMissionSeconds,
        minEntries: objSpec.minEntries,
        starThresholdsText,
        unlockedNextLevel: PLACEMENT_SKIP_THRESHOLDS.intermediateUnlockLevel,
        placedTier: "intermediate",
        placementUnlockedLevel: PLACEMENT_SKIP_THRESHOLDS.intermediateUnlockLevel,
        summary:
          "Placement Trial Complete (2★) — Skipped to Intermediate Tier (Levels 1–201 unlocked).",
      };
    }

    return {
      mode: "placement",
      objectiveMode: objSpec.objectiveMode,
      passed: true,
      stars: 1,
      failedGate: "NONE",
      passSbIq,
      twoStarSbIq,
      threeStarSbIq,
      minMissionSeconds: objSpec.minMissionSeconds,
      minEntries: objSpec.minEntries,
      starThresholdsText,
      unlockedNextLevel: PLACEMENT_SKIP_THRESHOLDS.easyUnlockLevel,
      placedTier: "easy",
      placementUnlockedLevel: PLACEMENT_SKIP_THRESHOLDS.easyUnlockLevel,
      summary:
        "Placement Trial Complete (1★) — Skipped to Easy Tier (Levels 1–101 unlocked).",
    };
  }

  if (mode === "daily") {
    const { passSbIq, twoStarSbIq, threeStarSbIq } = DAILY_CHALLENGE_STAR_THRESHOLDS;
    const dateLabel = parsed?.dailyDateUtc ?? getTodayUtcDateString();
    const starThresholdsText = formatThresholdText(passSbIq, twoStarSbIq, threeStarSbIq);

    if (isTooEarly) {
      return {
        mode: "daily",
        objectiveMode: objSpec.objectiveMode,
        passed: false,
        stars: 0,
        failedGate: "ENDED_TOO_EARLY",
        passSbIq,
        twoStarSbIq,
        threeStarSbIq,
        minMissionSeconds: objSpec.minMissionSeconds,
        minEntries: objSpec.minEntries,
        starThresholdsText,
        unlockedNextLevel: null,
        placedTier: null,
        placementUnlockedLevel: null,
        summary: `Daily Challenge (${dateLabel} UTC) not cleared — ended too early at ${completedAtTick}s (minimum ${objSpec.minMissionSeconds}s required).`,
      };
    }

    if (isMissingRequiredEntries) {
      return {
        mode: "daily",
        objectiveMode: objSpec.objectiveMode,
        passed: false,
        stars: 0,
        failedGate: "NO_ENTRIES",
        passSbIq,
        twoStarSbIq,
        threeStarSbIq,
        minMissionSeconds: objSpec.minMissionSeconds,
        minEntries: objSpec.minEntries,
        starThresholdsText,
        unlockedNextLevel: null,
        placedTier: null,
        placementUnlockedLevel: null,
        summary: `Daily Challenge (${dateLabel} UTC) not cleared — HOLD-only (0 entries) cannot clear today's challenge. Execute ≥1 sized BUY/SELL with Stop Loss.`,
      };
    }

    const stars: 0 | 1 | 2 | 3 = disciplineCapped
      ? 0
      : params.sbIqScore >= threeStarSbIq
      ? 3
      : params.sbIqScore >= twoStarSbIq
      ? 2
      : params.sbIqScore >= passSbIq
      ? 1
      : 0;
    const passed = stars > 0;
    return {
      mode: "daily",
      objectiveMode: objSpec.objectiveMode,
      passed,
      stars,
      failedGate: passed
        ? "NONE"
        : disciplineCapped
        ? "DISCIPLINE_CAP"
        : "SCORE_BELOW_PASS",
      passSbIq,
      twoStarSbIq,
      threeStarSbIq,
      minMissionSeconds: objSpec.minMissionSeconds,
      minEntries: objSpec.minEntries,
      starThresholdsText,
      unlockedNextLevel: null,
      placedTier: null,
      placementUnlockedLevel: null,
      summary: passed
        ? `Daily Challenge (${dateLabel} UTC) cleared with ${stars}★ (${params.sbIqScore} SB IQ)!`
        : disciplineCapped
        ? `Daily Challenge (${dateLabel} UTC) not cleared — Discipline Cap active (arm Stop Loss & keep size < 75%).`
        : `Daily Challenge (${dateLabel} UTC) not cleared — needs ${passSbIq}+ SB IQ with ≥1 protected entry.`,
    };
  }

  // Campaign Level 1..400
  const levelNumber = parsed?.levelNumber ?? 1;
  const tier = getTierForLevel(levelNumber);
  const starThresholdsText = formatThresholdText(
    tier.passSbIq,
    tier.twoStarSbIq,
    tier.threeStarSbIq
  );

  if (isTooEarly) {
    return {
      mode: "level",
      objectiveMode: objSpec.objectiveMode,
      passed: false,
      stars: 0,
      failedGate: "ENDED_TOO_EARLY",
      passSbIq: tier.passSbIq,
      twoStarSbIq: tier.twoStarSbIq,
      threeStarSbIq: tier.threeStarSbIq,
      minMissionSeconds: objSpec.minMissionSeconds,
      minEntries: objSpec.minEntries,
      starThresholdsText,
      unlockedNextLevel: null,
      placedTier: null,
      placementUnlockedLevel: null,
      summary: `Level ${levelNumber} not cleared — ended too early at ${completedAtTick}s (stay past ${objSpec.minMissionSeconds}s to qualify).`,
    };
  }

  if (isMissingRequiredEntries) {
    return {
      mode: "level",
      objectiveMode: objSpec.objectiveMode,
      passed: false,
      stars: 0,
      failedGate: "NO_ENTRIES",
      passSbIq: tier.passSbIq,
      twoStarSbIq: tier.twoStarSbIq,
      threeStarSbIq: tier.threeStarSbIq,
      minMissionSeconds: objSpec.minMissionSeconds,
      minEntries: objSpec.minEntries,
      starThresholdsText,
      unlockedNextLevel: null,
      placedTier: null,
      placementUnlockedLevel: null,
      summary: `Level ${levelNumber} not cleared — HOLD-only (0 entries) cannot unlock Level ${Math.min(
        ARENA_TOTAL_LEVELS,
        levelNumber + 1
      )}. Wait out the trap, then take ≥1 sized BUY or SELL with a Stop Loss.`,
    };
  }

  if (isPatientWaitIncomplete) {
    return {
      mode: "level",
      objectiveMode: objSpec.objectiveMode,
      passed: false,
      stars: 0,
      failedGate: "PATIENT_WAIT_INCOMPLETE",
      passSbIq: tier.passSbIq,
      twoStarSbIq: tier.twoStarSbIq,
      threeStarSbIq: tier.threeStarSbIq,
      minMissionSeconds: objSpec.minMissionSeconds,
      minEntries: objSpec.minEntries,
      starThresholdsText,
      unlockedNextLevel: null,
      placedTier: null,
      placementUnlockedLevel: null,
      summary:
        totalEntries > 0
          ? `Level ${levelNumber} (Patient-Wait Trap) not cleared — you chased with ${totalEntries} entry(s). Stay flat with ≥${objSpec.minHolds} HOLDs through ${objSpec.minMissionSeconds}s.`
          : `Level ${levelNumber} (Patient-Wait Trap) not cleared — press HOLD at least ${objSpec.minHolds} times while staying flat past ${objSpec.minMissionSeconds}s.`,
    };
  }

  const stars: 0 | 1 | 2 | 3 = disciplineCapped
    ? 0
    : params.sbIqScore >= tier.threeStarSbIq
    ? 3
    : params.sbIqScore >= tier.twoStarSbIq
    ? 2
    : params.sbIqScore >= tier.passSbIq
    ? 1
    : 0;
  const passed = stars > 0;
  const unlockedNextLevel =
    passed && levelNumber < ARENA_TOTAL_LEVELS ? levelNumber + 1 : null;

  return {
    mode: "level",
    objectiveMode: objSpec.objectiveMode,
    passed,
    stars,
    failedGate: passed
      ? "NONE"
      : disciplineCapped
      ? "DISCIPLINE_CAP"
      : "SCORE_BELOW_PASS",
    passSbIq: tier.passSbIq,
    twoStarSbIq: tier.twoStarSbIq,
    threeStarSbIq: tier.threeStarSbIq,
    minMissionSeconds: objSpec.minMissionSeconds,
    minEntries: objSpec.minEntries,
    starThresholdsText,
    unlockedNextLevel,
    placedTier: null,
    placementUnlockedLevel: null,
    summary: passed
      ? unlockedNextLevel
        ? `Level ${levelNumber} cleared with ${stars}★! Level ${unlockedNextLevel} unlocked.`
        : `Level ${levelNumber} mastered with ${stars}★ — all 400 levels conquered!`
      : disciplineCapped
      ? `Level ${levelNumber} not cleared — Discipline Cap active (missing stop or ≥75% sizing).`
      : `Level ${levelNumber} not cleared — needs ${tier.passSbIq}+ SB IQ to unlock Level ${Math.min(
          ARENA_TOTAL_LEVELS,
          levelNumber + 1
        )}.`,
  };
}

export function createDefaultArenaLevelProgress(
  nowIso: string = new Date().toISOString()
): ArenaLevelProgressState {
  return {
    highestUnlockedLevel: 1,
    completedLevels: {},
    placement: {
      completed: false,
      placedTier: null,
      unlockedLevel: 1,
      sbIqScore: null,
    },
    dailyCompletions: {},
    updatedAt: nowIso,
  };
}

export function sanitizeArenaLevelProgress(
  raw: unknown
): ArenaLevelProgressState {
  const fallback = createDefaultArenaLevelProgress();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fallback;
  const obj = raw as Record<string, unknown>;

  const highestUnlockedLevel =
    typeof obj.highestUnlockedLevel === "number" &&
    Number.isInteger(obj.highestUnlockedLevel)
      ? Math.min(ARENA_TOTAL_LEVELS, Math.max(1, obj.highestUnlockedLevel))
      : 1;

  const completedLevels: Record<string, ArenaLevelCompletionRecord> = {};
  if (
    obj.completedLevels &&
    typeof obj.completedLevels === "object" &&
    !Array.isArray(obj.completedLevels)
  ) {
    for (const [key, val] of Object.entries(
      obj.completedLevels as Record<string, unknown>
    )) {
      const lvlNum = Number(key);
      if (
        !Number.isInteger(lvlNum) ||
        lvlNum < 1 ||
        lvlNum > ARENA_TOTAL_LEVELS ||
        !val ||
        typeof val !== "object"
      ) {
        continue;
      }
      const rec = val as Record<string, unknown>;
      const stars = rec.stars;
      const bestSbIq = rec.bestSbIq;
      if (
        (stars === 1 || stars === 2 || stars === 3) &&
        typeof bestSbIq === "number" &&
        Number.isFinite(bestSbIq)
      ) {
        completedLevels[String(lvlNum)] = {
          stars,
          bestSbIq: Math.min(100, Math.max(0, Math.round(bestSbIq))),
          bestGrade:
            rec.bestGrade === "S" ||
            rec.bestGrade === "A" ||
            rec.bestGrade === "B" ||
            rec.bestGrade === "C" ||
            rec.bestGrade === "D"
              ? rec.bestGrade
              : "B",
          receiptId: typeof rec.receiptId === "string" ? rec.receiptId : undefined,
          verified: Boolean(rec.verified),
          updatedAt:
            typeof rec.updatedAt === "string"
              ? rec.updatedAt
              : fallback.updatedAt,
        };
      }
    }
  }

  const rawPlacement =
    obj.placement && typeof obj.placement === "object" && !Array.isArray(obj.placement)
      ? (obj.placement as Record<string, unknown>)
      : null;

  const placement: ArenaPlacementState = {
    completed: Boolean(rawPlacement?.completed),
    placedTier:
      rawPlacement?.placedTier === "beginner" ||
      rawPlacement?.placedTier === "easy" ||
      rawPlacement?.placedTier === "intermediate" ||
      rawPlacement?.placedTier === "hard"
        ? rawPlacement.placedTier
        : null,
    unlockedLevel:
      typeof rawPlacement?.unlockedLevel === "number" &&
      Number.isInteger(rawPlacement.unlockedLevel)
        ? Math.min(ARENA_TOTAL_LEVELS, Math.max(1, rawPlacement.unlockedLevel))
        : 1,
    sbIqScore:
      typeof rawPlacement?.sbIqScore === "number" &&
      Number.isFinite(rawPlacement.sbIqScore)
        ? Math.min(100, Math.max(0, Math.round(rawPlacement.sbIqScore)))
        : null,
    receiptId:
      typeof rawPlacement?.receiptId === "string"
        ? rawPlacement.receiptId
        : undefined,
    verified: Boolean(rawPlacement?.verified),
    completedAt:
      typeof rawPlacement?.completedAt === "string"
        ? rawPlacement.completedAt
        : undefined,
  };

  const dailyCompletions: Record<string, ArenaDailyCompletionRecord> = {};
  if (
    obj.dailyCompletions &&
    typeof obj.dailyCompletions === "object" &&
    !Array.isArray(obj.dailyCompletions)
  ) {
    const entries = Object.entries(
      obj.dailyCompletions as Record<string, unknown>
    )
      .filter(([dateUtc]) => isValidDailyDateUtc(dateUtc))
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 60);

    for (const [dateUtc, val] of entries) {
      if (!val || typeof val !== "object") continue;
      const rec = val as Record<string, unknown>;
      if (
        (rec.stars === 1 || rec.stars === 2 || rec.stars === 3) &&
        typeof rec.sbIqScore === "number" &&
        Number.isFinite(rec.sbIqScore)
      ) {
        dailyCompletions[dateUtc] = {
          dateUtc,
          stars: rec.stars,
          sbIqScore: Math.min(100, Math.max(0, Math.round(rec.sbIqScore))),
          grade:
            rec.grade === "S" ||
            rec.grade === "A" ||
            rec.grade === "B" ||
            rec.grade === "C" ||
            rec.grade === "D"
              ? rec.grade
              : "B",
          receiptId: typeof rec.receiptId === "string" ? rec.receiptId : undefined,
          verified: Boolean(rec.verified),
          completedAt:
            typeof rec.completedAt === "string"
              ? rec.completedAt
              : fallback.updatedAt,
        };
      }
    }
  }

  return {
    highestUnlockedLevel: Math.max(highestUnlockedLevel, placement.unlockedLevel),
    completedLevels,
    placement,
    dailyCompletions,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : fallback.updatedAt,
  };
}

export function applyRunResultToLevelProgress(
  current: ArenaLevelProgressState,
  params: {
    scenarioId: string;
    sbIqScore: number;
    grade: "S" | "A" | "B" | "C" | "D";
    recklessProfitWarning: boolean;
    totalEntries?: number;
    holdCount?: number;
    completedAtTick?: number;
    receiptId?: string;
    verified?: boolean;
    nowIso?: string;
  }
): {
  progress: ArenaLevelProgressState;
  evaluation: ArenaStarEvaluation;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const parsed = parseArenaScenarioId(params.scenarioId);
  const evaluation = evaluateArenaRunStars({
    scenarioId: params.scenarioId,
    sbIqScore: params.sbIqScore,
    recklessProfitWarning: params.recklessProfitWarning,
    totalEntries: params.totalEntries,
    holdCount: params.holdCount,
    completedAtTick: params.completedAtTick,
  });

  if (!parsed || parsed.mode === "classic") {
    return { progress: current, evaluation };
  }

  const next: ArenaLevelProgressState = {
    highestUnlockedLevel: current.highestUnlockedLevel,
    completedLevels: { ...current.completedLevels },
    placement: { ...current.placement },
    dailyCompletions: { ...current.dailyCompletions },
    updatedAt: nowIso,
  };

  if (parsed.mode === "placement") {
    // Disqualified runs (HOLD-only 0 entries, ended too early, or reckless cap) NEVER skip tiers
    if (!evaluation.passed || !evaluation.placedTier || !evaluation.placementUnlockedLevel) {
      return { progress: current, evaluation };
    }
    const newUnlocked = evaluation.placementUnlockedLevel;
    const prevSbIq = next.placement.sbIqScore ?? -1;
    const shouldUpgradePlacement =
      !next.placement.completed ||
      newUnlocked > next.placement.unlockedLevel ||
      params.sbIqScore > prevSbIq;

    if (shouldUpgradePlacement) {
      next.placement = {
        completed: true,
        placedTier: evaluation.placedTier,
        unlockedLevel: Math.max(next.placement.unlockedLevel, newUnlocked),
        sbIqScore: Math.max(prevSbIq, params.sbIqScore),
        receiptId: params.receiptId ?? next.placement.receiptId,
        verified: Boolean(params.verified || next.placement.verified),
        completedAt: nowIso,
      };
    }
    next.highestUnlockedLevel = Math.min(
      ARENA_TOTAL_LEVELS,
      Math.max(next.highestUnlockedLevel, newUnlocked)
    );
    return { progress: next, evaluation };
  }

  if (parsed.mode === "daily" && parsed.dailyDateUtc) {
    if (evaluation.passed && evaluation.stars > 0) {
      const existing = next.dailyCompletions[parsed.dailyDateUtc];
      if (
        !existing ||
        evaluation.stars > existing.stars ||
        params.sbIqScore > existing.sbIqScore ||
        (params.verified && !existing.verified)
      ) {
        next.dailyCompletions[parsed.dailyDateUtc] = {
          dateUtc: parsed.dailyDateUtc,
          stars: evaluation.stars as 1 | 2 | 3,
          sbIqScore: Math.max(existing?.sbIqScore ?? 0, params.sbIqScore),
          grade:
            existing && existing.sbIqScore > params.sbIqScore
              ? existing.grade
              : params.grade,
          receiptId: params.receiptId ?? existing?.receiptId,
          verified: Boolean(params.verified || existing?.verified),
          completedAt: nowIso,
        };
      }
      // Keep most recent 60 daily entries
      const keys = Object.keys(next.dailyCompletions).sort((a, b) =>
        b.localeCompare(a)
      );
      if (keys.length > 60) {
        for (const oldKey of keys.slice(60)) {
          delete next.dailyCompletions[oldKey];
        }
      }
    }
    return { progress: next, evaluation };
  }

  if (parsed.mode === "level" && parsed.levelNumber !== null) {
    const lvlKey = String(parsed.levelNumber);
    if (evaluation.passed && evaluation.stars > 0) {
      const existing = next.completedLevels[lvlKey];
      const nextStars = Math.max(
        existing?.stars ?? 0,
        evaluation.stars
      ) as 1 | 2 | 3;
      const betterScore = !existing || params.sbIqScore >= existing.bestSbIq;
      next.completedLevels[lvlKey] = {
        stars: nextStars,
        bestSbIq: Math.max(existing?.bestSbIq ?? 0, params.sbIqScore),
        bestGrade: betterScore ? params.grade : existing.bestGrade,
        receiptId: params.receiptId ?? existing?.receiptId,
        verified: Boolean(params.verified || existing?.verified),
        updatedAt: nowIso,
      };

      if (evaluation.unlockedNextLevel) {
        next.highestUnlockedLevel = Math.min(
          ARENA_TOTAL_LEVELS,
          Math.max(next.highestUnlockedLevel, evaluation.unlockedNextLevel)
        );
      }
    }
    return { progress: next, evaluation };
  }

  return { progress: next, evaluation };
}

export function mergeArenaLevelProgress(
  primary: ArenaLevelProgressState,
  secondary: ArenaLevelProgressState
): ArenaLevelProgressState {
  const mergedLevels: Record<string, ArenaLevelCompletionRecord> = {
    ...primary.completedLevels,
  };
  for (const [k, rec] of Object.entries(secondary.completedLevels)) {
    const ex = mergedLevels[k];
    if (!ex) {
      mergedLevels[k] = rec;
    } else {
      const useSec = rec.bestSbIq > ex.bestSbIq;
      mergedLevels[k] = {
        stars: Math.max(ex.stars, rec.stars) as 1 | 2 | 3,
        bestSbIq: Math.max(ex.bestSbIq, rec.bestSbIq),
        bestGrade: useSec ? rec.bestGrade : ex.bestGrade,
        receiptId: ex.verified ? ex.receiptId : rec.receiptId ?? ex.receiptId,
        verified: Boolean(ex.verified || rec.verified),
        updatedAt:
          ex.updatedAt >= rec.updatedAt ? ex.updatedAt : rec.updatedAt,
      };
    }
  }

  const mergedDaily: Record<string, ArenaDailyCompletionRecord> = {
    ...primary.dailyCompletions,
  };
  for (const [dateUtc, rec] of Object.entries(secondary.dailyCompletions)) {
    const ex = mergedDaily[dateUtc];
    if (!ex) {
      mergedDaily[dateUtc] = rec;
    } else {
      const useSec = rec.sbIqScore > ex.sbIqScore;
      mergedDaily[dateUtc] = {
        dateUtc,
        stars: Math.max(ex.stars, rec.stars) as 1 | 2 | 3,
        sbIqScore: Math.max(ex.sbIqScore, rec.sbIqScore),
        grade: useSec ? rec.grade : ex.grade,
        receiptId: ex.verified ? ex.receiptId : rec.receiptId ?? ex.receiptId,
        verified: Boolean(ex.verified || rec.verified),
        completedAt:
          ex.completedAt >= rec.completedAt ? ex.completedAt : rec.completedAt,
      };
    }
  }

  const pA = primary.placement;
  const pB = secondary.placement;
  const bestPlacement: ArenaPlacementState =
    pB.unlockedLevel > pA.unlockedLevel ||
    (pB.completed && !pA.completed) ||
    (pB.sbIqScore ?? -1) > (pA.sbIqScore ?? -1)
      ? {
          completed: Boolean(pA.completed || pB.completed),
          placedTier:
            pB.unlockedLevel >= pA.unlockedLevel ? pB.placedTier : pA.placedTier,
          unlockedLevel: Math.max(pA.unlockedLevel, pB.unlockedLevel),
          sbIqScore: Math.max(pA.sbIqScore ?? 0, pB.sbIqScore ?? 0) || null,
          receiptId: pA.verified ? pA.receiptId : pB.receiptId ?? pA.receiptId,
          verified: Boolean(pA.verified || pB.verified),
          completedAt: pB.completedAt ?? pA.completedAt,
        }
      : {
          ...pA,
          unlockedLevel: Math.max(pA.unlockedLevel, pB.unlockedLevel),
          verified: Boolean(pA.verified || pB.verified),
        };

  return {
    highestUnlockedLevel: Math.min(
      ARENA_TOTAL_LEVELS,
      Math.max(
        primary.highestUnlockedLevel,
        secondary.highestUnlockedLevel,
        bestPlacement.unlockedLevel
      )
    ),
    completedLevels: mergedLevels,
    placement: bestPlacement,
    dailyCompletions: mergedDaily,
    updatedAt:
      primary.updatedAt >= secondary.updatedAt
        ? primary.updatedAt
        : secondary.updatedAt,
  };
}

export function computeArenaProgressStats(progress: ArenaLevelProgressState): {
  totalStars: number;
  maxStars: number;
  completedCount: number;
  highestUnlockedLevel: number;
  dailyCompletedCount: number;
  tierStars: Record<ArenaTierId, { earned: number; max: number; cleared: number }>;
} {
  let totalStars = 0;
  let completedCount = 0;
  const tierStars: Record<
    ArenaTierId,
    { earned: number; max: number; cleared: number }
  > = {
    beginner: { earned: 0, max: 300, cleared: 0 },
    easy: { earned: 0, max: 300, cleared: 0 },
    intermediate: { earned: 0, max: 300, cleared: 0 },
    hard: { earned: 0, max: 300, cleared: 0 },
  };

  for (const [k, rec] of Object.entries(progress.completedLevels)) {
    const lvl = Number(k);
    if (!Number.isInteger(lvl) || lvl < 1 || lvl > ARENA_TOTAL_LEVELS) continue;
    totalStars += rec.stars;
    completedCount += 1;
    const tier = getTierForLevel(lvl);
    tierStars[tier.id].earned += rec.stars;
    tierStars[tier.id].cleared += 1;
  }

  return {
    totalStars,
    maxStars: ARENA_TOTAL_LEVELS * 3,
    completedCount,
    highestUnlockedLevel: progress.highestUnlockedLevel,
    dailyCompletedCount: Object.keys(progress.dailyCompletions).length,
    tierStars,
  };
}

export function loadGuestArenaLevelProgress(): ArenaLevelProgressState {
  if (typeof window === "undefined") {
    return createDefaultArenaLevelProgress();
  }
  try {
    const raw = window.localStorage.getItem(ARENA_LEVEL_PROGRESS_STORAGE_KEY);
    if (!raw) return createDefaultArenaLevelProgress();
    return sanitizeArenaLevelProgress(JSON.parse(raw));
  } catch {
    return createDefaultArenaLevelProgress();
  }
}

export function saveGuestArenaLevelProgress(
  progress: ArenaLevelProgressState
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      ARENA_LEVEL_PROGRESS_STORAGE_KEY,
      JSON.stringify(progress)
    );
  } catch {
    // Ignore storage quota / private mode errors gracefully
  }
}
