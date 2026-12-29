import React, { useId } from "react";
import { formatQuoteDelayedLabel } from "../../utils/timeUtils";

export interface LaserSparklineProps {
  symbol: string;
  prices: number[];
  previousClose?: number | null;
  isPositive: boolean;
  isQuotePending: boolean;
  lastUpdatedIso?: string;
  variant?: "inline" | "portrait";
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

interface Point2D {
  x: number;
  y: number;
}

/** Monotone cubic Hermite spline (Fritsch-Carlson) so the real price path never overshoots. */
function buildMonotoneSpline(points: Point2D[]): string {
  const n = points.length;
  if (n === 0) return "";
  if (n === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  if (n === 2) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
  }

  const deltas = new Array<number>(n - 1);
  const dxs = new Array<number>(n - 1);
  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dy = points[i + 1].y - points[i].y;
    dxs[i] = dx;
    deltas[i] = dx !== 0 ? dy / dx : 0;
  }

  const m = new Array<number>(n);
  m[0] = deltas[0];
  m[n - 1] = deltas[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (deltas[i - 1] * deltas[i] <= 0) {
      m[i] = 0;
    } else {
      m[i] = (deltas[i - 1] + deltas[i]) / 2;
    }
  }
  for (let i = 0; i < n - 1; i++) {
    if (deltas[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const alpha = m[i] / deltas[i];
      const beta = m[i + 1] / deltas[i];
      const sumSq = alpha * alpha + beta * beta;
      if (sumSq > 9) {
        const tau = 3 / Math.sqrt(sumSq);
        m[i] = tau * alpha * deltas[i];
        m[i + 1] = tau * beta * deltas[i];
      }
    }
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const dx = dxs[i] / 3;
    const cp1x = (p0.x + dx).toFixed(1);
    const cp1y = (p0.y + m[i] * dx).toFixed(1);
    const cp2x = (p1.x - dx).toFixed(1);
    const cp2y = (p1.y - m[i + 1] * dx).toFixed(1);
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

/**
 * Volumetric Laser Sparkline (Crystalline Pulse Waveguide).
 * Pure SVG — zero WebGL per card so 109+ watchlist cards render smoothly on mobile.
 *
 * Truth & optical hierarchy:
 * - Primary white-hot laser core tracks the EXACT real price series (brightest layer).
 * - Dashed optical reference rail marks previous close (when in-range) or session midpoint.
 * - 2 faint decorative refraction filaments + translucent ribbon veil provide 3D crystal
 *   depth only; they are strictly dimmer/thinner than the real core and pinned to exact
 *   endpoints so they never distort or masquerade as price data.
 */
export const LaserSparkline: React.FC<LaserSparklineProps> = ({
  symbol,
  prices,
  previousClose,
  isPositive,
  isQuotePending,
  lastUpdatedIso,
  variant = "inline",
  onClick,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const isPortrait = variant === "portrait";

  if (isQuotePending || prices.length < 2) {
    return (
      <div
        data-testid={`stock-card-sparkline-${variant}`}
        className={
          isPortrait
            ? "relative w-full h-[26px] flex flex-col items-center justify-center px-1"
            : "relative w-full max-w-[175px] sm:max-w-[240px] md:max-w-[300px] h-[36px] flex flex-col items-center justify-center px-2"
        }
        onClick={onClick}
        title={
          isQuotePending
            ? formatQuoteDelayedLabel(lastUpdatedIso)
            : "Live sparkline awaiting additional ticks"
        }
      >
        <div className="w-full flex items-center gap-1.5">
          <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-cyan-300/40 to-[#00f5d4]/40" />
          <span className="text-[9px] font-mono font-bold tracking-[0.12em] text-cyan-200/90 whitespace-nowrap">
            {isQuotePending ? "Quote delayed" : "1-TICK LIVE"}
          </span>
          <span className="h-[1px] flex-1 bg-gradient-to-r from-[#00f5d4]/40 via-cyan-300/40 to-transparent" />
        </div>
        <svg viewBox="0 0 220 12" className="w-full h-3 mt-0.5 overflow-visible" aria-hidden="true">
          <line
            x1="4"
            y1="6"
            x2="216"
            y2="6"
            stroke="rgba(56, 189, 248, 0.35)"
            strokeWidth="1"
            strokeDasharray="3 5"
          />
          <circle cx="110" cy="6" r="2.2" fill="#38bdf8" />
        </svg>
      </div>
    );
  }

  const chartWidth = isPortrait ? 280 : 220;
  const chartHeight = isPortrait ? 32 : 40;
  const padY = isPortrait ? 5 : 6;
  const padX = 4;

  const minVal = Math.min(...prices);
  const maxVal = Math.max(...prices);
  const range = maxVal - minVal || 1;
  const usableHeight = chartHeight - 2 * padY;
  const usableWidth = chartWidth - 2 * padX - 4;

  const toY = (val: number) =>
    chartHeight - padY - ((val - minVal) / range) * usableHeight;

  const realPoints: Point2D[] = prices.map((val, idx) => ({
    x: padX + (idx / Math.max(1, prices.length - 1)) * usableWidth,
    y: toY(val),
  }));

  // Reference rail: real previousClose when finite and within visible range, otherwise midpoint
  const hasInRangePrevClose =
    typeof previousClose === "number" &&
    Number.isFinite(previousClose) &&
    previousClose >= minVal &&
    previousClose <= maxVal;
  const refY = hasInRangePrevClose
    ? toY(previousClose as number)
    : padY + usableHeight * 0.5;

  const realPathD = buildMonotoneSpline(realPoints);

  // Decorative refraction filaments (strictly decorative — damped sine envelope pinned to 0 at endpoints)
  const amp1 = isPortrait ? 3.4 : 4.2;
  const amp2 = isPortrait ? 2.4 : 3.0;
  const filament1Points: Point2D[] = realPoints.map((pt, idx) => {
    const t = idx / Math.max(1, realPoints.length - 1);
    const envelope = Math.sin(t * Math.PI);
    const wave = Math.sin(t * Math.PI * 3.0 + 0.55) * amp1 * envelope;
    return {
      x: pt.x,
      y: Math.min(chartHeight - 2, Math.max(2, pt.y + wave)),
    };
  });

  const filament2Points: Point2D[] = realPoints.map((pt, idx) => {
    const t = idx / Math.max(1, realPoints.length - 1);
    const envelope = Math.sin(t * Math.PI);
    const wave = Math.cos(t * Math.PI * 2.5 + 0.9) * amp2 * envelope;
    return {
      x: pt.x,
      y: Math.min(chartHeight - 2, Math.max(2, pt.y - wave)),
    };
  });

  const filament1D = buildMonotoneSpline(filament1Points);
  const filament2D = buildMonotoneSpline(filament2Points);

  // Translucent ribbon veil connecting the primary curve and decorative filament 1
  const reverseF1 = [...filament1Points]
    .reverse()
    .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const ribbonVeilD = `${realPathD} ${reverseF1} Z`;

  const lastPt = realPoints[realPoints.length - 1];
  const areaD = `${realPathD} L ${lastPt.x.toFixed(1)} ${(chartHeight - padY + 2).toFixed(1)} L ${padX.toFixed(1)} ${(chartHeight - padY + 2).toFixed(1)} Z`;

  const safeSym = symbol.replace(/[^a-zA-Z0-9_-]/g, "");
  const idSuffix = `${safeSym}-${uid}-${variant}`;
  const beamGradId = `laserBeam-${idSuffix}`;
  const areaGradId = `laserArea-${idSuffix}`;
  const veilGradId = `laserVeil-${idSuffix}`;
  const auraFilterId = `laserAura-${idSuffix}`;

  // Positive: ice cyan -> teal -> emerald. Negative: crisp red/rose signal (no pink/orange/amber blocks).
  const startColor = isPositive ? "#38bdf8" : "#f43f5e";
  const midColor = isPositive ? "#00f5d4" : "#fb7185";
  const endColor = isPositive ? "#00ff9d" : "#e11d48";
  const coreColor = isPositive ? "#ecfffb" : "#fff1f2";
  const filament1Color = isPositive ? "#38bdf8" : "#fb7185";
  const filament2Color = isPositive ? "#2dd4bf" : "#94a3b8";

  return (
    <div
      data-testid={`stock-card-sparkline-${variant}`}
      className={
        isPortrait
          ? "relative w-full h-[32px] flex items-center justify-center overflow-visible"
          : "relative w-full max-w-[175px] sm:max-w-[240px] md:max-w-[300px] h-[40px] flex items-center justify-center overflow-visible"
      }
      onClick={onClick}
      title="Laser Sparkline • Real price core • Tap to open full chart"
    >
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        preserveAspectRatio="none"
        className="w-full h-full overflow-visible z-10"
        role="img"
        aria-label={`${symbol} price trend sparkline`}
      >
        <defs>
          <linearGradient id={beamGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={startColor} />
            <stop offset="52%" stopColor={midColor} />
            <stop offset="100%" stopColor={endColor} />
          </linearGradient>
          <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={endColor} stopOpacity="0.24" />
            <stop offset="60%" stopColor={startColor} stopOpacity="0.07" />
            <stop offset="100%" stopColor={startColor} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={veilGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={startColor} stopOpacity="0.16" />
            <stop offset="50%" stopColor={midColor} stopOpacity="0.12" />
            <stop offset="100%" stopColor={endColor} stopOpacity="0.18" />
          </linearGradient>
          <filter id={auraFilterId} x="-12%" y="-45%" width="124%" height="190%">
            <feGaussianBlur stdDeviation="2.2" result="laserBlur" />
            <feMerge>
              <feMergeNode in="laserBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Optical previous-close / midpoint dashed reference rail */}
        <line
          data-testid="laser-sparkline-reference-rail"
          x1={padX}
          y1={refY.toFixed(1)}
          x2={chartWidth - padX}
          y2={refY.toFixed(1)}
          stroke="rgba(186, 230, 253, 0.24)"
          strokeWidth="0.8"
          strokeDasharray="2.5 4"
        />

        {/* Subtle area wash under real price curve */}
        <path d={areaD} fill={`url(#${areaGradId})`} aria-hidden="true" />

        {/* Decorative translucent refraction ribbon veil (non-data) */}
        <path
          data-testid="laser-sparkline-ribbon-veil"
          data-decorative="true"
          aria-hidden="true"
          d={ribbonVeilD}
          fill={`url(#${veilGradId})`}
        />

        {/* Decorative refraction filament 1 (strictly dimmer & thinner than real core) */}
        <path
          data-testid="laser-sparkline-filament-1"
          data-decorative="true"
          aria-hidden="true"
          d={filament1D}
          fill="none"
          stroke={filament1Color}
          strokeWidth="1.0"
          strokeOpacity="0.34"
          strokeLinecap="round"
        />

        {/* Decorative refraction filament 2 (strictly dimmer & thinner than real core) */}
        <path
          data-testid="laser-sparkline-filament-2"
          data-decorative="true"
          aria-hidden="true"
          d={filament2D}
          fill="none"
          stroke={filament2Color}
          strokeWidth="0.75"
          strokeOpacity="0.24"
          strokeLinecap="round"
        />

        {/* Real Price Layer 1: Soft volumetric plasma aura */}
        <path
          aria-hidden="true"
          d={realPathD}
          fill="none"
          stroke={`url(#${beamGradId})`}
          strokeWidth="4.0"
          strokeOpacity="0.34"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={`url(#${auraFilterId})`}
        />

        {/* Real Price Layer 2: Coherent primary laser beam */}
        <path
          data-testid="laser-sparkline-real-beam"
          d={realPathD}
          fill="none"
          stroke={`url(#${beamGradId})`}
          strokeWidth="2.0"
          strokeOpacity="0.98"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Real Price Layer 3: Brightest white-hot inner core */}
        <path
          data-testid="laser-sparkline-real-core"
          d={realPathD}
          fill="none"
          stroke={coreColor}
          strokeWidth="0.9"
          strokeOpacity="0.95"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Glowing photonic end orb pinned to latest exact real price */}
        <circle
          aria-hidden="true"
          cx={lastPt.x}
          cy={lastPt.y}
          r="4.4"
          fill={endColor}
          fillOpacity="0.3"
        />
        <circle
          data-testid="laser-sparkline-end-orb"
          cx={lastPt.x}
          cy={lastPt.y}
          r="2.2"
          fill={coreColor}
          stroke={endColor}
          strokeWidth="1.1"
        />
      </svg>
    </div>
  );
};
