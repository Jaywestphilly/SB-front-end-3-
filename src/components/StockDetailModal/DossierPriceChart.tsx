import React, { useEffect, useMemo, useState } from "react";
import { ChartSummary, PricePoint, StockTicker, TimeFrame } from "../../types";
import {
  calculateCleanYAxisTicks,
  calculateLogYAxisTicks,
  formatChartAxisLabelEt,
  formatChartTooltipDateEt,
  formatCompactVolume,
  formatEtFullDateTime,
  formatEtMonthDayYear,
} from "../../utils/chartFormatters";
import { formatQuoteDelayedLabel } from "../../utils/timeUtils";

export interface DossierChartMeta {
  summary?: ChartSummary | null;
  timezoneLabel?: string;
  isStale?: boolean;
  dataAsOf?: string | null;
  unavailable?: boolean;
  error?: string | null;
}

interface DossierPriceChartProps {
  stock: StockTicker;
  timeframe: TimeFrame;
  setTimeframe: (tf: TimeFrame) => void;
  points: PricePoint[];
  hoverIndex: number | null;
  setHoverIndex: (idx: number | null) => void;
  isQuotePending: boolean;
  chartLoading?: boolean;
  chartMeta?: DossierChartMeta | null;
}

export const TIMEFRAMES: TimeFrame[] = [
  "1D",
  "1W",
  "1M",
  "3M",
  "6M",
  "YTD",
  "1Y",
  "5Y",
  "ALL",
];

function formatPriceUsd(val: number | null | undefined): string {
  if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) return "Unavailable";
  return `$${val.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: val < 1 ? 4 : 2,
  })}`;
}

export const DossierPriceChart: React.FC<DossierPriceChartProps> = ({
  stock,
  timeframe,
  setTimeframe,
  points,
  hoverIndex,
  setHoverIndex,
  isQuotePending,
  chartLoading = false,
  chartMeta = null,
}) => {
  // Default to logarithmic scale on ALL, linear on shorter ranges (user can toggle either way)
  const [scaleMode, setScaleMode] = useState<"linear" | "log">(
    timeframe === "ALL" ? "log" : "linear"
  );

  useEffect(() => {
    setScaleMode(timeframe === "ALL" ? "log" : "linear");
  }, [timeframe]);

  const svgWidth = 680;
  const svgHeight = 248;
  const rightMargin = 64;
  const plotWidth = svgWidth - rightMargin;
  const plotTop = 18;
  const plotBottom = svgHeight - 32;
  const plotHeight = plotBottom - plotTop;

  const validPoints = useMemo(
    () =>
      points.filter(
        (p) => typeof p.price === "number" && Number.isFinite(p.price) && p.price > 0
      ),
    [points]
  );

  const isUnavailable = Boolean(chartMeta?.unavailable) || validPoints.length < 2;

  const isLogActive = useMemo(() => {
    if (scaleMode !== "log" || validPoints.length < 2) return false;
    return validPoints.every((p) => p.price > 0);
  }, [scaleMode, validPoints]);

  const isPositive = useMemo(() => {
    if (chartMeta?.summary && typeof chartMeta.summary.change === "number") {
      return chartMeta.summary.change >= 0;
    }
    if (validPoints.length >= 2) {
      return validPoints[validPoints.length - 1].price >= validPoints[0].price;
    }
    return stock.change >= 0;
  }, [chartMeta?.summary, validPoints, stock.change]);

  const {
    minVal,
    maxVal,
    yTicks,
    linePath,
    areaPath,
    timeTicks,
    projectY,
  } = useMemo(() => {
    if (validPoints.length < 2) {
      return {
        minVal: 0,
        maxVal: 1,
        yTicks: [] as Array<{ val: number; y: number; label: string }>,
        linePath: "",
        areaPath: "",
        timeTicks: [] as Array<{ x: number; label: string }>,
        projectY: () => plotBottom,
      };
    }

    const prices = validPoints.map((p) => p.price);
    const rawMin = Math.min(...prices);
    const rawMax = Math.max(...prices);

    let lo: number;
    let hi: number;
    let getY: (val: number) => number;
    let ticks: Array<{ val: number; y: number; label: string }>;

    if (isLogActive && rawMin > 0 && rawMax > 0) {
      const logRawMin = Math.log(rawMin);
      const logRawMax = Math.log(rawMax);
      const logSpan = Math.max(logRawMax - logRawMin, 0.04);
      const logPad = logSpan * 0.08;
      const logLo = logRawMin - logPad;
      const logHi = logRawMax + logPad;
      lo = Math.exp(logLo);
      hi = Math.exp(logHi);
      const logRange = logHi - logLo || 1;
      getY = (val: number) =>
        plotBottom - ((Math.log(Math.max(val, lo)) - logLo) / logRange) * plotHeight;
      ticks = calculateLogYAxisTicks({
        minVal: lo,
        maxVal: hi,
        plotBottom,
        plotHeight,
        targetCount: 4,
      });
    } else {
      // Tightly fitted linear Y-axis (never anchored at 0 unless data reaches 0)
      const span = rawMax - rawMin;
      const pad = Math.max(span * 0.08, rawMax * 0.004, 0.01);
      lo = Math.max(0.0001, rawMin - pad);
      hi = rawMax + pad;
      const range = hi - lo || 1;
      getY = (val: number) => plotBottom - ((val - lo) / range) * plotHeight;
      ticks = calculateCleanYAxisTicks({
        minVal: lo,
        maxVal: hi,
        plotBottom,
        plotHeight,
        targetCount: 4,
      });
    }

    const getX = (i: number) =>
      (i / Math.max(1, validPoints.length - 1)) * plotWidth;

    const path = validPoints
      .map(
        (pt, i) =>
          `${i === 0 ? "M" : "L"} ${getX(i).toFixed(2)} ${getY(pt.price).toFixed(2)}`
      )
      .join(" ");
    const area = `${path} L ${plotWidth.toFixed(2)} ${plotBottom} L 0 ${plotBottom} Z`;

    const xCount = Math.min(4, validPoints.length);
    const xTicks: Array<{ x: number; label: string }> = [];
    const seenIndices = new Set<number>();
    for (let i = 0; i < xCount; i++) {
      const idx = Math.round(
        (i / Math.max(1, xCount - 1)) * (validPoints.length - 1)
      );
      if (seenIndices.has(idx)) continue;
      seenIndices.add(idx);
      const pt = validPoints[idx];
      if (pt) {
        xTicks.push({
          x: getX(idx),
          label: formatChartAxisLabelEt(pt, timeframe),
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
      projectY: getY,
    };
  }, [validPoints, isLogActive, plotWidth, plotBottom, plotHeight, timeframe]);

  const isGoldIdentity = stock.symbol.toUpperCase() === "GLD";
  const strokeColor = isPositive
    ? isGoldIdentity
      ? "#f6d365"
      : "#00ff9d"
    : "#f43f5e";
  const laserGlowColor = isPositive
    ? isGoldIdentity
      ? "#facc15"
      : "#00f5d4"
    : "#fb7185";
  const gradientId = `dossier-area-${stock.symbol.replace(/[^a-zA-Z0-9]/g, "")}`;
  const laserFilterId = `dossier-laser-glow-${stock.symbol.replace(/[^a-zA-Z0-9]/g, "")}`;

  const lastPointCoords = useMemo(() => {
    if (validPoints.length < 2) return null;
    const lastIdx = validPoints.length - 1;
    const lastPt = validPoints[lastIdx];
    return {
      x: (lastIdx / Math.max(1, validPoints.length - 1)) * plotWidth,
      y: projectY(lastPt.price),
    };
  }, [validPoints, plotWidth, projectY]);

  const activeIdx =
    hoverIndex !== null && hoverIndex >= 0 && hoverIndex < validPoints.length
      ? hoverIndex
      : null;
  const activePoint = activeIdx !== null ? validPoints[activeIdx] : null;
  const activeX =
    activeIdx !== null
      ? (activeIdx / Math.max(1, validPoints.length - 1)) * plotWidth
      : 0;
  const activeY = activePoint !== null ? projectY(activePoint.price) : 0;

  // Compute honest range header stats from server summary or real chart points (never synthetic)
  const headerStats = useMemo(() => {
    const s = chartMeta?.summary || null;
    const firstPt = validPoints.length > 0 ? validPoints[0] : null;
    const lastPt = validPoints.length > 0 ? validPoints[validPoints.length - 1] : null;

    const startDate =
      s?.startDateEt ||
      (firstPt
        ? typeof firstPt.timestamp === "number"
          ? formatEtMonthDayYear(firstPt.timestamp)
          : formatChartAxisLabelEt(firstPt, timeframe)
        : null);
    const endDate =
      s?.endDateEt ||
      (lastPt
        ? typeof lastPt.timestamp === "number"
          ? formatEtMonthDayYear(lastPt.timestamp)
          : formatChartAxisLabelEt(lastPt, timeframe)
        : null);

    const openVal =
      activePoint?.open ??
      activePoint?.price ??
      s?.open ??
      firstPt?.open ??
      firstPt?.price ??
      null;
    const highVal =
      activePoint?.high ??
      activePoint?.price ??
      s?.high ??
      (validPoints.length > 0
        ? Math.max(...validPoints.map((p) => p.high ?? p.price))
        : null);
    const lowVal =
      activePoint?.low ??
      activePoint?.price ??
      s?.low ??
      (validPoints.length > 0
        ? Math.min(...validPoints.map((p) => p.low ?? p.price))
        : null);
    const closeVal =
      activePoint?.close ??
      activePoint?.price ??
      s?.close ??
      lastPt?.close ??
      lastPt?.price ??
      null;

    let changeVal: number | null = s?.change ?? null;
    let changePctVal: number | null = s?.changePercent ?? null;
    if (activePoint && firstPt && firstPt.price > 0) {
      const refBase =
        timeframe === "1D" && s?.previousClose && s.previousClose > 0
          ? s.previousClose
          : firstPt.price;
      changeVal = Number((activePoint.price - refBase).toFixed(2));
      changePctVal = Number(((changeVal / refBase) * 100).toFixed(2));
    } else if (changeVal === null && firstPt && lastPt && firstPt.price > 0) {
      changeVal = Number((lastPt.price - firstPt.price).toFixed(2));
      changePctVal = Number(((changeVal / firstPt.price) * 100).toFixed(2));
    }

    // Latest Session Vol ONLY — never a range total, never weekly/monthly aggregated bar sum, never 0
    const isDailySingleSessionRange =
      timeframe === "1M" ||
      timeframe === "3M" ||
      timeframe === "6M" ||
      timeframe === "YTD" ||
      timeframe === "1Y";
    const summarySessionVol =
      typeof s?.volume === "number" && Number.isFinite(s.volume) && s.volume > 0
        ? s.volume
        : null;
    const dailyLastSessionVol =
      isDailySingleSessionRange &&
      typeof lastPt?.volume === "number" &&
      Number.isFinite(lastPt.volume) &&
      lastPt.volume > 0
        ? lastPt.volume
        : null;
    const stockSessionVol =
      typeof stock.volumeNum === "number" && Number.isFinite(stock.volumeNum) && stock.volumeNum > 0
        ? stock.volumeNum
        : null;
    const volumeVal = summarySessionVol ?? dailyLastSessionVol ?? stockSessionVol;

    const realHigh52 =
      typeof s?.high52 === "number" && s.high52 > 0
        ? s.high52
        : typeof stock.high52 === "number" && stock.high52 > 0
          ? stock.high52
          : null;
    const realLow52 =
      typeof s?.low52 === "number" && s.low52 > 0
        ? s.low52
        : typeof stock.low52 === "number" && stock.low52 > 0
          ? stock.low52
          : null;

    return {
      startDate,
      endDate,
      openVal,
      highVal,
      lowVal,
      closeVal,
      changeVal,
      changePctVal,
      volumeVal,
      realHigh52,
      realLow52,
    };
  }, [chartMeta?.summary, validPoints, activePoint, timeframe, stock.volumeNum, stock.high52, stock.low52]);

  const handlePointerMove = (clientX: number, rect: DOMRect) => {
    if (validPoints.length < 2) return;
    const rawX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const svgX = (rawX / Math.max(1, rect.width)) * svgWidth;
    const clampedX = Math.max(0, Math.min(plotWidth, svgX));
    const idx = Math.round(
      (clampedX / Math.max(1, plotWidth)) * (validPoints.length - 1)
    );
    setHoverIndex(Math.max(0, Math.min(validPoints.length - 1, idx)));
  };

  const staleAsOfLabel = useMemo(() => {
    if (!chartMeta?.dataAsOf) return null;
    const ms = Date.parse(chartMeta.dataAsOf);
    if (Number.isNaN(ms)) return null;
    return formatEtFullDateTime(ms);
  }, [chartMeta?.dataAsOf]);

  return (
    <section
      aria-label={`${stock.symbol} price chart`}
      className="sb-arena-crystal-panel sb-accent-teal relative p-3.5 sm:p-4 space-y-3"
    >
      {/* Top Toolbar: 9 Ranges + ET Timezone + Scale Toggle + Stale Badge */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div
          role="tablist"
          aria-label="Chart range"
          className="sb-crystal-cut sb-crystal-cut--diamond inline-flex items-center gap-0.5 sm:gap-1 p-1 overflow-x-auto max-w-full"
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
                className={`min-h-[36px] px-2.5 sm:px-2.5 py-1 text-[11px] sm:text-xs font-mono font-bold transition-all cursor-pointer shrink-0 ${
                  active
                    ? "sb-crystal-gem-pill bg-[#00f5d4]/90 text-slate-950 shadow-[0_0_16px_rgba(0,245,212,0.45)]"
                    : "text-cyan-100/80 hover:text-white hover:bg-[#00f5d4]/14"
                }`}
              >
                {tf}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span
            data-testid="chart-timezone-badge"
            className="sb-crystal-gem-pill px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider border border-[#88eeff]/35 bg-[#08263e]/48 text-cyan-100"
          >
            {chartMeta?.timezoneLabel || "ET"}
          </span>

          <button
            type="button"
            data-testid="chart-scale-toggle"
            aria-pressed={isLogActive}
            onClick={() => setScaleMode((prev) => (prev === "log" ? "linear" : "log"))}
            className={`sb-crystal-gem-pill min-h-[32px] px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider border transition-all cursor-pointer ${
              isLogActive
                ? "border-[#00ff9d]/65 bg-[#00ff9d]/18 text-[#00ff9d] shadow-[0_0_12px_rgba(0,255,157,0.28)]"
                : "border-[#88eeff]/30 bg-[#08263e]/48 text-cyan-100/85 hover:border-[#00f5d4]/60 hover:text-white"
            }`}
          >
            {isLogActive ? "LOG SCALE" : "LINEAR"}
          </button>

          {chartMeta?.isStale && (
            <span
              data-testid="chart-stale-badge"
              className="sb-crystal-gem-pill px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider border border-sky-300/55 bg-sky-500/18 text-sky-100"
              title={staleAsOfLabel ? `Last verified bar: ${staleAsOfLabel}` : "Historical feed delayed"}
            >
              STALE{staleAsOfLabel ? ` · ${staleAsOfLabel}` : ""}
            </span>
          )}
        </div>
      </div>

      {/* Chart Detail Header Stats: Start/End Dates, OHLC, Change, Volume, Real 52W */}
      {!isUnavailable && !isQuotePending && (
        <div
          data-testid="chart-header-stats"
          className="sb-crystal-cut sb-crystal-cut--diamond grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-2 px-3 py-2.5 text-[11px] font-mono tabular-nums-strict"
        >
          <div>
            <span className="text-[10px] uppercase tracking-wider text-cyan-200/65 block">
              Start – End (ET)
            </span>
            <span className="text-white font-semibold">
              {headerStats.startDate && headerStats.endDate
                ? `${headerStats.startDate} – ${headerStats.endDate}`
                : "Unavailable"}
            </span>
          </div>

          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              O / H / L / C
            </span>
            <span className="text-slate-100 font-semibold">
              {formatPriceUsd(headerStats.openVal)} / {formatPriceUsd(headerStats.highVal)} /{" "}
              {formatPriceUsd(headerStats.lowVal)} / {formatPriceUsd(headerStats.closeVal)}
            </span>
          </div>

          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              Range Change
            </span>
            {headerStats.changeVal !== null && headerStats.changePctVal !== null ? (
              <span
                className={`font-bold ${
                  headerStats.changeVal >= 0 ? "text-[#00ff9d]" : "text-rose-400"
                }`}
              >
                {headerStats.changeVal >= 0 ? "+" : "-"}$
                {Math.abs(headerStats.changeVal).toFixed(2)} (
                {headerStats.changePctVal >= 0 ? "+" : ""}
                {headerStats.changePctVal.toFixed(2)}%)
              </span>
            ) : (
              <span className="text-slate-400">Unavailable</span>
            )}
          </div>

          <div>
            <span
              data-testid="chart-volume-label"
              className="text-[10px] uppercase tracking-wider text-slate-400 block"
            >
              Latest Session Vol / 52W
            </span>
            <span data-testid="chart-volume-value" className="text-slate-100 font-semibold">
              {formatCompactVolume(headerStats.volumeVal)}
              {" · "}
              {headerStats.realLow52 &&
              headerStats.realHigh52 &&
              headerStats.realHigh52 > headerStats.realLow52
                ? `$${headerStats.realLow52.toFixed(2)}–$${headerStats.realHigh52.toFixed(2)}`
                : "52W Unavailable"}
            </span>
          </div>
        </div>
      )}

      {/* Active Hover Readout (Full Date + Year ET + Exact Price) */}
      {activePoint && !isQuotePending && !isUnavailable && (
        <div
          data-testid="chart-hover-tooltip"
          className="sb-crystal-cut sb-crystal-cut--cyan flex items-center justify-between gap-2 flex-wrap px-3 py-2 text-xs font-mono tabular-nums-strict"
        >
          <span className="text-cyan-100 font-bold">
            {formatChartTooltipDateEt(activePoint, timeframe)}
          </span>
          <div className="flex items-center gap-3 text-slate-100">
            <span className="text-white font-black">
              {formatPriceUsd(activePoint.price)}
            </span>
            {typeof activePoint.volume === "number" && activePoint.volume > 0 && (
              <span className="text-cyan-200/75">
                Bar Vol {formatCompactVolume(activePoint.volume)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main Chart Body or Honest Unavailable State */}
      {chartLoading && validPoints.length < 2 ? (
        <div className="sb-crystal-cut sb-crystal-cut--diamond h-[220px] flex flex-col items-center justify-center text-center px-4 space-y-2">
          <div className="w-32 h-3 bg-cyan-950/80 animate-pulse" />
          <p className="text-xs font-mono text-cyan-200/85">
            Loading {timeframe} historical series (ET)…
          </p>
        </div>
      ) : isQuotePending || isUnavailable ? (
        <div
          data-testid="chart-unavailable-state"
          className="sb-crystal-cut sb-crystal-cut--sapphire h-[220px] flex flex-col items-center justify-center text-center px-4 space-y-1.5"
        >
          <p className="text-sm font-mono font-bold text-sky-200">
            Chart unavailable
          </p>
          <p className="text-xs font-mono text-slate-200">
            {chartMeta?.error || formatQuoteDelayedLabel(stock.lastUpdatedIso)}
          </p>
          <p className="text-xs font-sans text-slate-300/90 max-w-md">
            Verified {timeframe} historical market data is not available for {stock.symbol}. Stock Bloc never fabricates fallback curves or synthetic timestamps.
          </p>
        </div>
      ) : (
        <div
          data-testid="chart-interactive-surface"
          className="sb-crystal-cut sb-crystal-cut--diamond relative w-full h-[240px] p-2 sm:p-2.5 select-none cursor-crosshair"
          onMouseMove={(e) =>
            handlePointerMove(e.clientX, e.currentTarget.getBoundingClientRect())
          }
          onMouseLeave={() => setHoverIndex(null)}
          onTouchMove={(e) => {
            if (e.touches.length > 0) {
              handlePointerMove(
                e.touches[0].clientX,
                e.currentTarget.getBoundingClientRect()
              );
            }
          }}
          onTouchEnd={() => setHoverIndex(null)}
        >
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-full overflow-visible"
            preserveAspectRatio="none"
            data-scale={isLogActive ? "log" : "linear"}
            data-ymin={minVal.toFixed(4)}
            data-ymax={maxVal.toFixed(4)}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={laserGlowColor} stopOpacity="0.26" />
                <stop offset="62%" stopColor={strokeColor} stopOpacity="0.08" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
              </linearGradient>
              <filter id={laserFilterId} x="-15%" y="-35%" width="130%" height="170%">
                <feGaussianBlur stdDeviation="2.6" result="laserBlur" />
                <feMerge>
                  <feMergeNode in="laserBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Horizontal gridlines + fitted right Y-axis labels */}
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
                    stroke="rgba(136, 238, 255, 0.14)"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                  />
                  <text
                    x={plotWidth + 8}
                    y={y + 3.5}
                    fill="#b8dce8"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {tick.label}
                  </text>
                </g>
              );
            })}

            {/* Area fill & real laser sparkline (outer glow + beam + white-hot core + end orb) */}
            <path d={areaPath} fill={`url(#${gradientId})`} />
            <path
              d={linePath}
              fill="none"
              stroke={laserGlowColor}
              strokeWidth="7.5"
              strokeOpacity="0.22"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <path
              data-testid="dossier-laser-beam"
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.8"
              strokeOpacity="0.96"
              strokeLinejoin="round"
              strokeLinecap="round"
              filter={`url(#${laserFilterId})`}
            />
            <path
              data-testid="dossier-laser-core"
              d={linePath}
              fill="none"
              stroke="#ffffff"
              strokeWidth="1.25"
              strokeOpacity="0.98"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {/* Glowing photonic end orb on latest real data point */}
            {lastPointCoords && !activePoint && (
              <g data-testid="dossier-laser-end-orb">
                <circle
                  cx={lastPointCoords.x}
                  cy={lastPointCoords.y}
                  r="8"
                  fill={laserGlowColor}
                  fillOpacity="0.24"
                />
                <circle
                  cx={lastPointCoords.x}
                  cy={lastPointCoords.y}
                  r="4"
                  fill={strokeColor}
                  fillOpacity="0.92"
                />
                <circle
                  cx={lastPointCoords.x}
                  cy={lastPointCoords.y}
                  r="1.9"
                  fill="#ffffff"
                />
              </g>
            )}

            {/* Interactive crosshair */}
            {activePoint && (
              <g>
                <line
                  x1={activeX}
                  y1={plotTop}
                  x2={activeX}
                  y2={plotBottom}
                  stroke="rgba(136, 238, 255, 0.55)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={activeX}
                  cy={activeY}
                  r="7.5"
                  fill={laserGlowColor}
                  fillOpacity="0.28"
                />
                <circle
                  cx={activeX}
                  cy={activeY}
                  r="4.2"
                  fill={strokeColor}
                  stroke="#ffffff"
                  strokeWidth="1.4"
                />
              </g>
            )}

            {/* X-axis ET month-day-year labels */}
            {timeTicks.map((t, i) => (
              <text
                key={`${t.label}-${i}`}
                data-testid="chart-x-tick"
                x={Math.min(plotWidth - 10, Math.max(4, t.x))}
                y={svgHeight - 8}
                textAnchor={
                  i === 0
                    ? "start"
                    : i === timeTicks.length - 1
                      ? "end"
                      : "middle"
                }
                fill="#94a3b8"
                fontSize="9.5"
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
