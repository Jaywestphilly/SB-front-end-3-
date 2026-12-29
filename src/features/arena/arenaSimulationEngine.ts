/**
 * Stock Bloc: The Arena — Phase 1 Deterministic Simulation Engine
 *
 * 100% deterministic, client-side synthetic market simulation.
 * Never uses live market feeds, never executes real trades, never touches wallets or accounts.
 * Every price bar, order book level, tape print, agent station readout, and trust receipt
 * is deterministically derived from scenario seeds and tick indices.
 */

import {
  getScenarioObjectiveSpec,
  resolveGeneratedArenaScenario,
} from "./arenaLevels.js";

export type ClassicArenaScenarioId =
  | "breakout-trap"
  | "liquidity-sweep"
  | "volatility-squeeze";

export type ArenaScenarioId =
  | ClassicArenaScenarioId
  | `level-${number}`
  | "placement-trial"
  | `daily-${string}`;

export type PositionSide = "FLAT" | "LONG" | "SHORT";

export type MissionActionType =
  | "MISSION_START"
  | "BUY"
  | "SELL"
  | "HOLD"
  | "STOP_LOSS_TRIGGERED"
  | "TAKE_PROFIT_TRIGGERED"
  | "CLOSE_POSITION"
  | "MISSION_END";

export interface SimulatedBar {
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

export interface ArenaScenario {
  id: ArenaScenarioId;
  name: string;
  symbol: string;
  instrumentLabel: string;
  difficulty: "Standard" | "Elevated" | "High Volatility";
  durationSeconds: number;
  startingCapital: number;
  basePrice: number;
  seed: number;
  conceptName: "Breakout Trap" | "Liquidity Sweep" | "Volatility Squeeze";
  conceptPlainSummary: string;
  conceptWhatHappened: string;
  brief: string;
  disciplineObjective: string;
  bars: SimulatedBar[];
}

export interface ConceptSimEvent {
  id: string;
  tick: number;
  timeLabel: string;
  conceptName: ArenaScenario["conceptName"];
  phaseLabel: string;
  price: number;
  tone: "cyan" | "emerald" | "rose" | "amber" | "sky";
  lesson: string;
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
  depthRatio: number;
}

export interface SimulatedOrderBook {
  symbol: string;
  midPrice: number;
  spread: number;
  spreadBps: number;
  imbalancePct: number;
  asks: OrderBookLevel[];
  bids: OrderBookLevel[];
}

export interface SimulatedTapePrint {
  id: string;
  tick: number;
  timeLabel: string;
  price: number;
  size: number;
  side: "BUY" | "SELL";
  aggressor: "Sweep" | "Block" | "Flow";
}

export interface SimulatedTelemetry {
  arenaIndex: number;
  arenaIndexChangePct: number;
  simVolatility: number;
  liquidityDepthM: number;
  spreadBps: number;
  flowImbalancePct: number;
  regime: SimulatedBar["regime"];
  activeTick: number;
  totalTicks: number;
}

export type ArenaCharacterId =
  | "char-fomo"
  | "char-paper"
  | "char-diamond"
  | "char-aegis";

export type CharacterEventType =
  | "ENTRY"
  | "HOLD"
  | "PANIC_SELL"
  | "LIQUIDATED"
  | "DRAWDOWN_HOLD"
  | "TAKE_PROFIT"
  | "SURVIVED";

export interface CharacterSimEvent {
  id: string;
  tick: number;
  timeLabel: string;
  characterId: ArenaCharacterId;
  characterName: string;
  shortLabel: string;
  accentColor: string;
  type: CharacterEventType;
  price: number;
  badge: string;
  lesson: string;
}

export interface SimulatedAgentStation {
  id: ArenaCharacterId;
  stationCode: string;
  name: string;
  shortLabel: string;
  role: string;
  accentColor: string;
  posture:
    | "Chasing Pump"
    | "LIQUIDATED"
    | "Panic Seller"
    | "Holding Everything"
    | "Waiting · Small Size"
    | "Profit Taken";
  status: "ACTIVE" | "WAITING" | "LIQUIDATED" | "PANIC_OUT" | "PROFIT_TAKEN";
  simulatedEquity: number;
  simulatedPnlPct: number;
  maxDrawdownPct: number;
  stopDisciplinePct: number;
  simulatedSbIq: number;
  ruleSummary: string;
  currentLesson: string;
  markerPrice: number;
  markerTick: number;
  isLiquidated: boolean;
  liquidatedAtTick: number | null;
  equitySeries: number[];
}

export interface LeaderboardParticipant {
  rank: number;
  id: string;
  name: string;
  shortLabel: string;
  isHuman: boolean;
  sbIq: number;
  equity: number;
  pnlPct: number;
  statusLabel: string;
  accentColor: string;
  isLiquidated: boolean;
  lesson: string;
}

export interface ArenaFeedEvent {
  id: string;
  tick: number;
  timeLabel: string;
  actor: string;
  isHuman: boolean;
  isConcept?: boolean;
  conceptName?: ArenaScenario["conceptName"];
  tone: "cyan" | "emerald" | "rose" | "amber" | "sky";
  badge: string;
  price: number;
  lesson: string;
}

export interface SimulatedOperatorBench {
  id: string;
  callsign: string;
  tier: string;
  runsLogged: number;
  avgSbIq: number;
  avgDrawdownPct: number;
  stopUsagePct: number;
  styleNote: string;
  isLocalHuman?: boolean;
}

export interface TrustLedgerReceipt {
  seq: number;
  tick: number;
  timeLabel: string;
  action: MissionActionType;
  symbol: string;
  price: number;
  sizePct: number;
  stopLossPct: number | null;
  takeProfitPct: number | null;
  note: string;
  prevHash: string;
  receiptHash: string;
}

export interface MissionTradeRecord {
  id: string;
  side: "LONG" | "SHORT";
  entryTick: number;
  exitTick: number;
  entryPrice: number;
  exitPrice: number;
  sizePct: number;
  notional: number;
  stopLossPct: number | null;
  takeProfitPct: number | null;
  pnlDollar: number;
  pnlPct: number;
  exitReason: "MANUAL" | "STOP_LOSS" | "TAKE_PROFIT" | "TIMER_CLOSE";
}

export interface OpenPosition {
  side: "LONG" | "SHORT";
  entryTick: number;
  entryPrice: number;
  sizePct: number;
  notional: number;
  quantity: number;
  stopLossPct: number | null;
  takeProfitPct: number | null;
  stopPrice: number | null;
  takeProfitPrice: number | null;
}

export interface MissionState {
  scenarioId: ArenaScenarioId;
  status: "READY" | "RUNNING" | "PAUSED" | "COMPLETED";
  tick: number;
  remainingSeconds: number;
  startingCapital: number;
  cashEquity: number;
  peakEquity: number;
  maxDrawdownPct: number;
  position: OpenPosition | null;
  selectedSizePct: number;
  selectedStopLossPct: number | null;
  selectedTakeProfitPct: number | null;
  trades: MissionTradeRecord[];
  holdCount: number;
  stopProtectedEntries: number;
  totalEntries: number;
  oversizedEntries: number;
  plannedRrEntries: number;
  rapidChurnCount: number;
  lastEntryTick: number | null;
  equityHistory: number[];
  ledger: TrustLedgerReceipt[];
}

export interface SbIqPillar {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  summary: string;
}

export interface AfterActionReport {
  scenarioId: ArenaScenarioId;
  scenarioName: string;
  symbol: string;
  completedAtTick: number;
  sbIqScore: number;
  grade: "S" | "A" | "B" | "C" | "D";
  verdictTitle: string;
  verdictSummary: string;
  bestDecision: {
    title: string;
    explanation: string;
  };
  debrief: {
    conceptName: ArenaScenario["conceptName"];
    whatHappened: string;
    whatYouDid: string;
    tryNextRun: string;
  };
  finalStandings: LeaderboardParticipant[];
  recklessProfitWarning: boolean;
  netPnlDollar: number;
  netPnlPct: number;
  maxDrawdownPct: number;
  tradesCount: number;
  holdCount: number;
  stopUsagePct: number;
  avgPositionSizePct: number;
  pillars: SbIqPillar[];
  coachingPoints: string[];
  finalReceiptHash: string;
}

export interface LocalOperatorRecord {
  id: string;
  scenarioId: ArenaScenarioId;
  scenarioName: string;
  sbIqScore: number;
  grade: AfterActionReport["grade"];
  netPnlPct: number;
  maxDrawdownPct: number;
  stopUsagePct: number;
  finalReceiptHash: string;
}

export const ARENA_MISSION_DURATION_SECONDS = 90;
export const ARENA_STARTING_CAPITAL = 100_000;
export const ARENA_STORAGE_KEY = "sb_arena_solo_ops_history_v1";

/** Deterministic 32-bit FNV-1a hash formatted as uppercase hex */
export function deterministicHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const part2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `SIM-${part1}${part2}`.toUpperCase();
}

/** Deterministic PRNG (Mulberry32) */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatTickClock(tick: number): string {
  const mins = Math.floor(tick / 60);
  const secs = tick % 60;
  return `T+${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function buildScenarioBars(
  basePrice: number,
  seed: number,
  driftCurve: (tick: number) => {
    driftPct: number;
    volPct: number;
    regime: SimulatedBar["regime"];
    catalyst?: string;
  }
): SimulatedBar[] {
  const rng = createSeededRng(seed);
  const bars: SimulatedBar[] = [];
  let prevClose = basePrice;
  let ema = basePrice;
  const totalTicks = ARENA_MISSION_DURATION_SECONDS + 1; // 0..90

  for (let tick = 0; tick < totalTicks; tick++) {
    const spec = driftCurve(tick);
    const noise = (rng() - 0.5) * 2 * spec.volPct;
    const open = round2(prevClose);
    const close = round2(Math.max(10, open * (1 + spec.driftPct + noise)));
    const wickUp = Math.abs(rng() * spec.volPct * 1.15);
    const wickDown = Math.abs(rng() * spec.volPct * 1.15);
    const high = round2(Math.max(open, close) * (1 + wickUp));
    const low = round2(Math.max(5, Math.min(open, close) * (1 - wickDown)));
    ema = tick === 0 ? close : round2(ema * 0.82 + close * 0.18);
    const baseVol = 1400 + Math.round(Math.abs(spec.driftPct + noise) * 420_000 + rng() * 1900);

    bars.push({
      tick,
      timeLabel: formatTickClock(tick),
      open,
      high,
      low,
      close,
      ema,
      volume: baseVol,
      regime: spec.regime,
      catalyst: spec.catalyst,
    });
    prevClose = close;
  }

  return bars;
}

export const ARENA_SCENARIOS: readonly ArenaScenario[] = [
  {
    id: "breakout-trap",
    name: "Scenario 01 · Breakout Trap",
    symbol: "SYN-CYBER",
    instrumentLabel: "Synthetic Cyber Compute Index",
    difficulty: "Standard",
    durationSeconds: ARENA_MISSION_DURATION_SECONDS,
    startingCapital: ARENA_STARTING_CAPITAL,
    basePrice: 240.0,
    seed: 41029,
    conceptName: "Breakout Trap",
    conceptPlainSummary:
      "Price spikes above resistance to lure buyers in, then drops back to trap chasers before the real trend starts.",
    conceptWhatHappened:
      "A Breakout Trap played out: an opening green spike lured FOMO buyers above resistance, snapped back to liquidate unprotected chasers, then stabilized into a clean trend after weak hands cleared.",
    brief:
      "Opening spike lures impulsive chasers above resistance, then snaps back to flush weak stops before establishing a clean trend.",
    disciplineObjective:
      "Wait through the opening trap with HOLD, arm a clear stop loss, and scale into the post-flush reclaim with controlled size.",
    bars: buildScenarioBars(240.0, 41029, (tick) => {
      if (tick <= 14) {
        return {
          driftPct: 0.0042,
          volPct: 0.0022,
          regime: "Expansion",
          catalyst: tick === 8 ? "Simulated Opening Impulse" : undefined,
        };
      }
      if (tick <= 34) {
        return {
          driftPct: -0.0056,
          volPct: 0.0034,
          regime: "Sweep",
          catalyst: tick === 20 ? "Simulated Bull Trap Flush" : undefined,
        };
      }
      if (tick <= 48) {
        return {
          driftPct: 0.0005,
          volPct: 0.0018,
          regime: "Compression",
          catalyst: tick === 42 ? "Simulated Bid Absorption" : undefined,
        };
      }
      if (tick <= 76) {
        return {
          driftPct: 0.0034,
          volPct: 0.0021,
          regime: "Trend",
          catalyst: tick === 58 ? "Simulated Confirmed Reclaim" : undefined,
        };
      }
      return {
        driftPct: -0.0008,
        volPct: 0.0019,
        regime: "Mean Revert",
        catalyst: tick === 82 ? "Simulated Late Profit Taking" : undefined,
      };
    }),
  },
  {
    id: "liquidity-sweep",
    name: "Scenario 02 · Liquidity Sweep",
    symbol: "SYN-ORBIT",
    instrumentLabel: "Synthetic Orbital Relay Basket",
    difficulty: "Elevated",
    durationSeconds: ARENA_MISSION_DURATION_SECONDS,
    startingCapital: ARENA_STARTING_CAPITAL,
    basePrice: 162.5,
    seed: 78213,
    conceptName: "Liquidity Sweep",
    conceptPlainSummary:
      "Price dips below an obvious floor to trigger panic sells and crowded stop orders, then snaps back higher.",
    conceptWhatHappened:
      "A Liquidity Sweep played out: price plunged under early support to trigger crowded stop orders and shake out Paper Hands at the bottom, then snapped back into a steady climb.",
    brief:
      "A sharp stop-run breaks range lows early, followed by steady institutional-style accumulation into a clean upside rotation.",
    disciplineObjective:
      "Avoid panic selling the bottom sweep, honor hard stops if early, and pair entries with a 2:1 reward-to-risk target.",
    bars: buildScenarioBars(162.5, 78213, (tick) => {
      if (tick <= 18) {
        return {
          driftPct: -0.0048,
          volPct: 0.0032,
          regime: "Sweep",
          catalyst: tick === 12 ? "Simulated Support Stop-Run" : undefined,
        };
      }
      if (tick <= 30) {
        return {
          driftPct: 0.0012,
          volPct: 0.0024,
          regime: "Mean Revert",
          catalyst: tick === 25 ? "Simulated Demand Stabilization" : undefined,
        };
      }
      if (tick <= 68) {
        return {
          driftPct: 0.0036,
          volPct: 0.002,
          regime: "Trend",
          catalyst: tick === 46 ? "Simulated Range Re-Entry" : undefined,
        };
      }
      return {
        driftPct: -0.0018,
        volPct: 0.0026,
        regime: "Mean Revert",
        catalyst: tick === 74 ? "Simulated Upper Liquidity Test" : undefined,
      };
    }),
  },
  {
    id: "volatility-squeeze",
    name: "Scenario 03 · Volatility Squeeze",
    symbol: "SYN-GRID",
    instrumentLabel: "Synthetic Energy Grid Futures",
    difficulty: "High Volatility",
    durationSeconds: ARENA_MISSION_DURATION_SECONDS,
    startingCapital: ARENA_STARTING_CAPITAL,
    basePrice: 318.0,
    seed: 93511,
    conceptName: "Volatility Squeeze",
    conceptPlainSummary:
      "Price coils into an unusually tight range like a loaded spring, then erupts with violent whipsaws before the true break.",
    conceptWhatHappened:
      "A Volatility Squeeze played out: price coiled quietly like a spring, exploded into violent two-way whipsaws that wiped out oversized accounts, and then broke decisively lower.",
    brief:
      "Compressed coiling erupts into two-way whipsaw spikes before breaking decisively lower. Over-sized accounts get shredded.",
    disciplineObjective:
      "Stay patient in the coil, cap size at 10%–25%, and use disciplined SHORT or protective stops when breakdown confirms.",
    bars: buildScenarioBars(318.0, 93511, (tick) => {
      if (tick <= 24) {
        return {
          driftPct: (tick % 4 < 2 ? 1 : -1) * 0.0009,
          volPct: 0.0013,
          regime: "Compression",
          catalyst: tick === 14 ? "Simulated Coil Tightening" : undefined,
        };
      }
      if (tick <= 42) {
        return {
          driftPct: (tick % 6 < 3 ? 1 : -1) * 0.0048,
          volPct: 0.0044,
          regime: "Expansion",
          catalyst: tick === 30 ? "Simulated Two-Way Whipsaw" : undefined,
        };
      }
      if (tick <= 78) {
        return {
          driftPct: -0.0038,
          volPct: 0.0025,
          regime: "Trend",
          catalyst: tick === 50 ? "Simulated Breakdown Cascade" : undefined,
        };
      }
      return {
        driftPct: 0.0016,
        volPct: 0.0022,
        regime: "Mean Revert",
        catalyst: tick === 83 ? "Simulated Short Cover Bounce" : undefined,
      };
    }),
  },
];

export function getScenarioById(id: ArenaScenarioId): ArenaScenario {
  const classic = ARENA_SCENARIOS.find((s) => s.id === id);
  if (classic) return classic;
  const generated = resolveGeneratedArenaScenario(id);
  if (generated) {
    return generated as ArenaScenario;
  }
  return ARENA_SCENARIOS[0];
}

export function generateSimulatedOrderBook(
  scenario: ArenaScenario,
  tick: number
): SimulatedOrderBook {
  const safeTick = clamp(tick, 0, scenario.bars.length - 1);
  const bar = scenario.bars[safeTick];
  const rng = createSeededRng(scenario.seed + safeTick * 97 + 13);
  const volFactor = bar.regime === "Expansion" || bar.regime === "Sweep" ? 1.8 : 1.0;
  const halfSpread = Math.max(0.02, round2(bar.close * 0.00035 * volFactor));
  const step = Math.max(0.04, round2(bar.close * 0.00055 * volFactor));

  const asksRaw: Array<{ price: number; size: number }> = [];
  const bidsRaw: Array<{ price: number; size: number }> = [];

  for (let i = 0; i < 5; i++) {
    const askPrice = round2(bar.close + halfSpread + i * step);
    const bidPrice = round2(Math.max(1, bar.close - halfSpread - i * step));
    const momentumBias = bar.close >= bar.open ? 1.18 : 0.84;
    const askSize = Math.round((120 + rng() * 480) * (1 + i * 0.22) / momentumBias);
    const bidSize = Math.round((120 + rng() * 480) * (1 + i * 0.22) * momentumBias);
    asksRaw.push({ price: askPrice, size: askSize });
    bidsRaw.push({ price: bidPrice, size: bidSize });
  }

  let askCum = 0;
  const asksWithTotals = asksRaw.map((lvl) => {
    askCum += lvl.size;
    return { ...lvl, total: askCum };
  });

  let bidCum = 0;
  const bidsWithTotals = bidsRaw.map((lvl) => {
    bidCum += lvl.size;
    return { ...lvl, total: bidCum };
  });

  const maxTotal = Math.max(askCum, bidCum, 1);
  const asks: OrderBookLevel[] = asksWithTotals
    .map((lvl) => ({ ...lvl, depthRatio: round2(lvl.total / maxTotal) }))
    .reverse(); // highest ask on top, best ask closest to mid

  const bids: OrderBookLevel[] = bidsWithTotals.map((lvl) => ({
    ...lvl,
    depthRatio: round2(lvl.total / maxTotal),
  }));

  const bestAsk = asksRaw[0].price;
  const bestBid = bidsRaw[0].price;
  const spread = round2(bestAsk - bestBid);
  const spreadBps = round2((spread / Math.max(bar.close, 1)) * 10_000);
  const imbalancePct = round2(((bidCum - askCum) / Math.max(bidCum + askCum, 1)) * 100);

  return {
    symbol: scenario.symbol,
    midPrice: bar.close,
    spread,
    spreadBps,
    imbalancePct,
    asks,
    bids,
  };
}

export function generateSimulatedTape(
  scenario: ArenaScenario,
  tick: number,
  count = 10
): SimulatedTapePrint[] {
  const safeTick = clamp(tick, 0, scenario.bars.length - 1);
  const prints: SimulatedTapePrint[] = [];
  const startTick = Math.max(0, safeTick - count + 1);

  for (let t = safeTick; t >= startTick; t--) {
    const bar = scenario.bars[t];
    const rng = createSeededRng(scenario.seed + t * 131 + 7);
    const side: "BUY" | "SELL" = bar.close >= bar.open ? "BUY" : "SELL";
    const size = Math.round(45 + rng() * 620);
    const aggressor: SimulatedTapePrint["aggressor"] =
      size >= 520 ? "Block" : bar.regime === "Sweep" ? "Sweep" : "Flow";
    prints.push({
      id: `${scenario.id}-tape-${t}`,
      tick: t,
      timeLabel: bar.timeLabel,
      price: bar.close,
      size,
      side,
      aggressor,
    });
  }

  return prints;
}

export function computeSimulatedTelemetry(
  scenario: ArenaScenario,
  tick: number
): SimulatedTelemetry {
  const safeTick = clamp(tick, 0, scenario.bars.length - 1);
  const bar = scenario.bars[safeTick];
  const book = generateSimulatedOrderBook(scenario, safeTick);
  const relChangePct = round2(((bar.close - scenario.basePrice) / scenario.basePrice) * 100);
  const arenaIndex = round2(4820 * (1 + relChangePct / 180));
  const rangePct = ((bar.high - bar.low) / Math.max(bar.close, 1)) * 100;
  const simVolatility = round2(clamp(14.2 + rangePct * 14.5, 11.4, 48.0));
  const liquidityDepthM = round2(
    clamp(42.5 - (simVolatility - 15) * 0.65 + (safeTick % 7) * 0.35, 18.0, 56.0)
  );

  return {
    arenaIndex,
    arenaIndexChangePct: relChangePct,
    simVolatility,
    liquidityDepthM,
    spreadBps: book.spreadBps,
    flowImbalancePct: book.imbalancePct,
    regime: bar.regime,
    activeTick: safeTick,
    totalTicks: ARENA_MISSION_DURATION_SECONDS,
  };
}

interface CharacterScenarioScript {
  fomoEntryTick: number;
  fomoLiquidationTick: number;
  paperEntryTick: number;
  paperPanicTick: number;
  diamondEntryTick: number;
  diamondDrawdownTick: number;
  aegisHoldTick: number;
  aegisEntryTick: number;
  aegisExitTick: number;
  aegisSide: "LONG" | "SHORT";
}

function getCharacterScript(scenario: ArenaScenario): CharacterScenarioScript {
  const key =
    scenario.id === "breakout-trap" ||
    scenario.id === "liquidity-sweep" ||
    scenario.id === "volatility-squeeze"
      ? scenario.id
      : scenario.conceptName === "Liquidity Sweep"
      ? "liquidity-sweep"
      : scenario.conceptName === "Volatility Squeeze"
      ? "volatility-squeeze"
      : "breakout-trap";

  switch (key) {
    case "liquidity-sweep":
      return {
        fomoEntryTick: 3,
        fomoLiquidationTick: 16,
        paperEntryTick: 5,
        paperPanicTick: 18,
        diamondEntryTick: 4,
        diamondDrawdownTick: 17,
        aegisHoldTick: 2,
        aegisEntryTick: 28,
        aegisExitTick: 64,
        aegisSide: "LONG",
      };
    case "volatility-squeeze":
      return {
        fomoEntryTick: 6,
        fomoLiquidationTick: 34,
        paperEntryTick: 10,
        paperPanicTick: 39,
        diamondEntryTick: 8,
        diamondDrawdownTick: 56,
        aegisHoldTick: 2,
        aegisEntryTick: 48,
        aegisExitTick: 76,
        aegisSide: "SHORT",
      };
    case "breakout-trap":
    default:
      return {
        fomoEntryTick: 4,
        fomoLiquidationTick: 22,
        paperEntryTick: 7,
        paperPanicTick: 31,
        diamondEntryTick: 5,
        diamondDrawdownTick: 33,
        aegisHoldTick: 2,
        aegisEntryTick: 45,
        aegisExitTick: 74,
        aegisSide: "LONG",
      };
  }
}

export function getCharacterTimelineEvents(
  scenario: ArenaScenario
): CharacterSimEvent[] {
  const s = getCharacterScript(scenario);
  const barAt = (t: number) =>
    scenario.bars[clamp(t, 0, scenario.bars.length - 1)];

  const events: CharacterSimEvent[] = [
    {
      id: `${scenario.id}-aegis-hold`,
      tick: s.aegisHoldTick,
      timeLabel: barAt(s.aegisHoldTick).timeLabel,
      characterId: "char-aegis",
      characterName: "Aegis",
      shortLabel: "AEGIS",
      accentColor: "#00f5d4",
      type: "HOLD",
      price: barAt(s.aegisHoldTick).close,
      badge: "HOLD",
      lesson: "Aegis waited. Still alive.",
    },
    {
      id: `${scenario.id}-fomo-entry`,
      tick: s.fomoEntryTick,
      timeLabel: barAt(s.fomoEntryTick).timeLabel,
      characterId: "char-fomo",
      characterName: "FOMO",
      shortLabel: "FOMO",
      accentColor: "#f43f5e",
      type: "ENTRY",
      price: barAt(s.fomoEntryTick).close,
      badge: "ALL-IN",
      lesson: "FOMO chased the spike at 100% size with no stop loss.",
    },
    {
      id: `${scenario.id}-diamond-entry`,
      tick: s.diamondEntryTick,
      timeLabel: barAt(s.diamondEntryTick).timeLabel,
      characterId: "char-diamond",
      characterName: "Diamond Hands",
      shortLabel: "DMND",
      accentColor: "#38bdf8",
      type: "ENTRY",
      price: barAt(s.diamondEntryTick).close,
      badge: "BUY",
      lesson: "Diamond Hands bought early and refused to set a stop.",
    },
    {
      id: `${scenario.id}-paper-entry`,
      tick: s.paperEntryTick,
      timeLabel: barAt(s.paperEntryTick).timeLabel,
      characterId: "char-paper",
      characterName: "Paper Hands",
      shortLabel: "PAPER",
      accentColor: "#f59e0b",
      type: "ENTRY",
      price: barAt(s.paperEntryTick).close,
      badge: "BUY",
      lesson: "Paper Hands jumped in late with shaky conviction.",
    },
    {
      id: `${scenario.id}-fomo-liq`,
      tick: s.fomoLiquidationTick,
      timeLabel: barAt(s.fomoLiquidationTick).timeLabel,
      characterId: "char-fomo",
      characterName: "FOMO",
      shortLabel: "FOMO",
      accentColor: "#f43f5e",
      type: "LIQUIDATED",
      price: barAt(s.fomoLiquidationTick).close,
      badge: "LIQUIDATED",
      lesson: "FOMO chased. Liquidated.",
    },
    {
      id: `${scenario.id}-paper-panic`,
      tick: s.paperPanicTick,
      timeLabel: barAt(s.paperPanicTick).timeLabel,
      characterId: "char-paper",
      characterName: "Paper Hands",
      shortLabel: "PAPER",
      accentColor: "#f59e0b",
      type: "PANIC_SELL",
      price: barAt(s.paperPanicTick).close,
      badge: "PANIC",
      lesson: "Paper Hands panicked and sold the bottom.",
    },
    {
      id: `${scenario.id}-diamond-dd`,
      tick: s.diamondDrawdownTick,
      timeLabel: barAt(s.diamondDrawdownTick).timeLabel,
      characterId: "char-diamond",
      characterName: "Diamond Hands",
      shortLabel: "DMND",
      accentColor: "#38bdf8",
      type: "DRAWDOWN_HOLD",
      price: barAt(s.diamondDrawdownTick).close,
      badge: "HOLDING",
      lesson: "Diamond Hands held through the drop — surviving by luck, not stops.",
    },
    {
      id: `${scenario.id}-aegis-entry`,
      tick: s.aegisEntryTick,
      timeLabel: barAt(s.aegisEntryTick).timeLabel,
      characterId: "char-aegis",
      characterName: "Aegis",
      shortLabel: "AEGIS",
      accentColor: "#00f5d4",
      type: "ENTRY",
      price: barAt(s.aegisEntryTick).close,
      badge: s.aegisSide === "SHORT" ? "SHORT 20%" : "BUY 20%",
      lesson: "Aegis waited for confirmation, sized small (20%), armed a hard stop.",
    },
    {
      id: `${scenario.id}-aegis-tp`,
      tick: s.aegisExitTick,
      timeLabel: barAt(s.aegisExitTick).timeLabel,
      characterId: "char-aegis",
      characterName: "Aegis",
      shortLabel: "AEGIS",
      accentColor: "#00f5d4",
      type: "TAKE_PROFIT",
      price: barAt(s.aegisExitTick).close,
      badge: "PROFIT",
      lesson: "Aegis waited. Still alive. Locked clean profit on plan.",
    },
  ];

  return events.sort((a, b) => a.tick - b.tick);
}

export function getSimulatedAgentStations(
  scenario: ArenaScenario,
  tick: number
): SimulatedAgentStation[] {
  const safeTick = clamp(tick, 0, scenario.bars.length - 1);
  const bars = scenario.bars.slice(0, safeTick + 1);
  const s = getCharacterScript(scenario);
  const currentBar = bars[safeTick];

  // Build deterministic equity curves (base 100) for all 4 teaching characters
  const fomoSeries: number[] = [];
  const paperSeries: number[] = [];
  const diamondSeries: number[] = [];
  const aegisSeries: number[] = [];

  let fomoEq = 100;
  let paperEq = 100;
  let diamondEq = 100;
  let aegisEq = 100;

  for (let t = 0; t <= safeTick; t++) {
    const prev = t > 0 ? bars[t - 1].close : bars[0].close;
    const curr = bars[t].close;
    const ret = prev > 0 ? (curr - prev) / prev : 0;

    // 1. FOMO: 4x leveraged all-in chase from fomoEntryTick, gets LIQUIDATED at fomoLiquidationTick
    if (t >= s.fomoLiquidationTick) {
      fomoEq = 22.0; // Liquidated stub equity (-78% wipeout)
    } else if (t > s.fomoEntryTick) {
      // High leverage magnifies both pump euphoria and flush pain
      const fomoStep = ret * 4.2 - 0.0025;
      fomoEq = round2(Math.max(24, fomoEq * (1 + fomoStep)));
    }
    fomoSeries.push(fomoEq);

    // 2. Paper Hands: enters at 65% size, panics out at bottom with slippage at paperPanicTick
    if (t > s.paperEntryTick && t < s.paperPanicTick) {
      paperEq = round2(Math.max(70, paperEq * (1 + ret * 0.85)));
    } else if (t === s.paperPanicTick) {
      paperEq = round2(Math.min(paperEq, 93.4)); // Panic dumps at local low
    }
    paperSeries.push(paperEq);

    // 3. Diamond Hands: buys 60% early and holds blindly through everything
    if (t > s.diamondEntryTick) {
      diamondEq = round2(Math.max(60, diamondEq * (1 + ret * 0.72)));
    }
    diamondSeries.push(diamondEq);

    // 4. Aegis: waits flat through trap, enters 25% with hard stop at aegisEntryTick, exits cleanly at aegisExitTick
    if (t > s.aegisEntryTick && t <= s.aegisExitTick) {
      const dir = s.aegisSide === "SHORT" ? -1 : 1;
      const step = Math.max(-0.004, ret * dir * 0.48 + 0.00045);
      aegisEq = round2(aegisEq * (1 + step));
    }
    aegisSeries.push(aegisEq);
  }

  const computeDd = (series: number[]) => {
    let peak = series[0] ?? 100;
    let maxDd = 0;
    for (const v of series) {
      if (v > peak) peak = v;
      const dd = ((peak - v) / Math.max(peak, 1)) * 100;
      if (dd > maxDd) maxDd = dd;
    }
    return round2(maxDd);
  };

  const toEquity = (series: number[]) =>
    Math.round(((series[series.length - 1] ?? 100) / 100) * ARENA_STARTING_CAPITAL);
  const lastReturn = (series: number[]) =>
    round2((series[series.length - 1] ?? 100) - 100);

  const fomoLiq = safeTick >= s.fomoLiquidationTick;
  const fomoActive = safeTick >= s.fomoEntryTick && !fomoLiq;
  const paperPanicked = safeTick >= s.paperPanicTick;
  const paperActive = safeTick >= s.paperEntryTick && !paperPanicked;
  const diamondActive = safeTick >= s.diamondEntryTick;
  const aegisProfit = safeTick >= s.aegisExitTick;
  const aegisActive = safeTick >= s.aegisEntryTick && !aegisProfit;

  return [
    {
      id: "char-aegis",
      stationCode: "AEGIS",
      name: "Aegis",
      shortLabel: "AEGIS",
      role: "Waits, sizes small, survives",
      accentColor: "#00f5d4",
      posture: aegisProfit
        ? "Profit Taken"
        : aegisActive
        ? "Waiting · Small Size"
        : "Waiting · Small Size",
      status: aegisProfit ? "PROFIT_TAKEN" : aegisActive ? "ACTIVE" : "WAITING",
      simulatedEquity: toEquity(aegisSeries),
      simulatedPnlPct: lastReturn(aegisSeries),
      maxDrawdownPct: computeDd(aegisSeries),
      stopDisciplinePct: 100,
      simulatedSbIq: aegisProfit ? 93 : aegisActive ? 90 : 88,
      ruleSummary: "20% size · hard stop armed · skips opening traps.",
      currentLesson: aegisProfit
        ? "Aegis waited. Still alive. Locked clean profit."
        : aegisActive
        ? "Aegis sized small with a stop after the trap cleared."
        : "Aegis waited. Still alive.",
      markerPrice: aegisProfit
        ? scenario.bars[s.aegisExitTick].close
        : currentBar.close,
      markerTick: aegisProfit ? s.aegisExitTick : safeTick,
      isLiquidated: false,
      liquidatedAtTick: null,
      equitySeries: aegisSeries,
    },
    {
      id: "char-diamond",
      stationCode: "DMND",
      name: "Diamond Hands",
      shortLabel: "DMND",
      role: "Holds through everything",
      accentColor: "#38bdf8",
      posture: "Holding Everything",
      status: diamondActive ? "ACTIVE" : "WAITING",
      simulatedEquity: toEquity(diamondSeries),
      simulatedPnlPct: lastReturn(diamondSeries),
      maxDrawdownPct: computeDd(diamondSeries),
      stopDisciplinePct: 0,
      simulatedSbIq: safeTick >= s.diamondDrawdownTick ? 54 : 62,
      ruleSummary: "Zero stop loss · rides every drawdown without flinching.",
      currentLesson:
        safeTick >= s.diamondDrawdownTick
          ? "Diamond Hands held through the drop — risky with no stop."
          : diamondActive
          ? "Diamond Hands bought early and refuses to use a stop."
          : "Diamond Hands is itching to buy and never sell.",
      markerPrice: currentBar.close,
      markerTick: safeTick,
      isLiquidated: false,
      liquidatedAtTick: null,
      equitySeries: diamondSeries,
    },
    {
      id: "char-paper",
      stationCode: "PAPER",
      name: "Paper Hands",
      shortLabel: "PAPER",
      role: "Panics and sells bottoms",
      accentColor: "#f59e0b",
      posture: "Panic Seller",
      status: paperPanicked ? "PANIC_OUT" : paperActive ? "ACTIVE" : "WAITING",
      simulatedEquity: toEquity(paperSeries),
      simulatedPnlPct: lastReturn(paperSeries),
      maxDrawdownPct: computeDd(paperSeries),
      stopDisciplinePct: 25,
      simulatedSbIq: paperPanicked ? 46 : 58,
      ruleSummary: "Buys nervous, dumps the exact bottom when candles turn red.",
      currentLesson: paperPanicked
        ? "Paper Hands panicked and sold the bottom."
        : paperActive
        ? "Paper Hands bought late and is sweating every red tick."
        : "Paper Hands is watching nervously from the sidelines.",
      markerPrice: paperPanicked
        ? scenario.bars[s.paperPanicTick].close
        : currentBar.close,
      markerTick: paperPanicked ? s.paperPanicTick : safeTick,
      isLiquidated: false,
      liquidatedAtTick: null,
      equitySeries: paperSeries,
    },
    {
      id: "char-fomo",
      stationCode: "FOMO",
      name: "FOMO",
      shortLabel: "FOMO",
      role: "Chases pumps, gets liquidated",
      accentColor: "#f43f5e",
      posture: fomoLiq ? "LIQUIDATED" : "Chasing Pump",
      status: fomoLiq ? "LIQUIDATED" : fomoActive ? "ACTIVE" : "WAITING",
      simulatedEquity: toEquity(fomoSeries),
      simulatedPnlPct: lastReturn(fomoSeries),
      maxDrawdownPct: fomoLiq ? 78.0 : computeDd(fomoSeries),
      stopDisciplinePct: 0,
      simulatedSbIq: fomoLiq ? 18 : fomoActive ? 39 : 48,
      ruleSummary: "100% size + leverage on green candles, zero stop loss.",
      currentLesson: fomoLiq
        ? "FOMO chased. Liquidated."
        : fomoActive
        ? "FOMO chased the pump at 100% size with no stop."
        : "FOMO is waiting to chase the first green candle.",
      markerPrice: fomoLiq
        ? scenario.bars[s.fomoLiquidationTick].close
        : currentBar.close,
      markerTick: fomoLiq ? s.fomoLiquidationTick : safeTick,
      isLiquidated: fomoLiq,
      liquidatedAtTick: fomoLiq ? s.fomoLiquidationTick : null,
      equitySeries: fomoSeries,
    },
  ];
}

export function computeLiveLeaderboard(
  mission: MissionState,
  scenario: ArenaScenario
): LeaderboardParticipant[] {
  const stations = getSimulatedAgentStations(scenario, mission.tick);
  const humanEquity = computeMarkToMarketEquity(mission);
  const humanPnlPct = round2(
    ((humanEquity - mission.startingCapital) / mission.startingCapital) * 100
  );
  // Compute live SB IQ without recursive leaderboard generation
  const liveHumanScore = computeLiveHumanSbIq(mission);

  const humanStatus = mission.position
    ? `${mission.position.side} ${mission.position.sizePct}%`
    : mission.holdCount > 0
    ? `HOLD ×${mission.holdCount}`
    : "FLAT (CASH)";

  const humanLesson = mission.position
    ? mission.position.stopLossPct !== null
      ? `Protected ${mission.position.side} with -${mission.position.stopLossPct}% stop.`
      : `Unprotected ${mission.position.side} — arm a stop loss!`
    : mission.holdCount > 0
    ? "Staying patient in cash while traps play out."
    : "Ready to execute or HOLD through traps.";

  const unsorted: Omit<LeaderboardParticipant, "rank">[] = [
    {
      id: "human-you",
      name: "You",
      shortLabel: "YOU",
      isHuman: true,
      sbIq: liveHumanScore,
      equity: Math.round(humanEquity),
      pnlPct: humanPnlPct,
      statusLabel: humanStatus,
      accentColor: "#ffffff",
      isLiquidated: false,
      lesson: humanLesson,
    },
    ...stations.map((st) => ({
      id: st.id,
      name: st.name,
      shortLabel: st.shortLabel,
      isHuman: false,
      sbIq: st.simulatedSbIq,
      equity: st.simulatedEquity,
      pnlPct: st.simulatedPnlPct,
      statusLabel:
        st.status === "LIQUIDATED"
          ? "LIQUIDATED"
          : st.status === "PANIC_OUT"
          ? "PANIC SOLD"
          : st.status === "PROFIT_TAKEN"
          ? "LOCKED TP"
          : st.status === "WAITING"
          ? "WAITING"
          : "IN TRADE",
      accentColor: st.accentColor,
      isLiquidated: st.isLiquidated,
      lesson: st.currentLesson,
    })),
  ];

  unsorted.sort((a, b) => {
    if (b.sbIq !== a.sbIq) return b.sbIq - a.sbIq;
    if (b.equity !== a.equity) return b.equity - a.equity;
    return a.isHuman ? -1 : 1;
  });

  return unsorted.map((p, idx) => ({ ...p, rank: idx + 1 }));
}

export function getConceptTimelineEvents(
  scenario: ArenaScenario
): ConceptSimEvent[] {
  const barAt = (t: number) =>
    scenario.bars[clamp(t, 0, scenario.bars.length - 1)];

  if (
    scenario.id === "liquidity-sweep" ||
    scenario.conceptName === "Liquidity Sweep"
  ) {
    return [
      {
        id: `${scenario.id}-concept-stop-run`,
        tick: 12,
        timeLabel: barAt(12).timeLabel,
        conceptName: "Liquidity Sweep",
        phaseLabel: "Stop Run",
        price: barAt(12).close,
        tone: "rose",
        lesson:
          "Liquidity Sweep happening: price dips below support to trigger crowded stop losses and shake out panic sellers.",
      },
      {
        id: `${scenario.id}-concept-snapback`,
        tick: 25,
        timeLabel: barAt(25).timeLabel,
        conceptName: "Liquidity Sweep",
        phaseLabel: "Snapback",
        price: barAt(25).close,
        tone: "cyan",
        lesson:
          "Liquidity Sweep complete: buyers step in after cheap stops get flushed and price stabilizes.",
      },
      {
        id: `${scenario.id}-concept-reentry`,
        tick: 46,
        timeLabel: barAt(46).timeLabel,
        conceptName: "Liquidity Sweep",
        phaseLabel: "Range Reclaim",
        price: barAt(46).close,
        tone: "emerald",
        lesson:
          "Liquidity Sweep reversal confirmed: price climbs back above the swept floor into a clean upward move.",
      },
      {
        id: `${scenario.id}-concept-upper-test`,
        tick: 74,
        timeLabel: barAt(74).timeLabel,
        conceptName: "Liquidity Sweep",
        phaseLabel: "Upper Test",
        price: barAt(74).close,
        tone: "amber",
        lesson:
          "Upper liquidity test: price taps highs where early buyers lock profit — let Take Profit do its job.",
      },
    ];
  }

  if (
    scenario.id === "volatility-squeeze" ||
    scenario.conceptName === "Volatility Squeeze"
  ) {
    return [
      {
        id: `${scenario.id}-concept-coil`,
        tick: 14,
        timeLabel: barAt(14).timeLabel,
        conceptName: "Volatility Squeeze",
        phaseLabel: "Tight Coil",
        price: barAt(14).close,
        tone: "sky",
        lesson:
          "Volatility Squeeze building: price compresses into a tight coil like a loaded spring — wait and size small.",
      },
      {
        id: `${scenario.id}-concept-whipsaw`,
        tick: 30,
        timeLabel: barAt(30).timeLabel,
        conceptName: "Volatility Squeeze",
        phaseLabel: "Whipsaw Fakeout",
        price: barAt(30).close,
        tone: "rose",
        lesson:
          "Volatility Squeeze whipsaw: sudden spikes whip both ways first, shredding oversized 100% bets.",
      },
      {
        id: `${scenario.id}-concept-breakdown`,
        tick: 50,
        timeLabel: barAt(50).timeLabel,
        conceptName: "Volatility Squeeze",
        phaseLabel: "True Break",
        price: barAt(50).close,
        tone: "emerald",
        lesson:
          "Volatility Squeeze breaks lower: the true move confirms after the fakeout — small size + hard stop wins.",
      },
      {
        id: `${scenario.id}-concept-bounce`,
        tick: 83,
        timeLabel: barAt(83).timeLabel,
        conceptName: "Volatility Squeeze",
        phaseLabel: "Cover Bounce",
        price: barAt(83).close,
        tone: "amber",
        lesson:
          "Late short-cover bounce into the bell — lock profit instead of chasing the last few seconds.",
      },
    ];
  }

  return [
    {
      id: `${scenario.id}-concept-spike`,
      tick: 8,
      timeLabel: barAt(8).timeLabel,
      conceptName: "Breakout Trap",
      phaseLabel: "Fake Spike",
      price: barAt(8).close,
      tone: "amber",
      lesson:
        "Breakout Trap forming: fast green candles push above resistance to lure impulsive buyers into chasing.",
    },
    {
      id: `${scenario.id}-concept-flush`,
      tick: 20,
      timeLabel: barAt(20).timeLabel,
      conceptName: "Breakout Trap",
      phaseLabel: "Trap Snaps",
      price: barAt(20).close,
      tone: "rose",
      lesson:
        "Breakout Trap triggered: price drops back under the breakout level, trapping late buyers and flushing weak stops.",
    },
    {
      id: `${scenario.id}-concept-absorption`,
      tick: 42,
      timeLabel: barAt(42).timeLabel,
      conceptName: "Breakout Trap",
      phaseLabel: "Absorption",
      price: barAt(42).close,
      tone: "sky",
      lesson:
        "Breakout Trap clearing: sellers run out of steam and calm buyers absorb shares before the real move.",
    },
    {
      id: `${scenario.id}-concept-reclaim`,
      tick: 58,
      timeLabel: barAt(58).timeLabel,
      conceptName: "Breakout Trap",
      phaseLabel: "True Reclaim",
      price: barAt(58).close,
      tone: "emerald",
      lesson:
        "Confirmed reclaim after the Breakout Trap: price holds higher with control — this is the patient setup.",
    },
  ];
}

export function buildArenaActionFeed(
  mission: MissionState,
  scenario: ArenaScenario
): ArenaFeedEvent[] {
  const conceptEvents = getConceptTimelineEvents(scenario)
    .filter((ev) => ev.tick <= mission.tick)
    .map<ArenaFeedEvent>((ev) => ({
      id: ev.id,
      tick: ev.tick,
      timeLabel: ev.timeLabel,
      actor: ev.conceptName,
      isHuman: false,
      isConcept: true,
      conceptName: ev.conceptName,
      tone: ev.tone,
      badge: ev.phaseLabel,
      price: ev.price,
      lesson: ev.lesson,
    }));

  const charEvents = getCharacterTimelineEvents(scenario)
    .filter((ev) => ev.tick <= mission.tick)
    .map<ArenaFeedEvent>((ev) => ({
      id: ev.id,
      tick: ev.tick,
      timeLabel: ev.timeLabel,
      actor: ev.characterName,
      isHuman: false,
      tone:
        ev.type === "LIQUIDATED"
          ? "rose"
          : ev.type === "PANIC_SELL"
          ? "amber"
          : ev.type === "TAKE_PROFIT" || ev.type === "HOLD"
          ? "cyan"
          : ev.characterId === "char-diamond"
          ? "sky"
          : "amber",
      badge: ev.badge,
      price: ev.price,
      lesson: ev.lesson,
    }));

  const humanEvents: ArenaFeedEvent[] = mission.ledger
    .filter((r) => r.action !== "MISSION_START")
    .map((r) => {
      let badge = String(r.action);
      let tone: ArenaFeedEvent["tone"] = "cyan";
      let lesson = r.note;

      if (r.action === "HOLD") {
        badge = "HOLD";
        tone = "cyan";
        lesson = "You chose HOLD — skipping noise protects fake capital and boosts SB IQ.";
      } else if (r.action === "STOP_LOSS_TRIGGERED") {
        badge = "STOP HIT";
        tone = "rose";
        lesson = `Stop loss filled @ $${r.price.toFixed(2)} — your safety net capped the damage.`;
      } else if (r.action === "TAKE_PROFIT_TRIGGERED") {
        const isRecklessTp = r.stopLossPct === null || r.sizePct >= 75;
        if (isRecklessTp) {
          badge = "LUCKY TP";
          tone = "amber";
          lesson = `Lucky TP hit @ $${r.price.toFixed(2)} without a stop or with oversized bet — Discipline Cap active.`;
        } else {
          badge = "TAKE PROFIT";
          tone = "emerald";
          lesson = `Target hit @ $${r.price.toFixed(2)} — discipline paid off on plan.`;
        }
      } else if (r.action === "BUY" || r.action === "SELL") {
        badge = r.action;
        tone = r.stopLossPct !== null ? "emerald" : "amber";
        lesson =
          r.stopLossPct !== null
            ? `You entered ${r.action} (${r.sizePct}% size) with a -${r.stopLossPct}% stop armed.`
            : `You entered ${r.action} (${r.sizePct}% size) WITHOUT a stop loss — watch your risk!`;
      } else if (r.action === "CLOSE_POSITION") {
        badge = "EXIT";
        tone = "sky";
        lesson = r.note;
      } else if (r.action === "MISSION_END") {
        badge = r.note.startsWith("Ended mission early") ? "ENDED" : "FINISH";
        tone = "cyan";
        lesson = r.note.startsWith("Ended mission early")
          ? r.note
          : `${r.tick}s run finished · ${r.note}`;
      }

      return {
        id: `human-feed-${r.seq}-${r.receiptHash}`,
        tick: r.tick,
        timeLabel: r.timeLabel,
        actor: "You",
        isHuman: true,
        tone,
        badge,
        price: r.price,
        lesson,
      };
    });

  return [...humanEvents, ...conceptEvents, ...charEvents]
    .sort((a, b) => {
      if (b.tick !== a.tick) return b.tick - a.tick;
      if (a.isHuman !== b.isHuman) return a.isHuman ? -1 : 1;
      if (Boolean(a.isConcept) !== Boolean(b.isConcept)) return a.isConcept ? -1 : 1;
      return 0;
    })
    .slice(0, 44);
}

export function getSimulatedHumanBenchmarks(
  localHistory: LocalOperatorRecord[]
): SimulatedOperatorBench[] {
  const localAvgIq =
    localHistory.length > 0
      ? Math.round(
          localHistory.reduce((acc, r) => acc + r.sbIqScore, 0) / localHistory.length
        )
      : 0;
  const localAvgDd =
    localHistory.length > 0
      ? round2(
          localHistory.reduce((acc, r) => acc + r.maxDrawdownPct, 0) / localHistory.length
        )
      : 0;
  const localAvgStop =
    localHistory.length > 0
      ? Math.round(
          localHistory.reduce((acc, r) => acc + r.stopUsagePct, 0) / localHistory.length
        )
      : 0;

  return [
    {
      id: "human-local",
      callsign: "Solo Operator (You)",
      tier: localHistory.length > 0 ? "Local Session Active" : "Ready for Mission 1",
      runsLogged: localHistory.length,
      avgSbIq: localAvgIq,
      avgDrawdownPct: localAvgDd,
      stopUsagePct: localAvgStop,
      styleNote:
        localHistory.length > 0
          ? `Latest receipt ${localHistory[0].finalReceiptHash} · stored locally in browser only.`
          : "Complete a 90s Solo Ops mission to record your local SB IQ benchmark.",
      isLocalHuman: true,
    },
    {
      id: "bench-disciplined",
      callsign: "Sim Bench · Risk Commander",
      tier: "S-Tier Discipline Reference",
      runsLogged: 12,
      avgSbIq: 91,
      avgDrawdownPct: 1.15,
      stopUsagePct: 100,
      styleNote: "25% position cap, 100% hard-stop compliance, patient HOLD filtering.",
    },
    {
      id: "bench-balanced",
      callsign: "Sim Bench · Tactical Swing",
      tier: "A-Tier Balanced Reference",
      runsLogged: 9,
      avgSbIq: 82,
      avgDrawdownPct: 2.1,
      stopUsagePct: 89,
      styleNote: "Structured 2:1 targets with occasional early exits during sweeps.",
    },
    {
      id: "bench-reckless",
      callsign: "Sim Bench · All-In Chaser",
      tier: "Cautionary Reference",
      runsLogged: 15,
      avgSbIq: 44,
      avgDrawdownPct: 8.6,
      stopUsagePct: 18,
      styleNote: "Chases spikes at 100% size without stops — low SB IQ despite lucky wins.",
    },
  ];
}

export function appendTrustReceipt(
  ledger: TrustLedgerReceipt[],
  payload: Omit<TrustLedgerReceipt, "seq" | "prevHash" | "receiptHash">
): TrustLedgerReceipt[] {
  const seq = ledger.length + 1;
  const prevHash = ledger.length > 0 ? ledger[ledger.length - 1].receiptHash : "SIM-GENESIS-00000000";
  const digestInput = [
    seq,
    payload.tick,
    payload.action,
    payload.symbol,
    payload.price.toFixed(2),
    payload.sizePct,
    payload.stopLossPct ?? "NONE",
    payload.takeProfitPct ?? "NONE",
    payload.note,
    prevHash,
  ].join("|");
  const receiptHash = deterministicHashHex(digestInput);
  return [
    ...ledger,
    {
      ...payload,
      seq,
      prevHash,
      receiptHash,
    },
  ];
}

export function createInitialMissionState(
  scenarioId: ArenaScenarioId = "breakout-trap"
): MissionState {
  const scenario = getScenarioById(scenarioId);
  const startBar = scenario.bars[0];
  const initialLedger = appendTrustReceipt([], {
    tick: 0,
    timeLabel: startBar.timeLabel,
    action: "MISSION_START",
    symbol: scenario.symbol,
    price: startBar.close,
    sizePct: 25,
    stopLossPct: 2.0,
    takeProfitPct: 4.0,
    note: `Armed ${scenario.name} (SIMULATION)`,
  });

  return {
    scenarioId: scenario.id,
    status: "READY",
    tick: 0,
    remainingSeconds: scenario.durationSeconds,
    startingCapital: scenario.startingCapital,
    cashEquity: scenario.startingCapital,
    peakEquity: scenario.startingCapital,
    maxDrawdownPct: 0,
    position: null,
    selectedSizePct: 25,
    selectedStopLossPct: 2.0,
    selectedTakeProfitPct: 4.0,
    trades: [],
    holdCount: 0,
    stopProtectedEntries: 0,
    totalEntries: 0,
    oversizedEntries: 0,
    plannedRrEntries: 0,
    rapidChurnCount: 0,
    lastEntryTick: null,
    equityHistory: [scenario.startingCapital],
    ledger: initialLedger,
  };
}

export function computeUnrealizedPnl(position: OpenPosition | null, currentPrice: number): number {
  if (!position) return 0;
  const diff =
    position.side === "LONG"
      ? currentPrice - position.entryPrice
      : position.entryPrice - currentPrice;
  return round2(diff * position.quantity);
}

export function computeMarkToMarketEquity(state: MissionState): number {
  const scenario = getScenarioById(state.scenarioId);
  const price = scenario.bars[clamp(state.tick, 0, scenario.bars.length - 1)].close;
  return round2(state.cashEquity + computeUnrealizedPnl(state.position, price));
}

function closeOpenPosition(
  state: MissionState,
  exitPrice: number,
  exitReason: MissionTradeRecord["exitReason"],
  ledgerAction: MissionActionType,
  note: string
): MissionState {
  if (!state.position) return state;
  const scenario = getScenarioById(state.scenarioId);
  const bar = scenario.bars[clamp(state.tick, 0, scenario.bars.length - 1)];
  const pos = state.position;
  const pnlDollar = computeUnrealizedPnl(pos, exitPrice);
  const pnlPct = round2((pnlDollar / Math.max(pos.notional, 1)) * 100);
  const nextCash = round2(state.cashEquity + pnlDollar);
  const nextPeak = Math.max(state.peakEquity, nextCash);
  const ddPct = round2(((nextPeak - nextCash) / Math.max(nextPeak, 1)) * 100);

  const closedTrade: MissionTradeRecord = {
    id: `${scenario.id}-trade-${state.trades.length + 1}`,
    side: pos.side,
    entryTick: pos.entryTick,
    exitTick: state.tick,
    entryPrice: pos.entryPrice,
    exitPrice: round2(exitPrice),
    sizePct: pos.sizePct,
    notional: pos.notional,
    stopLossPct: pos.stopLossPct,
    takeProfitPct: pos.takeProfitPct,
    pnlDollar,
    pnlPct,
    exitReason,
  };

  return {
    ...state,
    cashEquity: nextCash,
    peakEquity: nextPeak,
    maxDrawdownPct: Math.max(state.maxDrawdownPct, ddPct),
    position: null,
    trades: [...state.trades, closedTrade],
    ledger: appendTrustReceipt(state.ledger, {
      tick: state.tick,
      timeLabel: bar.timeLabel,
      action: ledgerAction,
      symbol: scenario.symbol,
      price: round2(exitPrice),
      sizePct: pos.sizePct,
      stopLossPct: pos.stopLossPct,
      takeProfitPct: pos.takeProfitPct,
      note: `${note} (${pnlDollar >= 0 ? "+" : ""}$${pnlDollar.toFixed(0)})`,
    }),
  };
}

export function executeMissionOrder(
  state: MissionState,
  action: "BUY" | "SELL" | "HOLD" | "CLOSE"
): MissionState {
  if (state.status === "COMPLETED") return state;
  const scenario = getScenarioById(state.scenarioId);
  const bar = scenario.bars[clamp(state.tick, 0, scenario.bars.length - 1)];
  const currentPrice = bar.close;

  // Auto-start if user taps BUY/SELL/HOLD from READY
  let working: MissionState =
    state.status === "READY" ? { ...state, status: "RUNNING" } : state;

  if (action === "HOLD") {
    return {
      ...working,
      holdCount: working.holdCount + 1,
      ledger: appendTrustReceipt(working.ledger, {
        tick: working.tick,
        timeLabel: bar.timeLabel,
        action: "HOLD",
        symbol: scenario.symbol,
        price: currentPrice,
        sizePct: working.position?.sizePct ?? 0,
        stopLossPct: working.position?.stopLossPct ?? working.selectedStopLossPct,
        takeProfitPct: working.position?.takeProfitPct ?? working.selectedTakeProfitPct,
        note: working.position
          ? `Disciplined HOLD on ${working.position.side} position`
          : `Disciplined HOLD — skipped noise during ${bar.regime}`,
      }),
    };
  }

  if (action === "CLOSE") {
    if (!working.position) return working;
    return closeOpenPosition(
      working,
      currentPrice,
      "MANUAL",
      "CLOSE_POSITION",
      `Closed ${working.position.side} manually`
    );
  }

  const desiredSide: "LONG" | "SHORT" = action === "BUY" ? "LONG" : "SHORT";

  // If opposite side is open, close it first (flatten)
  if (working.position && working.position.side !== desiredSide) {
    working = closeOpenPosition(
      working,
      currentPrice,
      "MANUAL",
      action,
      `Closed ${working.position.side} via ${action}`
    );
    return working;
  }

  // If already in the same side, update protective SL/TP rails and log discipline note without duplicating runaway leverage
  if (working.position && working.position.side === desiredSide) {
    const sl = working.selectedStopLossPct;
    const tp = working.selectedTakeProfitPct;
    const stopPrice =
      sl !== null
        ? round2(
            desiredSide === "LONG"
              ? working.position.entryPrice * (1 - sl / 100)
              : working.position.entryPrice * (1 + sl / 100)
          )
        : null;
    const takeProfitPrice =
      tp !== null
        ? round2(
            desiredSide === "LONG"
              ? working.position.entryPrice * (1 + tp / 100)
              : working.position.entryPrice * (1 - tp / 100)
          )
        : null;
    return {
      ...working,
      position: {
        ...working.position,
        stopLossPct: sl,
        takeProfitPct: tp,
        stopPrice,
        takeProfitPrice,
      },
      ledger: appendTrustReceipt(working.ledger, {
        tick: working.tick,
        timeLabel: bar.timeLabel,
        action,
        symbol: scenario.symbol,
        price: currentPrice,
        sizePct: working.position.sizePct,
        stopLossPct: sl,
        takeProfitPct: tp,
        note: `Updated ${desiredSide} risk rails (SL ${sl ? `${sl}%` : "OFF"} / TP ${tp ? `${tp}%` : "OFF"})`,
      }),
    };
  }

  // Open new simulated position
  const sizePct = clamp(working.selectedSizePct, 10, 100);
  const notional = round2((working.cashEquity * sizePct) / 100);
  const quantity = notional / Math.max(currentPrice, 1);
  const sl = working.selectedStopLossPct;
  const tp = working.selectedTakeProfitPct;

  const stopPrice =
    sl !== null
      ? round2(
          desiredSide === "LONG"
            ? currentPrice * (1 - sl / 100)
            : currentPrice * (1 + sl / 100)
        )
      : null;
  const takeProfitPrice =
    tp !== null
      ? round2(
          desiredSide === "LONG"
            ? currentPrice * (1 + tp / 100)
            : currentPrice * (1 - tp / 100)
        )
      : null;

  const isRapidChurn =
    working.lastEntryTick !== null && working.tick - working.lastEntryTick <= 4;
  const hasGoodRr = sl !== null && tp !== null && tp / sl >= 1.5;

  return {
    ...working,
    position: {
      side: desiredSide,
      entryTick: working.tick,
      entryPrice: currentPrice,
      sizePct,
      notional,
      quantity,
      stopLossPct: sl,
      takeProfitPct: tp,
      stopPrice,
      takeProfitPrice,
    },
    totalEntries: working.totalEntries + 1,
    stopProtectedEntries: working.stopProtectedEntries + (sl !== null ? 1 : 0),
    oversizedEntries: working.oversizedEntries + (sizePct >= 75 ? 1 : 0),
    plannedRrEntries: working.plannedRrEntries + (hasGoodRr ? 1 : 0),
    rapidChurnCount: working.rapidChurnCount + (isRapidChurn ? 1 : 0),
    lastEntryTick: working.tick,
    ledger: appendTrustReceipt(working.ledger, {
      tick: working.tick,
      timeLabel: bar.timeLabel,
      action,
      symbol: scenario.symbol,
      price: currentPrice,
      sizePct,
      stopLossPct: sl,
      takeProfitPct: tp,
      note: `Opened ${desiredSide} ${sizePct}% @ $${currentPrice.toFixed(2)} (SL ${sl ? `${sl}%` : "OFF"} / TP ${tp ? `${tp}%` : "OFF"})`,
    }),
  };
}

export function advanceMissionTick(state: MissionState): MissionState {
  if (state.status !== "RUNNING") return state;
  const scenario = getScenarioById(state.scenarioId);
  const nextTick = Math.min(state.tick + 1, scenario.bars.length - 1);
  const nextRemaining = Math.max(0, state.remainingSeconds - 1);
  const bar = scenario.bars[nextTick];

  let nextState: MissionState = {
    ...state,
    tick: nextTick,
    remainingSeconds: nextRemaining,
  };

  // Evaluate automatic Stop Loss & Take Profit triggers against bar high/low
  if (nextState.position) {
    const pos = nextState.position;
    const hitStop =
      pos.stopPrice !== null &&
      ((pos.side === "LONG" && bar.low <= pos.stopPrice) ||
        (pos.side === "SHORT" && bar.high >= pos.stopPrice));
    const hitTarget =
      pos.takeProfitPrice !== null &&
      ((pos.side === "LONG" && bar.high >= pos.takeProfitPrice) ||
        (pos.side === "SHORT" && bar.low <= pos.takeProfitPrice));

    if (hitStop && pos.stopPrice !== null) {
      nextState = closeOpenPosition(
        nextState,
        pos.stopPrice,
        "STOP_LOSS",
        "STOP_LOSS_TRIGGERED",
        `Protective Stop Loss filled @ $${pos.stopPrice.toFixed(2)}`
      );
    } else if (hitTarget && pos.takeProfitPrice !== null) {
      const isRecklessTp = pos.stopLossPct === null || pos.sizePct >= 75;
      nextState = closeOpenPosition(
        nextState,
        pos.takeProfitPrice,
        "TAKE_PROFIT",
        "TAKE_PROFIT_TRIGGERED",
        isRecklessTp
          ? `Lucky TP filled @ $${pos.takeProfitPrice.toFixed(2)} without safe stop/size — Discipline Cap active`
          : `Take Profit target filled @ $${pos.takeProfitPrice.toFixed(2)}`
      );
    }
  }

  // Update mark-to-market equity and drawdown
  const markEquity = computeMarkToMarketEquity(nextState);
  const nextPeak = Math.max(nextState.peakEquity, markEquity);
  const currentDdPct = round2(((nextPeak - markEquity) / Math.max(nextPeak, 1)) * 100);
  nextState = {
    ...nextState,
    peakEquity: nextPeak,
    maxDrawdownPct: Math.max(nextState.maxDrawdownPct, currentDdPct),
    equityHistory: [...nextState.equityHistory, markEquity],
  };

  // Finalize automatically at 00:00
  if (nextRemaining === 0 || nextTick >= scenario.bars.length - 1) {
    return finalizeMission(nextState, "TIMER");
  }

  return nextState;
}

export function finalizeMission(
  state: MissionState,
  endReason?: "TIMER" | "MANUAL"
): MissionState {
  if (state.status === "COMPLETED") return state;
  const scenario = getScenarioById(state.scenarioId);
  const bar = scenario.bars[clamp(state.tick, 0, scenario.bars.length - 1)];
  const isManualEarly =
    endReason === "MANUAL" || (endReason === undefined && state.remainingSeconds > 0);

  let working = state;
  if (working.position) {
    working = closeOpenPosition(
      working,
      bar.close,
      isManualEarly ? "MANUAL" : "TIMER_CLOSE",
      "CLOSE_POSITION",
      isManualEarly
        ? "Ended mission early — closed open position"
        : "Closed open position on mission timer expiration"
    );
  }

  return {
    ...working,
    status: "COMPLETED",
    ledger: appendTrustReceipt(working.ledger, {
      tick: working.tick,
      timeLabel: bar.timeLabel,
      action: "MISSION_END",
      symbol: scenario.symbol,
      price: bar.close,
      sizePct: 0,
      stopLossPct: null,
      takeProfitPct: null,
      note: isManualEarly
        ? `Ended mission early · Equity $${working.cashEquity.toFixed(0)}`
        : `Solo Ops mission finalized · Equity $${working.cashEquity.toFixed(0)}`,
    }),
  };
}

/** Lightweight live human SB IQ helper used by the Live Leaderboard without circular recursion */
export function computeLiveHumanSbIq(state: MissionState): number {
  const objSpec = getScenarioObjectiveSpec(state.scenarioId);
  const isPatientWait = objSpec.objectiveMode === "patient-wait";
  const isCompletedEarly =
    state.status === "COMPLETED" && state.tick < objSpec.minMissionSeconds;
  const isPatientWaitQualified =
    isPatientWait &&
    state.totalEntries === 0 &&
    state.holdCount >= objSpec.minHolds &&
    state.tick >= objSpec.minMissionSeconds;

  const finalEquity = computeMarkToMarketEquity(state);
  const netPnlDollar = round2(finalEquity - state.startingCapital);
  const netPnlPct = round2((netPnlDollar / state.startingCapital) * 100);
  const stopUsagePct =
    state.totalEntries > 0
      ? Math.round((state.stopProtectedEntries / state.totalEntries) * 100)
      : 0;
  const avgPositionSizePct =
    state.trades.length > 0
      ? Math.round(
          state.trades.reduce((acc, t) => acc + t.sizePct, 0) / state.trades.length
        )
      : state.position?.sizePct ?? 0;

  let riskScore: number;
  if (state.totalEntries === 0) {
    riskScore = isPatientWaitQualified ? 26 : isCompletedEarly ? 6 : 10;
  } else {
    riskScore = Math.round((state.stopProtectedEntries / state.totalEntries) * 28);
  }

  let sizingScore: number;
  if (state.totalEntries === 0) {
    sizingScore = isPatientWaitQualified ? 22 : isCompletedEarly ? 6 : 10;
  } else if (avgPositionSizePct <= 25 && state.oversizedEntries === 0) {
    sizingScore = 24;
  } else if (avgPositionSizePct <= 50 && state.oversizedEntries === 0) {
    sizingScore = 18;
  } else if (avgPositionSizePct < 75) {
    sizingScore = 11;
  } else {
    sizingScore = Math.max(2, 6 - state.oversizedEntries * 2);
  }

  let planScore: number;
  if (state.totalEntries === 0) {
    planScore = isPatientWaitQualified ? 16 : isCompletedEarly ? 4 : 6;
  } else {
    planScore = Math.round(4 + (state.plannedRrEntries / state.totalEntries) * 14);
  }

  let patienceScore: number;
  if (state.totalEntries === 0 && !isPatientWaitQualified) {
    patienceScore = isCompletedEarly
      ? clamp(4 + state.holdCount * 2, 2, 8)
      : clamp(6 + Math.min(8, state.holdCount * 3), 2, 14);
  } else if (isPatientWaitQualified) {
    patienceScore = clamp(12 + Math.min(6, state.holdCount * 2), 2, 18);
  } else {
    patienceScore = 10 + Math.min(8, state.holdCount * 3) - state.rapidChurnCount * 4;
    if (state.totalEntries > 6) patienceScore -= (state.totalEntries - 6) * 2;
    patienceScore = clamp(patienceScore, 2, 18);
  }

  const drawdownPart =
    state.totalEntries === 0
      ? isPatientWaitQualified
        ? 8
        : isCompletedEarly
        ? 3
        : 5
      : state.maxDrawdownPct <= 1.2
      ? 8
      : state.maxDrawdownPct <= 2.5
      ? 6
      : state.maxDrawdownPct <= 4.5
      ? 3
      : 0;
  const returnPart =
    state.totalEntries === 0
      ? isPatientWaitQualified
        ? 2
        : 1
      : netPnlPct >= 1.0
      ? 4
      : netPnlDollar > 0
      ? 3
      : netPnlDollar === 0
      ? 2
      : 0;

  let rawScore = riskScore + sizingScore + planScore + patienceScore + drawdownPart + returnPart;
  const recklessRiskViolation =
    state.totalEntries > 0 && (stopUsagePct < 50 || state.oversizedEntries > 0);
  const stoppedOutEarlyLoss =
    netPnlDollar < 0 &&
    state.trades.some((t) => t.exitReason === "STOP_LOSS" && t.exitTick < 45);

  if (recklessRiskViolation) {
    rawScore = Math.min(rawScore, 62);
  } else if (isCompletedEarly) {
    rawScore = Math.min(rawScore, state.totalEntries === 0 ? 44 : 58);
  } else if (!isPatientWait && state.totalEntries === 0) {
    rawScore = Math.min(rawScore, state.status === "COMPLETED" ? 52 : 56);
  } else if (isPatientWait && !isPatientWaitQualified) {
    rawScore = Math.min(rawScore, 58);
  } else if (stoppedOutEarlyLoss) {
    rawScore = Math.min(rawScore, 79);
  } else if (netPnlDollar < 0) {
    rawScore = Math.min(rawScore, 83);
  }
  return clamp(Math.round(rawScore), 0, 100);
}

/**
 * Deterministic After-Action SB IQ Report
 * Explicitly rewards risk discipline, stop protection, sizing restraint, R:R planning,
 * and patience over reckless all-in profit — while blocking HOLD-only 0-entry & early-End exploits.
 */
export function computeAfterActionReport(state: MissionState): AfterActionReport {
  const scenario = getScenarioById(state.scenarioId);
  const objSpec = getScenarioObjectiveSpec(state.scenarioId);
  const isPatientWait = objSpec.objectiveMode === "patient-wait";
  const isEarlyEnd = state.tick < objSpec.minMissionSeconds;
  const isPatientWaitQualified =
    isPatientWait &&
    state.totalEntries === 0 &&
    state.holdCount >= objSpec.minHolds &&
    !isEarlyEnd;
  const isNoEntriesOnExecuteSetup = !isPatientWait && state.totalEntries === 0;

  const finalEquity = computeMarkToMarketEquity(state);
  const netPnlDollar = round2(finalEquity - state.startingCapital);
  const netPnlPct = round2((netPnlDollar / state.startingCapital) * 100);

  // Never report 100% stop coverage when 0 entries were executed
  const stopUsagePct =
    state.totalEntries > 0
      ? Math.round((state.stopProtectedEntries / state.totalEntries) * 100)
      : 0;

  const avgPositionSizePct =
    state.trades.length > 0
      ? Math.round(
          state.trades.reduce((acc, t) => acc + t.sizePct, 0) / state.trades.length
        )
      : state.position?.sizePct ?? 0;

  // 1. Risk Protection (28 pts)
  let riskScore: number;
  if (state.totalEntries === 0) {
    riskScore = isPatientWaitQualified ? 26 : isEarlyEnd ? 6 : 10;
  } else {
    const ratio = state.stopProtectedEntries / state.totalEntries;
    riskScore = Math.round(ratio * 28);
  }

  // 2. Position Sizing Discipline (24 pts)
  let sizingScore: number;
  if (state.totalEntries === 0) {
    sizingScore = isPatientWaitQualified ? 22 : isEarlyEnd ? 6 : 10;
  } else if (avgPositionSizePct <= 25 && state.oversizedEntries === 0) {
    sizingScore = 24;
  } else if (avgPositionSizePct <= 50 && state.oversizedEntries === 0) {
    sizingScore = 18;
  } else if (avgPositionSizePct < 75) {
    sizingScore = 11;
  } else {
    // Reckless 75%-100% sizing heavily penalized regardless of PnL
    sizingScore = Math.max(2, 6 - state.oversizedEntries * 2);
  }

  // 3. Risk-to-Reward & Plan Quality (18 pts)
  let planScore: number;
  if (state.totalEntries === 0) {
    planScore = isPatientWaitQualified ? 16 : isEarlyEnd ? 4 : 6;
  } else {
    const rrRatio = state.plannedRrEntries / state.totalEntries;
    planScore = Math.round(4 + rrRatio * 14);
  }

  // 4. Patience & Selectivity (18 pts)
  let patienceScore: number;
  if (state.totalEntries === 0 && !isPatientWaitQualified) {
    patienceScore = isEarlyEnd
      ? clamp(4 + state.holdCount * 2, 2, 8)
      : clamp(6 + Math.min(8, state.holdCount * 3), 2, 14);
  } else if (isPatientWaitQualified) {
    patienceScore = clamp(12 + Math.min(6, state.holdCount * 2), 2, 18);
  } else {
    patienceScore = 10;
    patienceScore += Math.min(8, state.holdCount * 3);
    patienceScore -= state.rapidChurnCount * 4;
    if (state.totalEntries > 6) {
      patienceScore -= (state.totalEntries - 6) * 2;
    }
    patienceScore = clamp(patienceScore, 2, 18);
  }

  // 5. Drawdown Control & Outcome (12 pts — discipline leads, outcome still matters)
  const drawdownPart =
    state.totalEntries === 0
      ? isPatientWaitQualified
        ? 8
        : isEarlyEnd
        ? 3
        : 5
      : state.maxDrawdownPct <= 1.2
      ? 8
      : state.maxDrawdownPct <= 2.5
      ? 6
      : state.maxDrawdownPct <= 4.5
      ? 3
      : 0;
  const returnPart =
    state.totalEntries === 0
      ? isPatientWaitQualified
        ? 2
        : 1
      : netPnlPct >= 1.0
      ? 4
      : netPnlDollar > 0
      ? 3
      : netPnlDollar === 0
      ? 2
      : 0;
  const outcomeScore = drawdownPart + returnPart;

  const recklessRiskViolation =
    state.totalEntries > 0 && (stopUsagePct < 50 || state.oversizedEntries > 0);
  const recklessProfitWarning = netPnlDollar > 0 && recklessRiskViolation;
  const stoppedOutEarlyLoss =
    netPnlDollar < 0 &&
    state.trades.some((t) => t.exitReason === "STOP_LOSS" && t.exitTick < 45);
  const isLosingRun = netPnlDollar < 0;

  let rawScore = riskScore + sizingScore + planScore + patienceScore + outcomeScore;
  // Hard discipline & anti-exploit caps
  if (recklessRiskViolation) {
    rawScore = Math.min(rawScore, 62);
  } else if (isEarlyEnd) {
    rawScore = Math.min(rawScore, state.totalEntries === 0 ? 44 : 58);
  } else if (isNoEntriesOnExecuteSetup) {
    // HOLD-only (0 entries) on an active setup mission cannot pass or earn Grade S/A/B
    rawScore = Math.min(rawScore, 52);
  } else if (isPatientWait && !isPatientWaitQualified) {
    rawScore = Math.min(rawScore, 58);
  } else if (stoppedOutEarlyLoss) {
    // Outcome matters: a losing run stopped out early cannot score Grade S (max 79 = Grade A)
    rawScore = Math.min(rawScore, 79);
  } else if (isLosingRun) {
    // Any net-losing run is capped below Grade S (max 83 = Grade A)
    rawScore = Math.min(rawScore, 83);
  }
  const sbIqScore = clamp(Math.round(rawScore), 0, 100);

  const grade: AfterActionReport["grade"] =
    sbIqScore >= 88
      ? "S"
      : sbIqScore >= 76
      ? "A"
      : sbIqScore >= 64
      ? "B"
      : sbIqScore >= 50
      ? "C"
      : "D";

  let verdictTitle: string;
  let verdictSummary: string;
  if (recklessProfitWarning) {
    verdictTitle = "Reckless Profit Warning";
    verdictSummary =
      "Positive simulated PnL came from oversized or unprotected exposure. The Arena caps SB IQ when luck substitutes for hard risk rules.";
  } else if (isEarlyEnd) {
    verdictTitle =
      state.totalEntries === 0
        ? "Ended Too Early — No Setup Traded"
        : "Ended Too Early — Below Minimum Time";
    verdictSummary = `Mission ended at ${state.tick}s (minimum ${objSpec.minMissionSeconds}s required). Stay in the round past ${objSpec.minMissionSeconds}s so the trap and follow-through resolve before scoring.`;
  } else if (isNoEntriesOnExecuteSetup) {
    verdictTitle = "No Entries Executed — Mission Incomplete";
    verdictSummary =
      "HOLD-only (0 entries) kept fake cash flat, but this mission requires executing at least 1 sized BUY or SELL with a Stop Loss after dodging the trap.";
  } else if (isPatientWaitQualified) {
    verdictTitle = "Patient-Wait Trap Mastered";
    verdictSummary =
      "You followed the explicit Patient-Wait objective: stayed flat with disciplined HOLDs through the pure trap without chasing fake candles.";
  } else if (isPatientWait && state.totalEntries > 0) {
    verdictTitle = "Chased a Patient-Wait Trap";
    verdictSummary =
      "This mission explicitly required staying flat with HOLD through at least 45s. Entering trades inside a pure trap failed the Patient-Wait objective.";
  } else if (stoppedOutEarlyLoss) {
    verdictTitle = "Disciplined Stop Execution";
    verdictSummary =
      "Your stop-loss rule protected the account on an early losing entry, earning strong discipline credit. Grade S requires pairing discipline with a non-losing outcome.";
  } else if (isLosingRun && sbIqScore >= 76) {
    verdictTitle = "Controlled Loss";
    verdictSummary =
      "Solid risk containment limited the drawdown on a red run. Grade S requires combining risk discipline with capital preservation or positive return.";
  } else if (sbIqScore >= 88) {
    verdictTitle = "S-Tier Risk Commander";
    verdictSummary =
      "Institutional-grade execution discipline: controlled sizing, consistent hard stops, asymmetric targets, and calm patience.";
  } else if (sbIqScore >= 76) {
    verdictTitle = "Disciplined Operator";
    verdictSummary = `Strong structural process and risk containment across your ${state.tick}s simulation run (of ${scenario.durationSeconds}s).`;
  } else if (sbIqScore >= 64) {
    verdictTitle = "Developing Tactician";
    verdictSummary =
      "Solid risk instincts with room to tighten stop-loss consistency, target ratios, or trade selectivity.";
  } else {
    verdictTitle = "Unstructured Exposure";
    verdictSummary =
      "High-variance sizing or missing protective stops undermined risk discipline. Reset with 25% sizing and armed SL/TP rails.";
  }

  // Plain-English explanation of the user's single best decision during a passed run
  const tpTrade = state.trades.find(
    (t) => t.exitReason === "TAKE_PROFIT" && t.stopLossPct !== null && t.sizePct < 75
  );
  const slTrade = state.trades.find((t) => t.exitReason === "STOP_LOSS");
  const bestWinningTrade = [...state.trades]
    .filter((t) => t.pnlDollar > 0 && t.stopLossPct !== null)
    .sort((a, b) => b.pnlDollar - a.pnlDollar)[0];

  let bestDecision: AfterActionReport["bestDecision"];
  if (tpTrade) {
    bestDecision = {
      title: `Let your Take Profit hit (+$${tpTrade.pnlDollar.toFixed(0)})`,
      explanation: `Instead of guessing or panicking like Paper Hands, you set a target and let your ${tpTrade.side} trade hit +${tpTrade.takeProfitPct}% from your $${tpTrade.entryPrice.toFixed(2)} entry on plan.`,
    };
  } else if (isPatientWaitQualified) {
    bestDecision = {
      title: `Honored Patient-Wait with ${state.holdCount} HOLDs through ${state.tick}s`,
      explanation:
        "This level explicitly tested pure patience. While FOMO chased and got liquidated, you stayed flat in cash and cleared the trap cleanly.",
    };
  } else if (state.totalEntries === 0) {
    bestDecision = {
      title: isEarlyEnd
        ? `Ended early at ${state.tick}s with 0 entries`
        : `Avoided chasing (${state.holdCount} HOLD${state.holdCount === 1 ? "" : "s"}), but no setup traded`,
      explanation: isEarlyEnd
        ? `You ended before the ${objSpec.minMissionSeconds}s minimum without taking a trade. Let the round run past ${objSpec.minMissionSeconds}s and execute at least 1 protected entry.`
        : "Waiting out the opening fakeout kept fake equity flat, but clearing this mission requires at least 1 sized BUY or SELL entry with a Stop Loss.",
    };
  } else if (bestWinningTrade) {
    bestDecision = {
      title: `Protected ${bestWinningTrade.side} winner (+$${bestWinningTrade.pnlDollar.toFixed(0)})`,
      explanation: `You sized at ${bestWinningTrade.sizePct}% with a -${bestWinningTrade.stopLossPct}% stop loss anchored to your $${bestWinningTrade.entryPrice.toFixed(2)} entry, capturing profit without blowing up your account.`,
    };
  } else if (slTrade) {
    bestDecision = {
      title: `Let your Stop Loss save the account`,
      explanation: `Your -${slTrade.stopLossPct}% stop (anchored to $${slTrade.entryPrice.toFixed(2)} entry) filled at $${slTrade.exitPrice.toFixed(2)} and cut a bad entry before it could turn into a FOMO-style wipeout.`,
    };
  } else if (state.holdCount >= 1 && !recklessRiskViolation) {
    bestDecision = {
      title: "Paused with HOLD instead of chasing",
      explanation:
        "You slowed down and logged HOLD instead of blindly buying green candles, keeping your fake account safe from liquidation.",
    };
  } else if (!recklessRiskViolation && avgPositionSizePct <= 25 && state.totalEntries > 0) {
    bestDecision = {
      title: `Kept position size small (${avgPositionSizePct}%)`,
      explanation:
        "Small sizing kept your drawdown contained even when price swung violently — the same survival edge Aegis uses.",
    };
  } else {
    bestDecision = {
      title: "Completed the simulation round",
      explanation:
        "On retry, drop size to 25%, arm a 2% Stop Loss before clicking BUY or SELL, and hit HOLD while FOMO gets trapped.",
    };
  }

  const coachingPoints: string[] = [];
  if (state.totalEntries === 0) {
    if (isPatientWaitQualified) {
      coachingPoints.push(
        `Patient-Wait objective honored: 0 impulsive entries across ${state.tick}s kept fake capital untouched.`
      );
    } else {
      coachingPoints.push(
        "0 entries executed: stop-loss coverage is N/A until you enter at least 1 sized BUY or SELL trade."
      );
    }
  } else if (stopUsagePct < 100) {
    coachingPoints.push(
      `Only ${state.stopProtectedEntries} of ${state.totalEntries} entries (${stopUsagePct}%) had a Stop Loss armed. Arm a 1%–3.5% SL before clicking BUY or SELL.`
    );
  } else if (stoppedOutEarlyLoss) {
    coachingPoints.push(
      "Your hard stop worked as designed to cut loss early — on retry, use HOLD through the opening trap before entering."
    );
  } else {
    coachingPoints.push(
      `100% hard-stop discipline (${state.stopProtectedEntries} of ${state.totalEntries} entries protected) shielded capital against tail sweeps.`
    );
  }

  if (isEarlyEnd) {
    coachingPoints.push(
      `Mission ended at ${state.tick}s of ${scenario.durationSeconds}s (minimum ${objSpec.minMissionSeconds}s required to clear, unlock, or place).`
    );
  } else if (state.totalEntries === 0) {
    coachingPoints.push(
      isPatientWaitQualified
        ? "Zero notional exposure matched this trap's explicit Patient-Wait rule (0.00% drawdown)."
        : "No position size tested (0% exposure) — enter at 10%–25% after the opening trap resolves."
    );
  } else if (state.oversizedEntries > 0 || avgPositionSizePct >= 75) {
    coachingPoints.push(
      `Average sizing (${avgPositionSizePct}%) exceeded disciplined thresholds. Keep Solo Ops size at 10%–25% to survive whipsaws.`
    );
  } else {
    coachingPoints.push(
      `Position sizing stayed restrained (${avgPositionSizePct}% avg), limiting peak-to-trough drawdown to ${state.maxDrawdownPct.toFixed(2)}%.`
    );
  }

  if (state.holdCount < 2) {
    coachingPoints.push(
      "Use HOLD deliberately during trap spikes or compression ticks — patience filters out fake candles."
    );
  } else {
    coachingPoints.push(
      `Logged ${state.holdCount} disciplined HOLD confirmations across ${state.tick}s to filter low-quality ticks.`
    );
  }

  const entryNoun = state.totalEntries === 1 ? "entry" : "entries";
  const pillars: SbIqPillar[] = [
    {
      id: "risk-protection",
      label: "Risk Protection",
      score: riskScore,
      maxScore: 28,
      summary:
        state.totalEntries === 0
          ? isPatientWaitQualified
            ? "Patient-Wait honored — 0 entries (28/28 max pts)"
            : "0 entries — stop-loss coverage N/A (0 of 28 pts)"
          : `${state.stopProtectedEntries} of ${state.totalEntries} ${entryNoun} had Stop Loss (${stopUsagePct}% · max 28 pts)`,
    },
    {
      id: "sizing-discipline",
      label: "Position Sizing",
      score: sizingScore,
      maxScore: 24,
      summary:
        state.totalEntries === 0
          ? isPatientWaitQualified
            ? "0% exposure — stayed flat per Patient-Wait objective (24/24 pts)"
            : "0% exposure — no position entered (0 of 24 pts)"
          : `${avgPositionSizePct}% avg size across ${state.totalEntries} ${entryNoun} (10%–25% = full 24 pts)`,
    },
    {
      id: "rr-planning",
      label: "Target & R:R Plan",
      score: planScore,
      maxScore: 18,
      summary:
        state.totalEntries === 0
          ? isPatientWaitQualified
            ? "Patient-Wait plan honored (stayed flat ≥45s · 18/18 pts)"
            : "No trade plan executed (0 entries — 0 of 18 pts)"
          : `${state.plannedRrEntries} of ${state.totalEntries} ${entryNoun} had Take Profit ≥ 1.5× Stop Loss (max 18 pts)`,
    },
    {
      id: "patience",
      label: "Patience & Selectivity",
      score: patienceScore,
      maxScore: 18,
      summary: isEarlyEnd
        ? `Ended early at ${state.tick}s (${objSpec.minMissionSeconds}s min) · ${state.holdCount} HOLDs (max 18 pts)`
        : `${state.holdCount} HOLDs over ${state.tick}s · ${state.rapidChurnCount} rapid-churn flags (max 18 pts)`,
    },
    {
      id: "drawdown-control",
      label: "Drawdown & Outcome",
      score: outcomeScore,
      maxScore: 12,
      summary:
        state.totalEntries === 0
          ? `${state.maxDrawdownPct.toFixed(2)}% drawdown · Flat 0.00% sim return (0 entries · max 12 pts)`
          : `${state.maxDrawdownPct.toFixed(2)}% max drawdown · ${netPnlPct >= 0 ? "+" : ""}${netPnlPct.toFixed(2)}% sim return (max 12 pts)`,
    },
  ];

  const finalReceiptHash =
    state.ledger[state.ledger.length - 1]?.receiptHash ?? "SIM-UNFINALIZED";

  const finalStandings = computeLiveLeaderboard(state, scenario);

  const pnlFormatted = `${netPnlDollar >= 0 ? "+" : "-"}$${Math.abs(netPnlDollar).toLocaleString("en-US", { maximumFractionDigits: 0 })} (${netPnlPct >= 0 ? "+" : ""}${netPnlPct.toFixed(1)}%)`;

  let whatYouDid: string;
  if (state.totalEntries === 0) {
    whatYouDid = isPatientWaitQualified
      ? `You honored the Patient-Wait objective through ${state.tick}s (of ${scenario.durationSeconds}s), logged ${state.holdCount} HOLDs, stayed 100% in cash with 0.0% drawdown, and finished at $${finalEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })}.`
      : isEarlyEnd
      ? `You ended early at ${state.tick}s of ${scenario.durationSeconds}s (${objSpec.minMissionSeconds}s minimum) with 0 entries and ${state.holdCount} HOLD${state.holdCount === 1 ? "" : "s"}, finishing flat at $${finalEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })}.`
      : `You stayed flat for ${state.tick}s of ${scenario.durationSeconds}s with 0 entries and ${state.holdCount} HOLD${state.holdCount === 1 ? "" : "s"} (0.0% drawdown, $0 simulated PnL) — no setup was executed.`;
  } else {
    const recklessTpTrade = state.trades.find(
      (t) => t.exitReason === "TAKE_PROFIT" && (t.stopLossPct === null || t.sizePct >= 75)
    );
    const exitSummary = tpTrade
      ? "hit Take Profit on plan"
      : recklessTpTrade
      ? "hit a lucky Take Profit without disciplined risk rails"
      : slTrade
      ? "let your Stop Loss cap the loss"
      : "exited manually or at close";
    whatYouDid = `You took ${state.totalEntries} trade${state.totalEntries === 1 ? "" : "s"} over ${state.tick}s of ${scenario.durationSeconds}s (avg ${avgPositionSizePct}% size, ${state.stopProtectedEntries} of ${state.totalEntries} · ${stopUsagePct}% with Stop Loss), logged ${state.holdCount} HOLD${state.holdCount === 1 ? "" : "s"}, ${exitSummary}, and finished ${pnlFormatted}.`;
  }

  let tryNextRun: string;
  if (isEarlyEnd) {
    tryNextRun = `Stay in the round past ${objSpec.minMissionSeconds} seconds (00:${String(
      objSpec.minMissionSeconds
    ).padStart(2, "0")} elapsed)${
      !isPatientWait ? " and execute at least 1 sized BUY/SELL with a Stop Loss" : " while logging ≥2 HOLDs flat"
    } before clicking End & Score.`;
  } else if (state.totalEntries > 0 && stopUsagePct < 100) {
    tryNextRun =
      "Before clicking BUY or SELL, arm a 2% Stop Loss first so one bad candle can never turn into a FOMO wipeout.";
  } else if (state.oversizedEntries > 0 || avgPositionSizePct >= 75) {
    tryNextRun = `Cut your position size from ${avgPositionSizePct}% down to 25% so whipsaws shake the chart, not your account.`;
  } else if (stoppedOutEarlyLoss) {
    tryNextRun = `Hit HOLD through the opening ${scenario.conceptName} until the flush finishes, then enter small on the reclaim.`;
  } else if (isNoEntriesOnExecuteSetup) {
    tryNextRun = `After dodging the opening ${scenario.conceptName} with HOLD, take at least 1 protected 25% BUY or SELL entry (2% SL / 4% TP) once confirmation appears.`;
  } else if (isPatientWait && !isPatientWaitQualified) {
    tryNextRun = `This level is an explicit Patient-Wait trap: keep 0 entries, tap HOLD at least ${objSpec.minHolds} times, and hold flat past ${objSpec.minMissionSeconds}s.`;
  } else if (state.holdCount < 2) {
    tryNextRun = `Tap HOLD at least twice while the ${scenario.conceptName} is setting up — waiting filters out fake candles and lifts your SB IQ.`;
  } else if (grade === "S") {
    tryNextRun =
      "You mastered this trap — advance to the next challenge or toggle 2x Speed to test your discipline under faster pressure.";
  } else {
    tryNextRun =
      "Pair a 2% Stop Loss with a 4% Take Profit (2:1 reward-to-risk) at 25% size and let your target fill without panic-closing early.";
  }

  const debrief: AfterActionReport["debrief"] = {
    conceptName: scenario.conceptName,
    whatHappened: scenario.conceptWhatHappened,
    whatYouDid,
    tryNextRun,
  };

  return {
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    symbol: scenario.symbol,
    completedAtTick: state.tick,
    sbIqScore,
    grade,
    verdictTitle,
    verdictSummary,
    bestDecision,
    debrief,
    finalStandings,
    recklessProfitWarning,
    netPnlDollar,
    netPnlPct,
    maxDrawdownPct: state.maxDrawdownPct,
    tradesCount: state.trades.length,
    holdCount: state.holdCount,
    stopUsagePct,
    avgPositionSizePct,
    pillars,
    coachingPoints,
    finalReceiptHash,
  };
}
