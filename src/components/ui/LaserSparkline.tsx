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
 * Volumetric Laser Sparkline (Crystalline Pulse Waveguide v6).
 * Pure lightweight SVG — zero WebGL and zero <feGaussianBlur> per card so 109+
 * watchlist cards scroll smoothly at 60fps on mobile and desktop.
 *
 * Truth & optical hierarchy:
 * - Primary white-hot laser core tracks the EXACT real price series (brightest & thickest beam).
 * - Multi-layer concentric outer glow strokes create a razor-sharp laser bloom without GPU blur overhead.
 * - Dashed optical reference rail marks previous close (when in-range) or session midpoint.
 * - Decorative refraction filaments (aria-hidden, data-decorative) are strictly dimmer/thinner than
 *   the real core and pinned cleanly to exact endpoints.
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
            ? "relative w-full h-[38px] flex flex-col items-center justify-center px-1"
            : "relative w-full max-w-[240px] sm:max-w-[310px] md:max-w-[400px] h-[52px] flex flex-col items-center justify-center px-2"
        }
        onClick={onClick}
        title={
          isQuotePending
            ? formatQuoteDelayedLabel(lastUpdatedIso)
            : "Live sparkline awaiting additional ticks"
        }
      >
        <div className="w-full flex items-center gap-1.5">
          <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-sky-300/45 to-[#38bdf8]/55" />
          <span className="text-[9.5px] font-mono font-bold tracking-[0.1em] text-[#BAE6FD] whitespace-nowrap">
            {isQuotePending ? "Quote delayed" : "1-TICK LIVE"}
          </span>
          <span className="h-[1px] flex-1 bg-gradient-to-r from-[#38bdf8]/55 via-sky-300/45 to-transparent" />
        </div>
        <svg viewBox="0 0 220 12" className="w-full h-3 mt-0.5 overflow-visible" aria-hidden="true">
          <line
            x1="4"
            y1="6"
            x2="216"
            y2="6"
            stroke="rgba(186, 230, 253, 0.36)"
            strokeWidth="1"
            strokeDasharray="3 5"
          />
          <circle cx="110" cy="6" r="2.5" fill="#7dd3fc" />
        </svg>
      </div>
    );
  }

  const chartWidth = isPortrait ? 280 : 260;
  const chartHeight = isPortrait ? 64 : 70;
  const padY = isPortrait ? 15 : 16;
  const padX = 5;

  const minVal = Math.min(...prices);
  const maxVal = Math.max(...prices);
  const range = maxVal - minVal || 1;
  const usableHeight = chartHeight - 2 * padY;
  const usableWidth = chartWidth - 2 * padX - 9;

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

  // Subtle crossing refraction filaments (strictly fainter and thinner than real core, pinned to endpoints)
  const amp1 = isPortrait ? 11.5 : 12.5;
  const amp2 = isPortrait ? 9.5 : 10.5;
  const amp3 = isPortrait ? 6.5 : 7.5;

  const filament1Points: Point2D[] = realPoints.map((pt, idx) => {
    const t = idx / Math.max(1, realPoints.length - 1);
    const envelope = Math.sin(t * Math.PI);
    const wave = Math.sin(t * Math.PI * 1.85 + 0.3) * amp1 * envelope;
    return {
      x: pt.x,
      y: Math.min(chartHeight - 3, Math.max(3, pt.y + wave)),
    };
  });

  const filament2Points: Point2D[] = realPoints.map((pt, idx) => {
    const t = idx / Math.max(1, realPoints.length - 1);
    const envelope = Math.sin(t * Math.PI);
    const wave = Math.cos(t * Math.PI * 1.5 + 0.55) * amp2 * envelope;
    return {
      x: pt.x,
      y: Math.min(chartHeight - 3, Math.max(3, pt.y - wave)),
    };
  });

  const filament3Points: Point2D[] = realPoints.map((pt, idx) => {
    const t = idx / Math.max(1, realPoints.length - 1);
    const envelope = Math.sin(t * Math.PI);
    const wave = Math.sin(t * Math.PI * 2.5 + 1.35) * amp3 * envelope;
    return {
      x: pt.x,
      y: Math.min(chartHeight - 3, Math.max(3, pt.y + wave)),
    };
  });

  const filament1D = buildMonotoneSpline(filament1Points);
  const filament2D = buildMonotoneSpline(filament2Points);
  const filament3D = buildMonotoneSpline(filament3Points);

  // Subtle translucent caustic silk veils bridging refraction filaments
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
  const areaD = `${realPathD} L ${lastPt.x.toFixed(1)} ${(chartHeight - padY + 9).toFixed(1)} L ${padX.toFixed(1)} ${(chartHeight - padY + 9).toFixed(1)} Z`;

  const safeSym = symbol.replace(/[^a-zA-Z0-9_-]/g, "");
  const idSuffix = `${safeSym}-${uid}-${variant}`;
  const beamGradId = `laserBeam-${idSuffix}`;
  const areaGradId = `laserArea-${idSuffix}`;
  const veilGrad1Id = `laserVeil1-${idSuffix}`;
  const veilGrad2Id = `laserVeil2-${idSuffix}`;
  const fil1GradId = `laserFil1-${idSuffix}`;
  const fil2GradId = `laserFil2-${idSuffix}`;
  const orbGlowGradId = `laserOrb-${idSuffix}`;

  // Strict palette:
  // - Positive: electric ice cyan -> luminous teal -> emerald
  // - Gold identity ONLY for positive $GLD (never amber blocks elsewhere)
  // - True negative ALWAYS renders crimson red (#f43f5e)
  const isGoldIdentity = symbol.trim().toUpperCase() === "GLD" && isPositive;
  const startColor = !isPositive
    ? "#f43f5e"
    : isGoldIdentity
      ? "#fde047"
      : "#38bdf8";
  const midColor = !isPositive
    ? "#fb7185"
    : isGoldIdentity
      ? "#facc15"
      : "#00f5d4";
  const endColor = !isPositive
    ? "#e11d48"
    : isGoldIdentity
      ? "#eab308"
      : "#10b981";
  const coreColor = !isPositive
    ? "#fff5f7"
    : isGoldIdentity
      ? "#fefce8"
      : "#ffffff";
  const prismAccentA = !isPositive
    ? "#f43f5e"
    : isGoldIdentity
      ? "#fef08a"
      : "#38bdf8";
  const prismAccentMid = !isPositive
    ? "#fb7185"
    : isGoldIdentity
      ? "#facc15"
      : "#2dd4bf";
  const prismAccentB = !isPositive
    ? "#fda4af"
    : isGoldIdentity
      ? "#fde68a"
      : "#34d399";

  return (
    <div
      data-testid={`stock-card-sparkline-${variant}`}
      className={
        isPortrait
          ? "relative w-full h-[64px] flex items-center justify-center overflow-visible"
          : "relative w-full max-w-[260px] sm:max-w-[330px] md:max-w-[430px] h-[70px] flex items-center justify-center overflow-visible"
      }
      onClick={onClick}
      title="Volumetric Laser Sparkline • Real price core • Tap to open full chart"
    >
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        preserveAspectRatio="none"
        className="laser-sparkline-svg w-full h-full overflow-visible z-10"
        role="img"
        aria-label={`${symbol} price trend sparkline`}
      >
        <defs>
          <linearGradient id={beamGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={startColor} />
            <stop offset="50%" stopColor={midColor} />
            <stop offset="100%" stopColor={endColor} />
          </linearGradient>
          <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={midColor} stopOpacity="0.22" />
            <stop offset="52%" stopColor={startColor} stopOpacity="0.07" />
            <stop offset="100%" stopColor={startColor} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={veilGrad1Id} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={startColor} stopOpacity="0.16" />
            <stop offset="48%" stopColor={prismAccentA} stopOpacity="0.14" />
            <stop offset="100%" stopColor={endColor} stopOpacity="0.16" />
          </linearGradient>
          <linearGradient id={veilGrad2Id} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={prismAccentA} stopOpacity="0.12" />
            <stop offset="50%" stopColor={prismAccentMid} stopOpacity="0.1" />
            <stop offset="100%" stopColor={prismAccentB} stopOpacity="0.11" />
          </linearGradient>
          <linearGradient id={fil1GradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={startColor} />
            <stop offset="52%" stopColor={isGoldIdentity ? "#fef08a" : "#7dd3fc"} />
            <stop offset="100%" stopColor={endColor} />
          </linearGradient>
          <linearGradient id={fil2GradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={prismAccentA} />
            <stop offset="48%" stopColor={prismAccentMid} />
            <stop offset="100%" stopColor={prismAccentB} />
          </linearGradient>
          <radialGradient id={orbGlowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={coreColor} stopOpacity="0.98" />
            <stop offset="32%" stopColor={midColor} stopOpacity="0.72" />
            <stop offset="68%" stopColor={endColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={endColor} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Optical previous-close / midpoint dashed reference rail */}
        <line
          data-testid="laser-sparkline-reference-rail"
          x1={padX}
          y1={refY.toFixed(1)}
          x2={chartWidth - padX}
          y2={refY.toFixed(1)}
          stroke="rgba(186, 230, 253, 0.36)"
          strokeWidth="0.95"
          strokeDasharray="3.5 5"
        />

        {/* Luminous area wash under real price curve */}
        <path d={areaD} fill={`url(#${areaGradId})`} aria-hidden="true" />

        {/* Subtle translucent caustic silk veils (non-data) */}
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
          stroke={`url(#${fil1GradId})`}
          strokeWidth="1.05"
          strokeOpacity="0.4"
          strokeLinecap="round"
        />

        {/* Decorative refraction filament 2 (strictly dimmer & thinner than real beam) */}
        <path
          data-testid="laser-sparkline-filament-2"
          data-decorative="true"
          aria-hidden="true"
          d={filament2D}
          fill="none"
          stroke={`url(#${fil2GradId})`}
          strokeWidth="0.9"
          strokeOpacity="0.32"
          strokeLinecap="round"
        />

        {/* Decorative refraction filament 3: delicate shimmering harmonic strand */}
        <path
          data-decorative="true"
          aria-hidden="true"
          d={filament3D}
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="0.65"
          strokeOpacity="0.24"
          strokeLinecap="round"
        />

        {/* Real Price Layer 1: Wide low-opacity volumetric laser halo (zero feGaussianBlur for 60fps scroll) */}
        <path
          aria-hidden="true"
          d={realPathD}
          fill="none"
          stroke={`url(#${beamGradId})`}
          strokeWidth="10.5"
          strokeOpacity="0.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Real Price Layer 2: Tighter luminous plasma sheath */}
        <path
          aria-hidden="true"
          d={realPathD}
          fill="none"
          stroke={`url(#${beamGradId})`}
          strokeWidth="5.8"
          strokeOpacity="0.36"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Real Price Layer 3: Coherent primary laser beam (thickest & brightest saturated curve) */}
        <path
          data-testid="laser-sparkline-real-beam"
          d={realPathD}
          fill="none"
          stroke={`url(#${beamGradId})`}
          strokeWidth="2.9"
          strokeOpacity="1.0"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Real Price Layer 4: Brightest white-hot photonic inner core */}
        <path
          data-testid="laser-sparkline-real-core"
          d={realPathD}
          fill="none"
          stroke={coreColor}
          strokeWidth="1.6"
          strokeOpacity="1.0"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Radiant photonic end orb pinned to latest exact real price */}
        <circle
          aria-hidden="true"
          cx={lastPt.x}
          cy={lastPt.y}
          r="11.5"
          fill={`url(#${orbGlowGradId})`}
        />
        <circle
          aria-hidden="true"
          cx={lastPt.x}
          cy={lastPt.y}
          r="5.6"
          fill={midColor}
          fillOpacity="0.46"
        />
        <circle
          data-testid="laser-sparkline-end-orb"
          cx={lastPt.x}
          cy={lastPt.y}
          r="3.2"
          fill={coreColor}
          stroke={endColor}
          strokeWidth="1.4"
        />
      </svg>
    </div>
  );
};
