import React, { useEffect, useRef } from "react";
import { Lock, ShieldAlert, Sparkles, Zap } from "lucide-react";
import type {
  ArenaCoreVisualState,
  ArenaTendrilMetric,
  ArenaTendrilTarget,
} from "./arenaCoreState";

export const ARENA_TENDRIL_MIN_FRAME_MS = 30; // ~33fps throttled rAF cap

function formatCoreTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export interface ArenaCrystalCoreProps {
  coreState: ArenaCoreVisualState;
  sbIq: number;
  equity: number;
  pnlPct: number;
  remainingSeconds: number;
  variant: "desktop" | "mobile";
  coreAnchorRef?: React.RefObject<HTMLDivElement | null>;
  reducedMotion?: boolean;
}

/**
 * Original Stock Bloc Crystal Core:
 * Dark clear HoloGlass prism with diamond facets, pulsing rings, subtle alien-glitch
 * chromatic edge, and live SB IQ / Paper Equity / 90s Timer readouts.
 */
export const ArenaCrystalCore: React.FC<ArenaCrystalCoreProps> = ({
  coreState,
  sbIq,
  equity,
  pnlPct,
  remainingSeconds,
  variant,
  coreAnchorRef,
  reducedMotion = false,
}) => {
  const pulseDurationSec = Math.max(0.75, Math.min(3.2, 2.4 / coreState.corePulseSpeed));
  const shakeClass =
    !reducedMotion && coreState.shouldShake ? "sb-arena-core-trap-shake" : "";
  const isCompactMobile = variant === "mobile";

  const orbSize = isCompactMobile ? 42 : 76;

  const coreStyle = {
    "--core-rgb": coreState.rgbTuple,
    "--core-hex": coreState.colorHex,
    "--core-secondary": coreState.secondaryHex,
    "--core-pulse-dur": `${pulseDurationSec.toFixed(2)}s`,
  } as React.CSSProperties;

  const crystalOrbSvg = (
    <div
      ref={coreAnchorRef}
      className="relative flex items-center justify-center shrink-0"
      style={{ width: orbSize, height: orbSize }}
      data-testid={isCompactMobile ? "arena-core-orb-mobile" : "arena-core-orb-desktop"}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full overflow-visible"
        role="img"
        aria-label={`Stock Bloc Arena Crystal Core — ${coreState.label}`}
      >
        <defs>
          <radialGradient id={`sbCoreAura-${variant}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={coreState.colorHex} stopOpacity="0.62" />
            <stop offset="52%" stopColor={coreState.secondaryHex} stopOpacity="0.18" />
            <stop offset="100%" stopColor={coreState.colorHex} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`sbCoreFacetA-${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.58" />
            <stop offset="45%" stopColor={coreState.colorHex} stopOpacity="0.46" />
            <stop offset="100%" stopColor="#040c18" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id={`sbCoreFacetB-${variant}`} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={coreState.secondaryHex} stopOpacity="0.52" />
            <stop offset="60%" stopColor="#07162a" stopOpacity="0.88" />
            <stop offset="100%" stopColor={coreState.colorHex} stopOpacity="0.42" />
          </linearGradient>
        </defs>

        {/* Ambient Plasma Aura */}
        <circle cx="50" cy="50" r="46" fill={`url(#sbCoreAura-${variant})`} />

        {/* Outer Pulsing Telemetry Ring */}
        <circle
          cx="50"
          cy="50"
          r="43"
          fill="none"
          stroke={coreState.colorHex}
          strokeOpacity="0.48"
          strokeWidth="1.4"
          strokeDasharray="10 6 3 6"
          className={reducedMotion ? "" : "sb-arena-core-ring-outer"}
        />

        {/* Inner Counter-Rotating Precision Ring */}
        <circle
          cx="50"
          cy="50"
          r="34"
          fill="none"
          stroke={coreState.secondaryHex}
          strokeOpacity="0.72"
          strokeWidth="1.2"
          strokeDasharray="18 8"
          className={reducedMotion ? "" : "sb-arena-core-ring-inner"}
        />

        {/* Event-Driven Shockwave / Burst / Amber Discipline Lock Ring */}
        {coreState.shockwaveKind === "LIQUIDATION_RED" && (
          <circle
            cx="50"
            cy="50"
            r="38"
            fill="none"
            stroke="#f43f5e"
            strokeWidth="3.2"
            className={reducedMotion ? "" : "sb-arena-core-shockwave"}
            data-testid={`core-shockwave-${variant}`}
          />
        )}
        {coreState.shockwaveKind === "TAKE_PROFIT_GREEN" && (
          <circle
            cx="50"
            cy="50"
            r="38"
            fill="none"
            stroke="#10b981"
            strokeWidth="3.2"
            className={reducedMotion ? "" : "sb-arena-core-shockwave"}
            data-testid={`core-burst-${variant}`}
          />
        )}
        {coreState.shockwaveKind === "DISCIPLINE_CAP_LOCK" && (
          <polygon
            points="50,9 85,29 85,71 50,91 15,71 15,29"
            fill="rgba(245, 158, 11, 0.12)"
            stroke="#f59e0b"
            strokeWidth="2.2"
            strokeDasharray="6 3"
            className={reducedMotion ? "" : "sb-arena-core-lock-pulse"}
            data-testid={`core-discipline-lock-${variant}`}
          />
        )}

        {/* Alien Glitch Chromatic Edge Split (subtle cyan/crimson laser offset on crystal rim only) */}
        <polygon
          points="48.5,18 74.5,50 48.5,82 22.5,50"
          fill="none"
          stroke="rgba(0, 245, 212, 0.55)"
          strokeWidth="1"
        />
        <polygon
          points="51.5,18 77.5,50 51.5,82 25.5,50"
          fill="none"
          stroke="rgba(244, 63, 94, 0.42)"
          strokeWidth="1"
        />

        {/* Faceted Dark Crystal Octahedron Core */}
        <g className={reducedMotion ? "" : "sb-arena-core-prism"}>
          <polygon
            points="50,18 76,50 50,50"
            fill={`url(#sbCoreFacetA-${variant})`}
            stroke="rgba(255,255,255,0.65)"
            strokeWidth="0.9"
          />
          <polygon
            points="50,18 24,50 50,50"
            fill={`url(#sbCoreFacetB-${variant})`}
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="0.9"
          />
          <polygon
            points="50,82 76,50 50,50"
            fill={`url(#sbCoreFacetB-${variant})`}
            stroke={coreState.colorHex}
            strokeWidth="1.1"
          />
          <polygon
            points="50,82 24,50 50,50"
            fill={`url(#sbCoreFacetA-${variant})`}
            stroke={coreState.secondaryHex}
            strokeWidth="1.1"
          />
          {/* Razor diamond specular ridge */}
          <line
            x1="50"
            y1="18"
            x2="50"
            y2="82"
            stroke="rgba(255,255,255,0.68)"
            strokeWidth="0.9"
          />
          <line
            x1="24"
            y1="50"
            x2="76"
            y2="50"
            stroke={coreState.colorHex}
            strokeOpacity="0.85"
            strokeWidth="0.9"
          />
          {/* Central Luminous Singularity */}
          <circle cx="50" cy="50" r="6.2" fill="#ffffff" />
          <circle cx="50" cy="50" r="10.5" fill={coreState.colorHex} fillOpacity="0.45" />
        </g>
      </svg>
    </div>
  );

  if (isCompactMobile) {
    return (
      <div
        style={coreStyle}
        data-testid="arena-crystal-core-mobile"
        data-core-mode={coreState.mode}
        data-core-color={coreState.colorHex}
        className={`sb-arena-core-shell ${shakeClass} rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2.5 text-white`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {crystalOrbSvg}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="text-[9.5px] font-mono font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded border whitespace-nowrap inline-flex items-center gap-1 max-w-full truncate"
                style={{
                  borderColor: `${coreState.colorHex}99`,
                  backgroundColor: `rgba(${coreState.rgbTuple}, 0.18)`,
                  color: "#ffffff",
                }}
              >
                {coreState.isLocked && <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />}
                <span className="truncate">{coreState.label}</span>
              </span>
            </div>
            <div className="text-[10px] font-mono text-slate-300 tabular-nums whitespace-nowrap mt-0.5">
              PAPER SIM · <span className="text-[#00f5d4] font-bold">{formatCoreTimer(remainingSeconds)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 font-mono shrink-0 text-right">
          <div>
            <div className="text-[8.5px] uppercase tracking-wider text-slate-400 leading-none">
              SB IQ
            </div>
            <div
              className="text-sm font-extrabold tabular-nums leading-tight"
              style={{ color: coreState.colorHex }}
            >
              {sbIq}
            </div>
          </div>
          <div className="border-l border-white/15 pl-2">
            <div className="text-[8.5px] uppercase tracking-wider text-slate-400 leading-none">
              PAPER
            </div>
            <div className="text-xs font-extrabold tabular-nums text-white leading-tight">
              ${Math.round(equity / 1000)}k
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={coreStyle}
      data-testid="arena-crystal-core-desktop"
      data-core-mode={coreState.mode}
      data-core-color={coreState.colorHex}
      className={`sb-arena-core-shell ${shakeClass} rounded-xl p-2.5 space-y-2 text-white`}
    >
      {/* Top Status Strip */}
      <div className="flex items-center justify-between gap-1.5 border-b border-white/10 pb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{
              backgroundColor: coreState.colorHex,
              boxShadow: `0 0 10px ${coreState.colorHex}`,
            }}
          />
          <span className="text-[10.5px] font-mono font-extrabold uppercase tracking-[0.14em] text-white truncate">
            Arena Core
          </span>
        </div>
        <span
          className="text-[9.5px] font-mono font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0 inline-flex items-center gap-1"
          style={{
            borderColor: `${coreState.colorHex}aa`,
            backgroundColor: `rgba(${coreState.rgbTuple}, 0.2)`,
            color: "#ffffff",
          }}
        >
          {coreState.isLocked ? (
            <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          ) : coreState.mode === "TRAP_WARNING" || coreState.mode === "LIQUIDATION" ? (
            <ShieldAlert className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          ) : coreState.mode === "TAKE_PROFIT" ? (
            <Zap className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          ) : (
            <Sparkles className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          )}
          <span>{coreState.label}</span>
        </span>
      </div>

      {/* Central Faceted Crystal Orb + Live SB IQ / Equity / Timer */}
      <div className="flex items-center gap-2.5">
        {crystalOrbSvg}

        <div className="flex-1 min-w-0 space-y-1 font-mono">
          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-md border border-white/10 bg-[#030916]/90 px-2 py-1">
              <div className="text-[9px] uppercase tracking-wider text-slate-400 leading-none">
                SB IQ
              </div>
              <div
                className="text-base font-extrabold tabular-nums leading-tight mt-0.5"
                style={{ color: coreState.colorHex }}
              >
                {sbIq}
              </div>
            </div>
            <div className="rounded-md border border-white/10 bg-[#030916]/90 px-2 py-1">
              <div className="text-[9px] uppercase tracking-wider text-slate-400 leading-none">
                Clock
              </div>
              <div className="text-base font-extrabold tabular-nums text-white leading-tight mt-0.5">
                {formatCoreTimer(remainingSeconds)}
              </div>
            </div>
          </div>

          <div className="rounded-md border border-white/10 bg-[#030916]/90 px-2 py-1 flex items-baseline justify-between gap-1">
            <span className="text-[9px] uppercase tracking-wider text-slate-400">
              Paper
            </span>
            <span className="text-xs font-extrabold tabular-nums text-white truncate">
              ${equity.toLocaleString("en-US", { maximumFractionDigits: 0 })}
              <span
                className={`ml-1 text-[10px] ${
                  pnlPct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                }`}
              >
                ({pnlPct >= 0 ? "+" : ""}
                {pnlPct.toFixed(1)}%)
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Tendril Telemetry Micro-Bars (Signal / Velocity / Rivals / Lessons) */}
      <div className="grid grid-cols-4 gap-1.5 pt-0.5 font-mono text-[8.5px] uppercase text-slate-300">
        {(
          [
            ["SIG", coreState.drivers.signalStrength],
            ["VEL", coreState.drivers.priceVelocity],
            ["RIV", coreState.drivers.rivalEquityDelta],
            ["LES", coreState.drivers.lessonActivity],
          ] as const
        ).map(([tag, val]) => (
          <div
            key={tag}
            className="rounded border border-white/10 bg-[#030916]/85 px-1.5 py-1 space-y-1 min-w-0"
          >
            <div className="flex items-center justify-between gap-0.5 leading-none">
              <span className="text-slate-400">{tag}</span>
              <span className="tabular-nums font-bold text-white">{Math.round(val * 100)}</span>
            </div>
            <div className="h-1 w-full rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(10, Math.round(val * 100))}%`,
                  backgroundColor: coreState.colorHex,
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-1 text-[9.5px] font-mono text-slate-300 pt-0.5 border-t border-white/10">
        <span className="truncate">{coreState.sublabel}</span>
        <span className="text-[#00f5d4] font-bold shrink-0">SIM</span>
      </div>
    </div>
  );
};

interface TendrilPoint {
  x: number;
  y: number;
}

interface TendrilLayout {
  width: number;
  height: number;
  isCompact: boolean;
  origin: TendrilPoint;
  targets: Record<ArenaTendrilTarget, TendrilPoint>;
}

function cubicPoint(
  p0: TendrilPoint,
  p1: TendrilPoint,
  p2: TendrilPoint,
  p3: TendrilPoint,
  t: number
): TendrilPoint {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(0, 245, 212, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface ArenaTendrilCanvasProps {
  containerRef: React.RefObject<HTMLElement | null>;
  coreDesktopRef: React.RefObject<HTMLDivElement | null>;
  coreMobileRef: React.RefObject<HTMLDivElement | null>;
  chartRef: React.RefObject<HTMLDivElement | null>;
  feedRef: React.RefObject<HTMLDivElement | null>;
  leaderboardRef: React.RefObject<HTMLDivElement | null>;
  mobileLeaderboardRef: React.RefObject<HTMLDivElement | null>;
  deckRef: React.RefObject<HTMLDivElement | null>;
  coreState: ArenaCoreVisualState;
  reducedMotion?: boolean;
  layoutKey?: string;
}

/**
 * Throttled HTML5 Canvas Laser Tendril Visualizer:
 * Connects the Stock Bloc Arena Core to the Chart, Order Book / Lesson Feed,
 * Rival Leaderboard, and Execution Deck.
 * Pauses automatically when offscreen, when document is hidden, or under prefers-reduced-motion.
 */
export const ArenaTendrilCanvas: React.FC<ArenaTendrilCanvasProps> = ({
  containerRef,
  coreDesktopRef,
  coreMobileRef,
  chartRef,
  feedRef,
  leaderboardRef,
  mobileLeaderboardRef,
  deckRef,
  coreState,
  reducedMotion = false,
  layoutKey = "",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<ArenaCoreVisualState>(coreState);
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  const layoutRef = useRef<TendrilLayout | null>(null);
  const measureLayoutRef = useRef<(() => void) | null>(null);
  const shockStartRef = useRef<number>(0);
  const prevShockKindRef = useRef<string>("NONE");

  stateRef.current = coreState;
  reducedMotionRef.current = reducedMotion;

  useEffect(() => {
    if (
      coreState.shockwaveKind !== "NONE" &&
      coreState.shockwaveKind !== prevShockKindRef.current
    ) {
      shockStartRef.current =
        typeof performance !== "undefined" ? performance.now() : Date.now();
    }
    prevShockKindRef.current = coreState.shockwaveKind;
  }, [coreState.shockwaveKind]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const isUnmockedJsdom =
      typeof navigator !== "undefined" &&
      /jsdom/i.test(navigator.userAgent) &&
      !("mock" in canvas.getContext);
    if (isUnmockedJsdom) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      return;
    }
    if (!ctx) return;

    let rafId: number | null = null;
    let isDisposed = false;
    let isInView = true;
    let isDocVisible =
      typeof document === "undefined" ? true : document.visibilityState !== "hidden";
    let lastDrawMs = 0;
    let phaseSeconds = 0;

    const measureLayout = () => {
      const box = container.getBoundingClientRect();
      const width = Math.max(1, Math.round(box.width));
      const height = Math.max(1, Math.round(box.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      const isCompact = width < 960;
      const toLocal = (el: HTMLElement | null, anchorX: number, anchorY: number): TendrilPoint | null => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return null;
        return {
          x: r.left - box.left + r.width * anchorX,
          y: r.top - box.top + r.height * anchorY,
        };
      };

      const desktopOrigin = toLocal(coreDesktopRef.current, 0.5, 0.5);
      const mobileOrigin = toLocal(coreMobileRef.current, 0.5, 0.5);
      const origin: TendrilPoint =
        desktopOrigin ??
        mobileOrigin ?? {
          x: isCompact ? width * 0.14 : width * 0.14,
          y: isCompact ? 72 : 165,
        };

      const chartTarget =
        toLocal(chartRef.current, isCompact ? 0.5 : 0.04, isCompact ? 0.08 : 0.42) ?? {
          x: isCompact ? width * 0.5 : width * 0.36,
          y: isCompact ? height * 0.28 : height * 0.3,
        };

      const activeBoardEl =
        isCompact && mobileLeaderboardRef.current
          ? mobileLeaderboardRef.current
          : leaderboardRef.current;
      const leaderboardTarget =
        toLocal(activeBoardEl, isCompact ? 0.84 : 0.04, isCompact ? 0.18 : 0.25) ?? {
          x: isCompact ? width * 0.8 : width * 0.76,
          y: isCompact ? height * 0.62 : height * 0.24,
        };

      const feedTarget =
        toLocal(feedRef.current, isCompact ? 0.24 : 0.34, 0.08) ?? {
          x: width * 0.32,
          y: height * 0.9,
        };

      const deckLocal = toLocal(deckRef.current, isCompact ? 0.5 : 0.05, 0.32);
      const deckTarget: TendrilPoint =
        deckLocal && deckLocal.y <= height + 40
          ? deckLocal
          : {
              x: isCompact ? width * 0.5 : width * 0.38,
              y: isCompact ? height * 0.96 : height * 0.72,
            };

      layoutRef.current = {
        width,
        height,
        isCompact,
        origin,
        targets: {
          chart: chartTarget,
          leaderboard: leaderboardTarget,
          feed: feedTarget,
          deck: deckTarget,
        },
      };
    };

    const drawFrame = (nowMs: number, staticOnly: boolean) => {
      if (!ctx || isDisposed) return;
      const layout = layoutRef.current;
      if (!layout) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, layout.width, layout.height);

      const currentState = stateRef.current;
      const baseOpacity = layout.isCompact ? 0.46 : 0.9;
      const origin = layout.origin;

      // 1. Subtle Ambient Core Halo behind Core anchor
      const auraRadius = layout.isCompact ? 62 : 118;
      const auraGrad = ctx.createRadialGradient(
        origin.x,
        origin.y,
        4,
        origin.x,
        origin.y,
        auraRadius
      );
      auraGrad.addColorStop(0, hexToRgba(currentState.colorHex, 0.28 * baseOpacity));
      auraGrad.addColorStop(0.55, hexToRgba(currentState.secondaryHex, 0.09 * baseOpacity));
      auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, auraRadius, 0, Math.PI * 2);
      ctx.fill();

      // 2. Render 4 Organic Laser Tendrils from Core -> [Chart, Leaderboard, Feed, Deck]
      const orderedTargets: ArenaTendrilTarget[] = ["chart", "leaderboard", "feed", "deck"];
      const bendSigns: Record<ArenaTendrilTarget, number> = {
        chart: -1,
        leaderboard: -0.75,
        feed: 1,
        deck: 0.85,
      };

      ctx.globalCompositeOperation = "lighter";

      orderedTargets.forEach((targetKey, idx) => {
        const metric: ArenaTendrilMetric = currentState.tendrils[targetKey];
        const dest = layout.targets[targetKey];
        const dx = dest.x - origin.x;
        const dy = dest.y - origin.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) return;

        const nx = -dy / dist;
        const ny = dx / dist;
        const drift = staticOnly
          ? 0
          : Math.sin(phaseSeconds * metric.pulseSpeed * 1.6 + idx * 1.5) *
            (layout.isCompact ? 8 : 16);
        const arcBow = Math.min(dist * 0.16, layout.isCompact ? 26 : 54) * bendSigns[targetKey];

        const cp1: TendrilPoint = {
          x: origin.x + dx * 0.34 + nx * (arcBow + drift),
          y: origin.y + dy * 0.34 + ny * (arcBow + drift),
        };
        const cp2: TendrilPoint = {
          x: origin.x + dx * 0.68 + nx * (arcBow * 0.55 - drift * 0.7),
          y: origin.y + dy * 0.68 + ny * (arcBow * 0.55 - drift * 0.7),
        };

        const strokeGrad = ctx.createLinearGradient(origin.x, origin.y, dest.x, dest.y);
        strokeGrad.addColorStop(0, hexToRgba(metric.colorHex, 0.92 * baseOpacity));
        strokeGrad.addColorStop(0.55, hexToRgba(metric.secondaryHex, 0.72 * baseOpacity));
        strokeGrad.addColorStop(1, hexToRgba(metric.colorHex, 0.85 * baseOpacity));

        // Outer soft plasma glow
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, dest.x, dest.y);
        ctx.strokeStyle = hexToRgba(metric.colorHex, (0.2 + metric.intensity * 0.24) * baseOpacity);
        ctx.lineWidth = metric.thickness * 3.1;
        ctx.lineCap = "round";
        ctx.stroke();

        // Main sharp laser tendril
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, dest.x, dest.y);
        ctx.strokeStyle = strokeGrad;
        ctx.lineWidth = metric.thickness;
        ctx.stroke();

        // Secondary delicate harmonic filament (organic alien-tech feel)
        const fShift = (layout.isCompact ? 5 : 10) * -bendSigns[targetKey];
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.bezierCurveTo(
          cp1.x + nx * fShift,
          cp1.y + ny * fShift,
          cp2.x - nx * fShift * 0.6,
          cp2.y - ny * fShift * 0.6,
          dest.x,
          dest.y
        );
        ctx.strokeStyle = hexToRgba(metric.secondaryHex, 0.34 * baseOpacity);
        ctx.lineWidth = Math.max(0.75, metric.thickness * 0.42);
        ctx.stroke();

        // Traveling plasma energy packets along the tendril
        if (!staticOnly) {
          for (let p = 0; p < metric.packetCount; p++) {
            const rawT =
              (phaseSeconds * (metric.pulseSpeed * 0.48) + idx * 0.23 + p / metric.packetCount) % 1;
            const pos = cubicPoint(origin, cp1, cp2, dest, rawT);
            const r = Math.max(2.2, metric.thickness * 1.15);

            const beadGrad = ctx.createRadialGradient(pos.x, pos.y, 0.4, pos.x, pos.y, r * 2.8);
            beadGrad.addColorStop(0, `rgba(255, 255, 255, ${0.95 * baseOpacity})`);
            beadGrad.addColorStop(0.35, hexToRgba(metric.colorHex, 0.85 * baseOpacity));
            beadGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

            ctx.fillStyle = beadGrad;
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, r * 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Target panel node port reticle
        ctx.beginPath();
        ctx.arc(dest.x, dest.y, 3.2 + metric.intensity * 1.5, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(metric.colorHex, 0.85 * baseOpacity);
        ctx.fill();
      });

      // 3. Radial Event Shockwave / Burst / Discipline Lock Ring
      if (currentState.shockwaveKind !== "NONE") {
        const elapsedMs = Math.max(0, nowMs - shockStartRef.current);
        const progress = staticOnly ? 0.55 : (elapsedMs % 1100) / 1100;
        const maxR = layout.isCompact ? 115 : 220;
        const waveR = 26 + progress * maxR;
        const waveAlpha = (1 - progress) * 0.72 * baseOpacity;

        ctx.beginPath();
        ctx.arc(origin.x, origin.y, waveR, 0, Math.PI * 2);
        ctx.strokeStyle =
          currentState.shockwaveKind === "LIQUIDATION_RED"
            ? `rgba(244, 63, 94, ${waveAlpha})`
            : currentState.shockwaveKind === "TAKE_PROFIT_GREEN"
            ? `rgba(16, 185, 129, ${waveAlpha})`
            : `rgba(245, 158, 11, ${waveAlpha})`;
        ctx.lineWidth = currentState.shockwaveKind === "DISCIPLINE_CAP_LOCK" ? 2.2 : 3.2;
        if (currentState.shockwaveKind === "DISCIPLINE_CAP_LOCK") {
          ctx.setLineDash([8, 6]);
        } else {
          ctx.setLineDash([]);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const step = (nowMs: number) => {
      if (isDisposed || !isInView || !isDocVisible || reducedMotionRef.current) {
        rafId = null;
        return;
      }
      if (nowMs - lastDrawMs >= ARENA_TENDRIL_MIN_FRAME_MS) {
        const dtSec = lastDrawMs === 0 ? 0.032 : Math.min(0.05, (nowMs - lastDrawMs) / 1000);
        lastDrawMs = nowMs;
        phaseSeconds += dtSec;
        drawFrame(nowMs, false);
      }
      rafId = window.requestAnimationFrame(step);
    };

    const syncLoop = () => {
      if (isDisposed) return;
      measureLayout();
      const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (reducedMotionRef.current) {
        stopLoop();
        drawFrame(nowMs, true);
        return;
      }
      if (isInView && isDocVisible) {
        if (rafId === null) {
          lastDrawMs = 0;
          drawFrame(nowMs, false);
          rafId = window.requestAnimationFrame(step);
        }
      } else {
        stopLoop();
      }
    };

    const onVisibilityChange = () => {
      isDocVisible = document.visibilityState !== "hidden";
      syncLoop();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        measureLayout();
        if (reducedMotionRef.current) {
          const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
          drawFrame(nowMs, true);
        }
      });
      resizeObserver.observe(container);
    }

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isInView = entry.isIntersecting;
          syncLoop();
        },
        { threshold: 0.01 }
      );
      intersectionObserver.observe(container);
    }

    measureLayoutRef.current = () => {
      measureLayout();
      if (reducedMotionRef.current) {
        const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
        drawFrame(nowMs, true);
      }
    };

    const onWindowResize = () => measureLayout();
    window.addEventListener("resize", onWindowResize, { passive: true });

    syncLoop();

    return () => {
      isDisposed = true;
      measureLayoutRef.current = null;
      stopLoop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", onWindowResize);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [
    containerRef,
    coreDesktopRef,
    coreMobileRef,
    chartRef,
    feedRef,
    leaderboardRef,
    mobileLeaderboardRef,
    deckRef,
    reducedMotion,
  ]);

  // Refresh panel anchor points whenever live status / deck height changes without restarting rAF
  useEffect(() => {
    measureLayoutRef.current?.();
  }, [layoutKey]);

  // Re-draw crisp static frame when coreState changes under reduced motion
  useEffect(() => {
    if (!reducedMotion) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    // Trigger ResizeObserver / layout refresh passively by clearing & redrawing if layout cached
    const layout = layoutRef.current;
    if (!layout) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      return;
    }
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, layout.width, layout.height);
    const orderedTargets: ArenaTendrilTarget[] = ["chart", "leaderboard", "feed", "deck"];
    orderedTargets.forEach((key) => {
      const m = coreState.tendrils[key];
      const dest = layout.targets[key];
      ctx!.beginPath();
      ctx!.moveTo(layout.origin.x, layout.origin.y);
      ctx!.lineTo(dest.x, dest.y);
      ctx!.strokeStyle = hexToRgba(m.colorHex, layout.isCompact ? 0.35 : 0.68);
      ctx!.lineWidth = m.thickness;
      ctx!.stroke();
    });
    ctx.restore();
  }, [coreState, reducedMotion, containerRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="arena-tendril-canvas"
      data-core-mode={coreState.mode}
      data-reduced-motion={reducedMotion ? "true" : "false"}
      className="pointer-events-none absolute inset-0 w-full h-full z-[1]"
    />
  );
};
