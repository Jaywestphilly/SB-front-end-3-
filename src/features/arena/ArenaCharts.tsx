import React from "react";
import type {
  ArenaScenario,
  MissionTradeRecord,
  OpenPosition,
  SimulatedAgentStation,
} from "./arenaSimulationEngine";

interface SoloOpsChartProps {
  scenario: ArenaScenario;
  tick: number;
  position: OpenPosition | null;
  trades: MissionTradeRecord[];
  previewStopLossPct: number | null;
  previewTakeProfitPct: number | null;
}

export const SoloOpsChart: React.FC<SoloOpsChartProps> = ({
  scenario,
  tick,
  position,
  trades,
  previewStopLossPct,
  previewTakeProfitPct,
}) => {
  const safeTick = Math.max(0, Math.min(tick, scenario.bars.length - 1));
  const visibleCount = Math.max(18, Math.min(safeTick + 1, scenario.bars.length));
  const visibleBars = scenario.bars.slice(0, visibleCount);
  const currentBar = scenario.bars[safeTick];
  const prevBar = scenario.bars[Math.max(0, safeTick - 1)];
  const sessionDeltaPct =
    ((currentBar.close - scenario.basePrice) / scenario.basePrice) * 100;
  const barDeltaPct =
    prevBar.close > 0 ? ((currentBar.close - prevBar.close) / prevBar.close) * 100 : 0;

  // Compute chart price bounds including any active SL/TP rails
  let minPrice = Infinity;
  let maxPrice = -Infinity;
  for (const b of visibleBars) {
    if (b.low < minPrice) minPrice = b.low;
    if (b.high > maxPrice) maxPrice = b.high;
  }

  const activeStopPrice =
    position?.stopPrice ??
    (previewStopLossPct !== null
      ? Number((currentBar.close * (1 - previewStopLossPct / 100)).toFixed(2))
      : null);
  const activeTargetPrice =
    position?.takeProfitPrice ??
    (previewTakeProfitPct !== null
      ? Number((currentBar.close * (1 + previewTakeProfitPct / 100)).toFixed(2))
      : null);

  if (position) {
    minPrice = Math.min(minPrice, position.entryPrice);
    maxPrice = Math.max(maxPrice, position.entryPrice);
    if (position.stopPrice !== null) {
      minPrice = Math.min(minPrice, position.stopPrice);
      maxPrice = Math.max(maxPrice, position.stopPrice);
    }
    if (position.takeProfitPrice !== null) {
      minPrice = Math.min(minPrice, position.takeProfitPrice);
      maxPrice = Math.max(maxPrice, position.takeProfitPrice);
    }
  } else {
    if (activeStopPrice !== null) minPrice = Math.min(minPrice, activeStopPrice);
    if (activeTargetPrice !== null) maxPrice = Math.max(maxPrice, activeTargetPrice);
  }

  const rawRange = Math.max(maxPrice - minPrice, currentBar.close * 0.015);
  const padY = rawRange * 0.14;
  const yMin = minPrice - padY;
  const yMax = maxPrice + padY;

  const width = 760;
  const height = 290;
  const marginLeft = 14;
  const marginRight = 74;
  const marginTop = 18;
  const marginBottom = 26;
  const plotW = width - marginLeft - marginRight;
  const plotH = height - marginTop - marginBottom;

  // Always scale X across full 90-second mission horizon (or visible slice if small) so ticks advance smoothly left-to-right
  const totalSlots = Math.max(scenario.bars.length - 1, 1);
  const toX = (t: number) => marginLeft + (t / totalSlots) * plotW;
  const toY = (price: number) =>
    marginTop + ((yMax - price) / Math.max(yMax - yMin, 0.01)) * plotH;

  const activeBars = scenario.bars.slice(0, safeTick + 1);
  const priceLinePoints = activeBars
    .map((b) => `${toX(b.tick).toFixed(1)},${toY(b.close).toFixed(1)}`)
    .join(" ");
  const emaLinePoints = activeBars
    .map((b) => `${toX(b.tick).toFixed(1)},${toY(b.ema).toFixed(1)}`)
    .join(" ");

  const areaPath =
    activeBars.length > 1
      ? `M ${toX(activeBars[0].tick).toFixed(1)},${(marginTop + plotH).toFixed(1)} ` +
        activeBars
          .map((b) => `L ${toX(b.tick).toFixed(1)},${toY(b.close).toFixed(1)}`)
          .join(" ") +
        ` L ${toX(activeBars[activeBars.length - 1].tick).toFixed(1)},${(
          marginTop + plotH
        ).toFixed(1)} Z`
      : "";

  const gridLevels = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const price = yMax - ratio * (yMax - yMin);
    return { y: marginTop + ratio * plotH, price };
  });

  const latestCatalyst = [...activeBars]
    .reverse()
    .find((b) => Boolean(b.catalyst))?.catalyst;

  return (
    <div className="space-y-2.5">
      {/* Header Row: Unboxed crisp tabular metadata */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5 border-b border-cyan-400/15 pb-2.5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[11px] font-mono font-bold uppercase tracking-[0.16em] text-[#00f5d4]">
            SIMULATION · {scenario.symbol}
          </span>
          <span className="text-2xl sm:text-3xl font-mono font-bold tabular-nums text-white tracking-tight">
            ${currentBar.close.toFixed(2)}
          </span>
          <span
            className={`text-sm font-mono font-semibold tabular-nums ${
              sessionDeltaPct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
            }`}
          >
            {sessionDeltaPct >= 0 ? "+" : ""}
            {sessionDeltaPct.toFixed(2)}%
          </span>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            Tick {barDeltaPct >= 0 ? "+" : ""}
            {barDeltaPct.toFixed(2)}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-300">
          <span>Regime: <strong className="text-sky-300">{currentBar.regime}</strong></span>
          <span className="text-slate-600">·</span>
          <span className="tabular-nums">{currentBar.timeLabel} / T+01:30</span>
          {latestCatalyst && (
            <>
              <span className="text-slate-600">·</span>
              <span className="text-[#d49a6a]">{latestCatalyst}</span>
            </>
          )}
        </div>
      </div>

      {/* Crystal SVG Chart Surface */}
      <div className="relative w-full overflow-hidden rounded-lg border border-cyan-400/20 bg-[#030711]/90">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block w-full h-[225px] sm:h-[265px] lg:h-[290px]"
          role="img"
          aria-label={`Simulated Solo Ops price chart for ${scenario.symbol}`}
        >
          <defs>
            <linearGradient id="sbArenaPriceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00f5d4" stopOpacity="0.22" />
              <stop offset="70%" stopColor="#2563eb" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#030711" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Horizontal Price Grid */}
          {gridLevels.map((lvl, idx) => (
            <g key={idx}>
              <line
                x1={marginLeft}
                x2={width - marginRight}
                y1={lvl.y}
                y2={lvl.y}
                stroke="rgba(148, 163, 184, 0.12)"
                strokeWidth="1"
              />
              <text
                x={width - marginRight + 8}
                y={lvl.y + 4}
                fill="#8fb2c9"
                fontSize="10.5"
                fontFamily="monospace"
              >
                {lvl.price.toFixed(2)}
              </text>
            </g>
          ))}

          {/* Time axis markers */}
          {[0, 30, 60, 90].map((t) => (
            <g key={t}>
              <line
                x1={toX(t)}
                x2={toX(t)}
                y1={marginTop}
                y2={marginTop + plotH}
                stroke="rgba(148, 163, 184, 0.08)"
                strokeDasharray="2 4"
              />
              <text
                x={toX(t)}
                y={height - 8}
                textAnchor={t === 0 ? "start" : t === 90 ? "end" : "middle"}
                fill="#7b96ad"
                fontSize="10"
                fontFamily="monospace"
              >
                {t === 0 ? "00s" : `${t}s`}
              </text>
            </g>
          ))}

          {/* Shaded crystal area under elapsed price */}
          {areaPath && <path d={areaPath} fill="url(#sbArenaPriceFill)" />}

          {/* Candlesticks for elapsed bars */}
          {activeBars.map((b) => {
            const cx = toX(b.tick);
            const isUp = b.close >= b.open;
            const yHigh = toY(b.high);
            const yLow = toY(b.low);
            const yOpen = toY(b.open);
            const yClose = toY(b.close);
            const bodyTop = Math.min(yOpen, yClose);
            const bodyH = Math.max(1.8, Math.abs(yClose - yOpen));
            const color = isUp ? "#00f5d4" : "#f43f5e";
            return (
              <g key={b.tick} opacity={b.tick === safeTick ? 1 : 0.72}>
                <line
                  x1={cx}
                  x2={cx}
                  y1={yHigh}
                  y2={yLow}
                  stroke={color}
                  strokeWidth="1.2"
                />
                <rect
                  x={cx - 2.3}
                  y={bodyTop}
                  width={4.6}
                  height={bodyH}
                  fill={color}
                  rx="0.6"
                />
              </g>
            );
          })}

          {/* EMA Sapphire Line */}
          {activeBars.length > 1 && (
            <polyline
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.6"
              strokeOpacity="0.82"
              points={emaLinePoints}
            />
          )}

          {/* Crisp Price Line */}
          {activeBars.length > 1 && (
            <polyline
              fill="none"
              stroke="#00f5d4"
              strokeWidth="2.1"
              points={priceLinePoints}
            />
          )}

          {/* Armed / Active Take Profit Rail */}
          {activeTargetPrice !== null && (
            <g>
              <line
                x1={marginLeft}
                x2={width - marginRight}
                y1={toY(activeTargetPrice)}
                y2={toY(activeTargetPrice)}
                stroke="#00f5d4"
                strokeWidth={position ? "1.6" : "1.1"}
                strokeDasharray={position ? "6 4" : "3 5"}
                strokeOpacity={position ? "0.95" : "0.5"}
              />
              <rect
                x={width - marginRight + 3}
                y={toY(activeTargetPrice) - 9}
                width={68}
                height={18}
                rx={3}
                fill="#042622"
                stroke="#00f5d4"
                strokeWidth="0.8"
              />
              <text
                x={width - marginRight + 7}
                y={toY(activeTargetPrice) + 3.5}
                fill="#00f5d4"
                fontSize="9.5"
                fontFamily="monospace"
                fontWeight="bold"
              >
                TP {activeTargetPrice.toFixed(1)}
              </text>
            </g>
          )}

          {/* Armed / Active Stop Loss Rail */}
          {activeStopPrice !== null && (
            <g>
              <line
                x1={marginLeft}
                x2={width - marginRight}
                y1={toY(activeStopPrice)}
                y2={toY(activeStopPrice)}
                stroke="#f43f5e"
                strokeWidth={position ? "1.6" : "1.1"}
                strokeDasharray={position ? "6 4" : "3 5"}
                strokeOpacity={position ? "0.95" : "0.55"}
              />
              <rect
                x={width - marginRight + 3}
                y={toY(activeStopPrice) - 9}
                width={68}
                height={18}
                rx={3}
                fill="#2b0a14"
                stroke="#f43f5e"
                strokeWidth="0.8"
              />
              <text
                x={width - marginRight + 7}
                y={toY(activeStopPrice) + 3.5}
                fill="#fda4af"
                fontSize="9.5"
                fontFamily="monospace"
                fontWeight="bold"
              >
                SL {activeStopPrice.toFixed(1)}
              </text>
            </g>
          )}

          {/* Open Position Entry Rail */}
          {position && (
            <g>
              <line
                x1={marginLeft}
                x2={width - marginRight}
                y1={toY(position.entryPrice)}
                y2={toY(position.entryPrice)}
                stroke="#ffffff"
                strokeWidth="1.4"
                strokeDasharray="4 3"
              />
              <rect
                x={marginLeft + 6}
                y={toY(position.entryPrice) - 18}
                width={126}
                height={16}
                rx={2}
                fill="rgba(7, 14, 27, 0.9)"
                stroke="rgba(255,255,255,0.45)"
                strokeWidth="0.8"
              />
              <text
                x={marginLeft + 11}
                y={toY(position.entryPrice) - 7}
                fill="#ffffff"
                fontSize="9.5"
                fontFamily="monospace"
                fontWeight="bold"
              >
                {position.side} ENTRY ${position.entryPrice.toFixed(2)}
              </text>
            </g>
          )}

          {/* Closed Trade Markers */}
          {trades.map((tr) => (
            <g key={tr.id}>
              <circle
                cx={toX(tr.entryTick)}
                cy={toY(tr.entryPrice)}
                r="3.8"
                fill={tr.side === "LONG" ? "#00f5d4" : "#f43f5e"}
                stroke="#030711"
                strokeWidth="1.2"
              />
              <circle
                cx={toX(tr.exitTick)}
                cy={toY(tr.exitPrice)}
                r="3.8"
                fill="#ffffff"
                stroke={tr.pnlDollar >= 0 ? "#00f5d4" : "#f43f5e"}
                strokeWidth="1.6"
              />
            </g>
          ))}

          {/* Live Current Tick Beacon (static crisp ring, zero pulse noise) */}
          <circle
            cx={toX(currentBar.tick)}
            cy={toY(currentBar.close)}
            r="6.5"
            fill="rgba(0, 245, 212, 0.22)"
          />
          <circle
            cx={toX(currentBar.tick)}
            cy={toY(currentBar.close)}
            r="3.5"
            fill="#ffffff"
            stroke="#00f5d4"
            strokeWidth="1.8"
          />
        </svg>
      </div>

      {/* Clean Legend Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 text-slate-200">
            <span className="inline-block h-2 w-2 bg-[#00f5d4]" />
            Simulated Price
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-300">
            <span className="inline-block h-0.5 w-3 bg-[#38bdf8]" />
            EMA-9
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-300">
            <span className="inline-block h-0.5 w-3 border-t border-dashed border-rose-400" />
            Stop Loss Rail
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#00f5d4]">
            <span className="inline-block h-0.5 w-3 border-t border-dashed border-[#00f5d4]" />
            Take Profit Rail
          </span>
        </div>
        <span className="text-slate-500">
          Deterministic Synthetic Series · Not Live Market Data
        </span>
      </div>
    </div>
  );
};

interface BattlefieldChartProps {
  scenario: ArenaScenario;
  tick: number;
  selectedStation: SimulatedAgentStation;
  chaserStation: SimulatedAgentStation;
  humanEquityHistory: number[];
  startingCapital: number;
}

export const BattlefieldChart: React.FC<BattlefieldChartProps> = ({
  scenario,
  tick,
  selectedStation,
  chaserStation,
  humanEquityHistory,
  startingCapital,
}) => {
  const safeTick = Math.max(0, Math.min(tick, scenario.bars.length - 1));
  const bars = scenario.bars.slice(0, safeTick + 1);
  const assetNorm = bars.map((b) =>
    Number(((b.close / scenario.basePrice) * 100).toFixed(2))
  );
  const humanNorm = humanEquityHistory.map((eq) =>
    Number(((eq / Math.max(startingCapital, 1)) * 100).toFixed(2))
  );
  const stationSeries = selectedStation.equitySeries;
  const chaserSeries = chaserStation.equitySeries;

  const allValues = [
    100,
    ...assetNorm,
    ...stationSeries,
    ...chaserSeries,
    ...humanNorm,
  ];
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const span = Math.max(rawMax - rawMin, 2.4);
  const yMin = rawMin - span * 0.16;
  const yMax = rawMax + span * 0.16;

  const width = 760;
  const height = 220;
  const marginLeft = 14;
  const marginRight = 64;
  const marginTop = 16;
  const marginBottom = 22;
  const plotW = width - marginLeft - marginRight;
  const plotH = height - marginTop - marginBottom;

  const maxSlots = Math.max(scenario.bars.length - 1, 1);
  const toX = (idx: number) => marginLeft + (idx / maxSlots) * plotW;
  const toY = (val: number) =>
    marginTop + ((yMax - val) / Math.max(yMax - yMin, 0.01)) * plotH;

  const toPolyline = (series: number[]) =>
    series.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(" ");

  const humanLatest = humanNorm[humanNorm.length - 1] ?? 100;
  const stationLatest = stationSeries[stationSeries.length - 1] ?? 100;
  const chaserLatest = chaserSeries[chaserSeries.length - 1] ?? 100;
  const assetLatest = assetNorm[assetNorm.length - 1] ?? 100;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 text-white font-semibold">
            <span className="inline-block h-0.5 w-3.5 bg-white" />
            You ({humanLatest - 100 >= 0 ? "+" : ""}
            {(humanLatest - 100).toFixed(2)}%)
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-300">
            <span className="inline-block h-0.5 w-3.5 bg-[#38bdf8]" />
            {selectedStation.stationCode} ({stationLatest - 100 >= 0 ? "+" : ""}
            {(stationLatest - 100).toFixed(2)}%)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#00f5d4]">
            <span className="inline-block h-0.5 w-3.5 bg-[#00f5d4]" />
            {scenario.symbol} ({assetLatest - 100 >= 0 ? "+" : ""}
            {(assetLatest - 100).toFixed(2)}%)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#d49a6a]">
            <span className="inline-block h-0.5 w-3.5 border-t border-dashed border-[#d49a6a]" />
            {chaserStation.stationCode} Chaser ({chaserLatest - 100 >= 0 ? "+" : ""}
            {(chaserLatest - 100).toFixed(2)}%)
          </span>
        </div>
        <span className="text-[11px] uppercase tracking-[0.14em] text-[#00f5d4]">
          SIMULATION · BASE 100
        </span>
      </div>

      <div className="w-full overflow-hidden rounded-lg border border-sky-400/20 bg-[#030711]/90">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block w-full h-[185px] sm:h-[210px]"
          role="img"
          aria-label="Simulated battlefield equity curve comparison"
        >
          {/* Baseline 100 */}
          <line
            x1={marginLeft}
            x2={width - marginRight}
            y1={toY(100)}
            y2={toY(100)}
            stroke="rgba(255, 255, 255, 0.2)"
            strokeDasharray="4 4"
            strokeWidth="1"
          />

          {[0, 0.5, 1].map((ratio, idx) => {
            const val = yMax - ratio * (yMax - yMin);
            const y = marginTop + ratio * plotH;
            return (
              <g key={idx}>
                <line
                  x1={marginLeft}
                  x2={width - marginRight}
                  y1={y}
                  y2={y}
                  stroke="rgba(148, 163, 184, 0.1)"
                />
                <text
                  x={width - marginRight + 8}
                  y={y + 4}
                  fill="#8fb2c9"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {val - 100 >= 0 ? "+" : ""}
                  {(val - 100).toFixed(1)}%
                </text>
              </g>
            );
          })}

          {/* Uncapped Chaser Reference (Bronze Dashed) */}
          {chaserSeries.length > 1 && (
            <polyline
              fill="none"
              stroke="#c8925a"
              strokeWidth="1.5"
              strokeDasharray="5 4"
              strokeOpacity="0.85"
              points={toPolyline(chaserSeries)}
            />
          )}

          {/* Synthetic Asset Benchmark (Cyan) */}
          {assetNorm.length > 1 && (
            <polyline
              fill="none"
              stroke="#00f5d4"
              strokeWidth="1.6"
              strokeOpacity="0.65"
              points={toPolyline(assetNorm)}
            />
          )}

          {/* Selected Agent Station (Sapphire) */}
          {stationSeries.length > 1 && (
            <polyline
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2.1"
              points={toPolyline(stationSeries)}
            />
          )}

          {/* Human Solo Ops Curve (Pure White) */}
          {humanNorm.length > 1 && (
            <polyline
              fill="none"
              stroke="#ffffff"
              strokeWidth="2.4"
              points={toPolyline(humanNorm)}
            />
          )}

          <text
            x={marginLeft}
            y={height - 6}
            fill="#7b96ad"
            fontSize="9.5"
            fontFamily="monospace"
          >
            T+00:00
          </text>
          <text
            x={width - marginRight}
            y={height - 6}
            textAnchor="end"
            fill="#7b96ad"
            fontSize="9.5"
            fontFamily="monospace"
          >
            T+01:30 · SIMULATION
          </text>
        </svg>
      </div>
    </div>
  );
};
