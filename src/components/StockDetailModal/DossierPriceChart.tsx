import React, { useMemo } from "react";
import { StockTicker, TimeFrame, PricePoint } from "../../types";
import { formatChartTimestamp, calculateCleanYAxisTicks } from "../../utils/chartFormatters";
import { formatQuoteDelayedLabel } from "../../utils/timeUtils";

interface DossierPriceChartProps {
  stock: StockTicker;
  timeframe: TimeFrame;
  setTimeframe: (tf: TimeFrame) => void;
  points: PricePoint[];
  hoverIndex: number | null;
  setHoverIndex: (idx: number | null) => void;
  isQuotePending: boolean;
  chartLoading?: boolean;
}

const TIMEFRAMES: TimeFrame[] = ["1D", "1W", "1M", "1Y", "ALL"];

export const DossierPriceChart: React.FC<DossierPriceChartProps> = ({
  stock,
  timeframe,
  setTimeframe,
  points,
  hoverIndex,
  setHoverIndex,
  isQuotePending,
  chartLoading = false,
}) => {
  const svgWidth = 680;
  const svgHeight = 230;
  const rightMargin = 58;
  const plotWidth = svgWidth - rightMargin;
  const plotTop = 18;
  const plotBottom = svgHeight - 28;
  const plotHeight = plotBottom - plotTop;

  const validPoints = useMemo(
    () => points.filter((p) => typeof p.price === "number" && Number.isFinite(p.price) && p.price > 0),
    [points]
  );

  const isPositive = useMemo(() => {
    if (validPoints.length >= 2) {
      return validPoints[validPoints.length - 1].price >= validPoints[0].price;
    }
    return stock.change >= 0;
  }, [validPoints, stock.change]);

  const { minVal, maxVal, yTicks, linePath, areaPath, timeTicks } = useMemo(() => {
    if (validPoints.length < 2) {
      return {
        minVal: 0,
        maxVal: 1,
        yTicks: [] as Array<{ val: number; y: number; label: string }>,
        linePath: "",
        areaPath: "",
        timeTicks: [] as Array<{ x: number; label: string }>,
      };
    }

    const prices = validPoints.map((p) => p.price);
    const rawMin = Math.min(...prices);
    const rawMax = Math.max(...prices);
    const pad = Math.max((rawMax - rawMin) * 0.08, rawMax * 0.005, 0.01);
    const lo = Math.max(0, rawMin - pad);
    const hi = rawMax + pad;
    const range = hi - lo || 1;

    const getX = (i: number) => (i / Math.max(1, validPoints.length - 1)) * plotWidth;
    const getY = (val: number) => plotBottom - ((val - lo) / range) * plotHeight;

    const path = validPoints
      .map((pt, i) => `${i === 0 ? "M" : "L"} ${getX(i).toFixed(2)} ${getY(pt.price).toFixed(2)}`)
      .join(" ");
    const area = `${path} L ${plotWidth.toFixed(2)} ${plotBottom} L 0 ${plotBottom} Z`;

    const ticks = calculateCleanYAxisTicks({
      minVal: lo,
      maxVal: hi,
      plotBottom,
      plotHeight,
      targetCount: 4,
    });

    const xCount = Math.min(4, validPoints.length);
    const xTicks: Array<{ x: number; label: string }> = [];
    for (let i = 0; i < xCount; i++) {
      const idx = Math.floor((i / Math.max(1, xCount - 1)) * (validPoints.length - 1));
      const pt = validPoints[idx];
      if (pt) {
        xTicks.push({
          x: getX(idx),
          label: formatChartTimestamp(pt.time),
        });
      }
    }

    return {
      minVal: lo,
      maxVal: hi,
      yTicks: ticks,
      linePath: path,
      areaPath: area,
      timeTicks: xTicks,
    };
  }, [validPoints, plotWidth, plotBottom, plotHeight]);

  const strokeColor = isPositive ? "#00ff9d" : "#fb7185";
  const gradientId = `dossier-area-${stock.symbol.replace(/[^a-zA-Z0-9]/g, "")}`;

  const activeIdx =
    hoverIndex !== null && hoverIndex >= 0 && hoverIndex < validPoints.length
      ? hoverIndex
      : null;
  const activePoint = activeIdx !== null ? validPoints[activeIdx] : null;
  const activeX =
    activeIdx !== null
      ? (activeIdx / Math.max(1, validPoints.length - 1)) * plotWidth
      : 0;
  const activeY =
    activePoint !== null
      ? plotBottom - ((activePoint.price - minVal) / (maxVal - minVal || 1)) * plotHeight
      : 0;

  const handlePointerMove = (clientX: number, rect: DOMRect) => {
    if (validPoints.length < 2) return;
    const rawX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const svgX = (rawX / Math.max(1, rect.width)) * svgWidth;
    const clampedX = Math.max(0, Math.min(plotWidth, svgX));
    const idx = Math.round((clampedX / Math.max(1, plotWidth)) * (validPoints.length - 1));
    setHoverIndex(Math.max(0, Math.min(validPoints.length - 1, idx)));
  };

  return (
    <section
      aria-label={`${stock.symbol} price chart`}
      className="border border-[#00f5d4]/20 bg-[#04141d]/55 p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div
          role="tablist"
          aria-label="Chart range"
          className="inline-flex items-center gap-1 bg-[#020810] border border-[#00f5d4]/20 p-0.5"
        >
          {TIMEFRAMES.map((tf) => {
            const active = timeframe === tf;
            return (
              <button
                key={tf}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setHoverIndex(null);
                  setTimeframe(tf);
                }}
                className={`px-2.5 py-1 text-xs font-mono font-bold transition-colors cursor-pointer ${
                  active
                    ? "bg-[#00f5d4] text-slate-950"
                    : "text-slate-300 hover:text-white hover:bg-[#00f5d4]/10"
                }`}
              >
                {tf}
              </button>
            );
          })}
        </div>

        {activePoint && !isQuotePending && (
          <div className="text-xs font-mono text-cyan-200 tabular-nums-strict">
            <span className="text-white font-bold">${activePoint.price.toFixed(2)}</span>
            <span className="text-slate-400 ml-2">{formatChartTimestamp(activePoint.time)}</span>
          </div>
        )}
      </div>

      {chartLoading && validPoints.length < 2 ? (
        <div className="h-[200px] flex flex-col items-center justify-center text-center px-4 border border-[#00f5d4]/15 bg-[#020608]/80 space-y-2">
          <div className="w-32 h-3 bg-cyan-950/80 animate-pulse" />
          <p className="text-xs font-mono text-cyan-300/80">
            Loading {timeframe} historical series…
          </p>
        </div>
      ) : isQuotePending || validPoints.length < 2 ? (
        <div className="h-[200px] flex flex-col items-center justify-center text-center px-4 border border-[#00f5d4]/15 bg-[#020608]/80 space-y-1.5">
          <p className="text-sm font-mono font-bold text-amber-300">
            {formatQuoteDelayedLabel(stock.lastUpdatedIso)}
          </p>
          <p className="text-xs font-sans text-slate-400 max-w-md">
            Price chart will populate when exchange data is available. Stock Bloc never fabricates price curves.
          </p>
        </div>
      ) : (
        <div
          className="relative w-full h-[220px] select-none cursor-crosshair"
          onMouseMove={(e) => handlePointerMove(e.clientX, e.currentTarget.getBoundingClientRect())}
          onMouseLeave={() => setHoverIndex(null)}
          onTouchMove={(e) => {
            if (e.touches.length > 0) {
              handlePointerMove(e.touches[0].clientX, e.currentTarget.getBoundingClientRect());
            }
          }}
          onTouchEnd={() => setHoverIndex(null)}
        >
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-full overflow-visible"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Horizontal gridlines + right Y-axis labels */}
            {yTicks.map((tick) => {
              const y = tick.y;
              if (y < plotTop - 4 || y > plotBottom + 4) return null;
              return (
                <g key={`${tick.label}-${tick.val}`}>
                  <line
                    x1={0}
                    y1={y}
                    x2={plotWidth}
                    y2={y}
                    stroke="rgba(148, 163, 184, 0.14)"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                  />
                  <text
                    x={plotWidth + 8}
                    y={y + 3.5}
                    fill="#94a3b8"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {tick.label}
                  </text>
                </g>
              );
            })}

            {/* Area fill & price line */}
            <path d={areaPath} fill={`url(#${gradientId})`} />
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {/* Interactive crosshair */}
            {activePoint && (
              <g>
                <line
                  x1={activeX}
                  y1={plotTop}
                  x2={activeX}
                  y2={plotBottom}
                  stroke="rgba(0, 245, 212, 0.45)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={activeX}
                  cy={activeY}
                  r="4.5"
                  fill={strokeColor}
                  stroke="#020608"
                  strokeWidth="2"
                />
              </g>
            )}

            {/* X-axis timestamps */}
            {timeTicks.map((t, i) => (
              <text
                key={`${t.label}-${i}`}
                x={Math.min(plotWidth - 20, Math.max(20, t.x))}
                y={svgHeight - 6}
                textAnchor={i === 0 ? "start" : i === timeTicks.length - 1 ? "end" : "middle"}
                fill="#64748b"
                fontSize="10"
                fontFamily="monospace"
              >
                {t.label}
              </text>
            ))}
          </svg>
        </div>
      )}
    </section>
  );
};
