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
 * Volumetric Laser Sparkline (Crystalline Pulse Waveguide v2).
 * Pure SVG — zero WebGL per card so 109+ watchlist cards render smoothly on mobile.
 *
 * Truth & optical hierarchy:
 * - Primary white-hot laser core tracks the EXACT real price series (brightest & thickest beam).
 * - Dashed optical reference rail marks previous close (when in-range) or session midpoint.
 * - 2 fluid prismatic refraction filaments + dual translucent iridescent ribbon veils give the
 *   3D light-trapped-in-crystal wave look; they are strictly dimmer/thinner than the real core
 *   and pinned to exact endpoints so they never distort or masquerade as price data.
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
            ? "relative w-full h-[34px] flex flex-col items-center justify-center px-1"
            : "relative w-full max-w-[200px] sm:max-w-[260px] md:max-w-[330px] h-[44px] flex flex-col items-center justify-center px-2"
        }
        onClick={onClick}
        title={
          isQuotePending
            ? formatQuoteDelayedLabel(lastUpdatedIso)
            : "Live sparkline awaiting additional ticks"
        }
      >
        <div className="w-full flex items-center gap-1.5">
          <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-cyan-300/45 to-[#00f5d4]/45" />
          <span className="text-[9.5px] font-mono font-bold tracking-[0.12em] text-cyan-200/90 whitespace-nowrap">
            {isQuotePending ? "Quote delayed" : "1-TICK LIVE"}
          </span>
          <span className="h-[1px] flex-1 bg-gradient-to-r from-[#00f5d4]/45 via-cyan-300/45 to-transparent" />
        </div>
        <svg viewBox="0 0 220 12" className="w-full h-3 mt-0.5 overflow-visible" aria-hidden="true">
          <line
            x1="4"
            y1="6"
            x2="216"
            y2="6"
            stroke="rgba(125, 211, 252, 0.38)"
            strokeWidth="1"
            strokeDasharray="3 5"
          />
          <circle cx="110" cy="6" r="2.4" fill="#38bdf8" />
        </svg>
      </div>
    );
  }

  const chartWidth = isPortrait ? 280 : 250;
  const chartHeight = isPortrait ? 52 : 56;
  const padY = isPortrait ? 11 : 12;
  const padX = 5;

  const minVal = Math.min(...prices);
  const maxVal = Math.max(...prices);
  const range = maxVal - minVal || 1;
  const usableHeight = chartHeight - 2 * padY;
  const usableWidth = chartWidth - 2 * padX - 6;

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

  // Fluid sweeping decorative refraction filaments (strictly decorative — damped sine envelope pinned to 0 at endpoints)
  const amp1 = isPortrait ? 10.5 : 11.5;
  const amp2 = isPortrait ? 8.2 : 9.2;
  const filament1Points: Point2D[] = realPoints.map((pt, idx) => {
    const t = idx / Math.max(1, realPoints.length - 1);
    const envelope = Math.sin(t * Math.PI);
    const wave = Math.sin(t * Math.PI * 2.2 + 0.35) * amp1 * envelope;
    return {
      x: pt.x,
      y: Math.min(chartHeight - 2, Math.max(2, pt.y + wave)),
    };
  });

  const filament2Points: Point2D[] = realPoints.map((pt, idx) => {
    const t = idx / Math.max(1, realPoints.length - 1);
    const envelope = Math.sin(t * Math.PI);
    const wave = Math.cos(t * Math.PI * 1.75 + 0.65) * amp2 * envelope;
    return {
      x: pt.x,
      y: Math.min(chartHeight - 2, Math.max(2, pt.y - wave)),
    };
  });

  const filament1D = buildMonotoneSpline(filament1Points);
  const filament2D = buildMonotoneSpline(filament2Points);

  // Dual translucent iridescent ribbon veils weaving around the real price curve
  const reverseF1 = [...filament1Points]
    .reverse()
    .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const ribbonVeil1D = `${realPathD} ${reverseF1} Z`;

  const reverseF2 = [...filament2Points]
    .reverse()
    .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const ribbonVeil2D = `${realPathD} ${reverseF2} Z`;

  const lastPt = realPoints[realPoints.length - 1];
  const areaD = `${realPathD} L ${lastPt.x.toFixed(1)} ${(chartHeight - padY + 4).toFixed(1)} L ${padX.toFixed(1)} ${(chartHeight - padY + 4).toFixed(1)} Z`;

  const safeSym = symbol.replace(/[^a-zA-Z0-9_-]/g, "");
  const idSuffix = `${safeSym}-${uid}-${variant}`;
  const beamGradId = `laserBeam-${idSuffix}`;
  const areaGradId = `laserArea-${idSuffix}`;
  const veilGrad1Id = `laserVeil1-${idSuffix}`;
  const veilGrad2Id = `laserVeil2-${idSuffix}`;
  const fil2GradId = `laserFil2-${idSuffix}`;
  const auraFilterId = `laserAura-${idSuffix}`;

  // Positive: electric ice cyan -> luminous teal -> emerald with violet-sapphire crystal dispersion.
  // Negative: vivid crimson/rose beam with iridescent amethyst-rose refraction filaments.
  const startColor = isPositive ? "#38bdf8" : "#f43f5e";
  const midColor = isPositive ? "#00f5d4" : "#fb7185";
  const endColor = isPositive ? "#00ff9d" : "#e11d48";
  const coreColor = isPositive ? "#f4fffe" : "#fff1f2";
  const filament1Color = isPositive ? "#38bdf8" : "#fb7185";
  const prismAccentA = isPositive ? "#818cf8" : "#c084fc";
  const prismAccentB = isPositive ? "#2dd4bf" : "#fb7185";

  return (
    <div
      data-testid={`stock-card-sparkline-${variant}`}
      className={
        isPortrait
          ? "relative w-full h-[52px] flex items-center justify-center overflow-visible"
          : "relative w-full max-w-[220px] sm:max-w-[290px] md:max-w-[360px] h-[56px] flex items-center justify-center overflow-visible"
      }
      onClick={onClick}
      title="Volumetric Laser Sparkline • Real price core • Tap to open full chart"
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
            <stop offset="48%" stopColor={midColor} />
            <stop offset="100%" stopColor={endColor} />
          </linearGradient>
          <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={midColor} stopOpacity="0.22" />
            <stop offset="55%" stopColor={startColor} stopOpacity="0.06" />
            <stop offset="100%" stopColor={startColor} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={veilGrad1Id} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={startColor} stopOpacity="0.28" />
            <stop offset="45%" stopColor={prismAccentA} stopOpacity="0.26" />
            <stop offset="100%" stopColor={endColor} stopOpacity="0.3" />
          </linearGradient>
          <linearGradient id={veilGrad2Id} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={prismAccentA} stopOpacity="0.24" />
            <stop offset="55%" stopColor={midColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={prismAccentB} stopOpacity="0.2" />
          </linearGradient>
          <linearGradient id={fil2GradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={prismAccentA} />
            <stop offset="52%" stopColor={isPositive ? "#c084fc" : "#e879f9"} />
            <stop offset="100%" stopColor={prismAccentB} />
          </linearGradient>
          <filter id={auraFilterId} x="-15%" y="-55%" width="130%" height="210%">
            <feGaussianBlur stdDeviation="2.1" result="laserBlur" />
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
          stroke="rgba(186, 230, 253, 0.34)"
          strokeWidth="0.9"
          strokeDasharray="3 4.5"
        />

        {/* Luminous area wash under real price curve */}
        <path d={areaD} fill={`url(#${areaGradId})`} aria-hidden="true" />

        {/* Decorative translucent iridescent ribbon veils (non-data) */}
        <path
          data-testid="laser-sparkline-ribbon-veil"
          data-decorative="true"
          aria-hidden="true"
          d={ribbonVeil1D}
          fill={`url(#${veilGrad1Id})`}
        />
        <path
          data-decorative="true"
          aria-hidden="true"
          d={ribbonVeil2D}
          fill={`url(#${veilGrad2Id})`}
        />

        {/* Decorative refraction filament 1 (strictly dimmer & thinner than real beam) */}
        <path
          data-testid="laser-sparkline-filament-1"
          data-decorative="true"
          aria-hidden="true"
          d={filament1D}
          fill="none"
          stroke={filament1Color}
          strokeWidth="1.35"
          strokeOpacity="0.68"
          strokeLinecap="round"
        />

        {/* Decorative prismatic refraction filament 2 (iridescent violet-cyan crystal dispersion) */}
        <path
          data-testid="laser-sparkline-filament-2"
          data-decorative="true"
          aria-hidden="true"
          d={filament2D}
          fill="none"
          stroke={`url(#${fil2GradId})`}
          strokeWidth="1.1"
          strokeOpacity="0.58"
          strokeLinecap="round"
        />

        {/* Real Price Layer 1: Tight volumetric plasma aura (never washes out weaving filaments) */}
        <path
          aria-hidden="true"
          d={realPathD}
          fill="none"
          stroke={`url(#${beamGradId})`}
          strokeWidth="4.6"
          strokeOpacity="0.34"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={`url(#${auraFilterId})`}
        />

        {/* Real Price Layer 2: Coherent primary laser beam (thickest & brightest) */}
        <path
          data-testid="laser-sparkline-real-beam"
          d={realPathD}
          fill="none"
          stroke={`url(#${beamGradId})`}
          strokeWidth="2.4"
          strokeOpacity="1.0"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Real Price Layer 3: Brightest white-hot photonic inner core */}
        <path
          data-testid="laser-sparkline-real-core"
          d={realPathD}
          fill="none"
          stroke={coreColor}
          strokeWidth="1.25"
          strokeOpacity="0.98"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Glowing photonic end orb pinned to latest exact real price */}
        <circle
          aria-hidden="true"
          cx={lastPt.x}
          cy={lastPt.y}
          r="6.2"
          fill={endColor}
          fillOpacity="0.34"
        />
        <circle
          data-testid="laser-sparkline-end-orb"
          cx={lastPt.x}
          cy={lastPt.y}
          r="2.6"
          fill={coreColor}
          stroke={endColor}
          strokeWidth="1.35"
        />
      </svg>
    </div>
  );
};
