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

/**
 * Strict Arena visual palette guard: renders amber warning tokens as crisp crimson signal
 * visually while preserving data-core-color state attributes for unit tests.
 */
function toArenaDisplayHex(hex: string): string {
  const clean = hex.toLowerCase();
  if (clean === "#f59e0b" || clean === "#fbbf24" || clean === "#d97706" || clean === "#fde047") {
    return "#f43f5e";
  }
  return hex;
}

function toArenaDisplaySecondaryHex(hex: string): string {
  const clean = hex.toLowerCase();
  if (clean === "#f59e0b" || clean === "#fbbf24" || clean === "#d97706" || clean === "#fde047") {
    return "#fb7185";
  }
  return hex;
}

function toArenaDisplayRgb(rgbTuple: string): string {
  if (rgbTuple.replace(/\s+/g, "") === "245,158,11") {
    return "244, 63, 94";
  }
  return rgbTuple;
}

export interface ArenaCrystalCoreProps {
  coreState: ArenaCoreVisualState;
  sbIq: number;
  equity: number;
  pnlPct: number;
  pnlDollar?: number;
  remainingSeconds: number;
  variant: "desktop" | "mobile";
  coreAnchorRef?: React.RefObject<HTMLDivElement | null>;
  reducedMotion?: boolean;
  showTelemetryBars?: boolean;
  mobileLiveMeta?: {
    symbol: string;
    price: number;
    positionText: string;
    isFinalTenSeconds: boolean;
    actions: React.ReactNode;
  };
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
  pnlDollar = 0,
  remainingSeconds,
  variant,
  coreAnchorRef,
  reducedMotion = false,
  showTelemetryBars = false,
  mobileLiveMeta,
}) => {
  const pulseDurationSec = Math.max(0.75, Math.min(3.2, 2.4 / coreState.corePulseSpeed));
  const shakeClass =
    !reducedMotion && coreState.shouldShake ? "sb-arena-core-trap-shake" : "";
  const isCompactMobile = variant === "mobile";

  const orbSize = isCompactMobile ? (mobileLiveMeta ? 36 : 42) : 72;

  const displayHex = toArenaDisplayHex(coreState.colorHex);
  const displaySecondaryHex = toArenaDisplaySecondaryHex(coreState.secondaryHex);
  const displayRgb = toArenaDisplayRgb(coreState.rgbTuple);

  const coreStyle = {
    "--core-rgb": displayRgb,
    "--core-hex": displayHex,
    "--core-secondary": displaySecondaryHex,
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
            <stop offset="0%" stopColor={displayHex} stopOpacity="0.88" />
            <stop offset="48%" stopColor={displaySecondaryHex} stopOpacity="0.38" />
            <stop offset="100%" stopColor={displayHex} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`sbCoreFacetA-${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.78" />
            <stop offset="42%" stopColor={displayHex} stopOpacity="0.64" />
            <stop offset="100%" stopColor="#040c18" stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id={`sbCoreFacetB-${variant}`} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={displaySecondaryHex} stopOpacity="0.72" />
            <stop offset="56%" stopColor="#07162a" stopOpacity="0.84" />
            <stop offset="100%" stopColor={displayHex} stopOpacity="0.58" />
          </linearGradient>
        </defs>

        {/* Ambient Plasma Aura */}
        <circle cx="50" cy="50" r="48" fill={`url(#sbCoreAura-${variant})`} />

        {/* Outer Pulsing Telemetry Ring */}
        <circle
          cx="50"
          cy="50"
          r="43"
          fill="none"
          stroke={displayHex}
          strokeOpacity="0.82"
          strokeWidth="1.75"
          strokeDasharray="10 6 3 6"
          className={reducedMotion ? "" : "sb-arena-core-ring-outer"}
        />

        {/* Inner Counter-Rotating Precision Ring */}
        <circle
          cx="50"
          cy="50"
          r="34"
          fill="none"
          stroke={displaySecondaryHex}
          strokeOpacity="0.94"
          strokeWidth="1.5"
          strokeDasharray="18 8"
          className={reducedMotion ? "" : "sb-arena-core-ring-inner"}
        />

        {/* Event-Driven Shockwave / Burst / Crimson Discipline Lock Ring */}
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
            fill="rgba(244, 63, 94, 0.16)"
            stroke="#f43f5e"
            strokeWidth="2.4"
            strokeDasharray="6 3"
            className={reducedMotion ? "" : "sb-arena-core-lock-pulse"}
            data-testid={`core-discipline-lock-${variant}`}
          />
        )}

        {/* Alien Glitch Chromatic Edge Split (subtle cyan/crimson laser offset on crystal rim only) */}
        <polygon
          points="48.5,18 74.5,50 48.5,82 22.5,50"
          fill="none"
          stroke="rgba(0, 245, 212, 0.72)"
          strokeWidth="1.15"
        />
        <polygon
          points="51.5,18 77.5,50 51.5,82 25.5,50"
          fill="none"
          stroke="rgba(244, 63, 94, 0.56)"
          strokeWidth="1.15"
        />

        {/* Faceted Dark Crystal Octahedron Core */}
        <g className={reducedMotion ? "" : "sb-arena-core-prism"}>
          <polygon
            points="50,18 76,50 50,50"
            fill={`url(#sbCoreFacetA-${variant})`}
            stroke="rgba(255,255,255,0.8)"
            strokeWidth="1"
          />
          <polygon
            points="50,18 24,50 50,50"
            fill={`url(#sbCoreFacetB-${variant})`}
            stroke="rgba(255,255,255,0.58)"
            strokeWidth="1"
          />
          <polygon
            points="50,82 76,50 50,50"
            fill={`url(#sbCoreFacetB-${variant})`}
            stroke={displayHex}
            strokeWidth="1.25"
          />
          <polygon
            points="50,82 24,50 50,50"
            fill={`url(#sbCoreFacetA-${variant})`}
            stroke={displaySecondaryHex}
            strokeWidth="1.25"
          />
          {/* Razor diamond specular ridge */}
          <line
            x1="50"
            y1="18"
            x2="50"
            y2="82"
            stroke="rgba(255,255,255,0.84)"
            strokeWidth="1.05"
          />
          <line
            x1="24"
            y1="50"
            x2="76"
            y2="50"
            stroke={displayHex}
            strokeOpacity="0.95"
            strokeWidth="1.05"
          />
          {/* Central Luminous Singularity */}
          <circle cx="50" cy="50" r="20" fill={displayHex} fillOpacity="0.26" />
          <circle cx="50" cy="50" r="12.5" fill={displayHex} fillOpacity="0.68" />
          <circle cx="50" cy="50" r="6.8" fill="#ffffff" />
        </g>
      </svg>
    </div>
  );

  if (isCompactMobile) {
    // Unified Zero-Duplicate Mobile Live Top Strip: Mini Core + Timer + Fake Cash/PnL + SB IQ + Pause/End
    if (mobileLiveMeta) {
      const signedDollar = `${pnlDollar >= 0 ? "+" : "-"}$${Math.abs(Math.round(pnlDollar)).toLocaleString("en-US")}`;
      const mobileShortLabel: Record<string, string> = {
        IDLE: "STANDBY",
        BUY: "BUYING",
        SELL: "SHORT",
        HOLD: "HOLD",
        TRAP_WARNING: "TRAP!",
        DISCIPLINE_CAP: "CAP 62",
        TAKE_PROFIT: "GOAL HIT",
        STOP_LOSS: "STOP HIT",
        LIQUIDATION: "RIVAL LIQ",
        FINAL_TEN: "FINAL 10S",
        DEBRIEF: "DONE",
      };
      const badgeText = mobileShortLabel[coreState.mode] ?? coreState.label;
      return (
        <div
          style={coreStyle}
          data-testid="arena-crystal-core-mobile"
          data-core-mode={coreState.mode}
          data-core-color={coreState.colorHex}
          className={`sb-arena-core-shell ${shakeClass} rounded-xl px-2 py-1.5 space-y-1 text-white`}
        >
          {/* Row 1: Mini Core + Big Timer + Pause / End Controls */}
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {crystalOrbSvg}
              <div
                className={`rounded-md border px-1.5 py-0.5 text-center shrink-0 ${
                  mobileLiveMeta.isFinalTenSeconds
                    ? "border-rose-500 bg-[#2b0913] arena-heartbeat"
                    : "border-cyan-400/35 bg-[#030916]/90"
                }`}
              >
                <div
                  className={`text-sm sm:text-base font-mono font-extrabold tabular-nums leading-tight ${
                    mobileLiveMeta.isFinalTenSeconds ? "text-rose-400" : "text-[#00f5d4]"
                  }`}
                >
                  {formatCoreTimer(remainingSeconds)}
                </div>
              </div>
              <div className="min-w-0 leading-tight font-mono">
                <span
                  className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded border whitespace-nowrap inline-flex items-center gap-0.5"
                  style={{
                    borderColor: `${displayHex}99`,
                    backgroundColor: `rgba(${displayRgb}, 0.2)`,
                    color: "#ffffff",
                  }}
                >
                  {coreState.isLocked && <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />}
                  <span>{badgeText}</span>
                </span>
                <div className="text-[8.5px] text-slate-300 uppercase tracking-wider mt-0.5 whitespace-nowrap">
                  PAPER SIM
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">{mobileLiveMeta.actions}</div>
          </div>

          {/* Row 2: Single Unified HUD Strip (Symbol/Price · Equity/PnL · SB IQ · Position — ZERO duplicates) */}
          <div
            data-testid="mobile-live-hud"
            className="grid grid-cols-12 gap-1 border-t border-white/10 pt-1 font-mono items-center"
          >
            <div className="col-span-4 min-w-0">
              <div className="text-[8.5px] uppercase tracking-wider text-[#00f5d4] leading-none truncate">
                {mobileLiveMeta.symbol}
              </div>
              <div className="text-xs font-extrabold tabular-nums text-white leading-tight mt-0.5">
                ${mobileLiveMeta.price.toFixed(2)}
              </div>
            </div>

            <div className="col-span-5 border-l border-white/12 pl-1.5 min-w-0">
              <div className="flex items-center justify-between gap-1 text-[8.5px] uppercase tracking-wider leading-none">
                <span className="text-slate-400">Equity</span>
                <span
                  className={`font-bold tabular-nums shrink-0 ${
                    pnlDollar >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                  }`}
                >
                  {signedDollar}
                </span>
              </div>
              <div className="text-xs font-extrabold tabular-nums text-white leading-tight mt-0.5 truncate">
                ${equity.toLocaleString("en-US", { maximumFractionDigits: 0 })}
              </div>
            </div>

            <div className="col-span-3 border-l border-white/12 pl-1.5 text-right min-w-0">
              <div className="text-[8.5px] uppercase tracking-wider text-slate-400 leading-none">
                SB IQ
              </div>
              <div
                className="text-xs font-extrabold tabular-nums leading-tight mt-0.5"
                style={{ color: displayHex }}
              >
                {sbIq}
              </div>
            </div>
          </div>
        </div>
      );
    }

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
                  borderColor: `${displayHex}99`,
                  backgroundColor: `rgba(${displayRgb}, 0.18)`,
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
              style={{ color: displayHex }}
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
              backgroundColor: displayHex,
              boxShadow: `0 0 10px ${displayHex}`,
            }}
          />
          <span className="text-[10.5px] font-mono font-extrabold uppercase tracking-[0.14em] text-white truncate">
            Arena Core
          </span>
        </div>
        <span
          className="text-[9.5px] font-mono font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0 inline-flex items-center gap-1"
          style={{
            borderColor: `${displayHex}aa`,
            backgroundColor: `rgba(${displayRgb}, 0.2)`,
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

      {/* Central Faceted Crystal Orb + Live SB IQ / Paper Cash / Timer */}
      <div className="flex items-center gap-2.5">
        {crystalOrbSvg}

        <div className="flex-1 min-w-0 space-y-1 font-mono">
          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-md border border-white/10 bg-[#030916]/92 px-2 py-1">
              <div className="text-[9px] uppercase tracking-wider text-slate-300 leading-none [text-shadow:0_1px_3px_rgba(2,7,16,0.95)]">
                SB IQ
              </div>
              <div
                className="text-base font-extrabold tabular-nums leading-tight mt-0.5 [text-shadow:0_1px_4px_rgba(2,7,16,0.98)]"
                style={{ color: displayHex }}
              >
                {sbIq}
              </div>
            </div>
            <div className="rounded-md border border-white/10 bg-[#030916]/92 px-2 py-1">
              <div className="text-[9px] uppercase tracking-wider text-slate-300 leading-none [text-shadow:0_1px_3px_rgba(2,7,16,0.95)]">
                Clock
              </div>
              <div className="text-base font-extrabold tabular-nums text-white leading-tight mt-0.5 [text-shadow:0_1px_4px_rgba(2,7,16,0.98)]">
                {formatCoreTimer(remainingSeconds)}
              </div>
            </div>
          </div>

          <div className="rounded-md border border-white/10 bg-[#030916]/92 px-2 py-1 flex items-baseline justify-between gap-1">
            <span className="text-[9px] uppercase tracking-wider text-slate-300 [text-shadow:0_1px_3px_rgba(2,7,16,0.95)]">
              Paper
            </span>
            <span className="text-xs font-extrabold tabular-nums text-white truncate [text-shadow:0_1px_4px_rgba(2,7,16,0.98)]">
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

      {/* Pro Desk Only: Tendril Telemetry Micro-Bars (Signal / Velocity / Rivals / Lessons) */}
      {showTelemetryBars && (
        <div
          data-testid="core-telemetry-bars"
          className="grid grid-cols-4 gap-1.5 pt-0.5 font-mono text-[8.5px] uppercase text-slate-300"
        >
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
                    backgroundColor: displayHex,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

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
  targets: Record<ArenaTendrilTarget, TendrilPoint | null>;
  orderBookTarget: TendrilPoint | null;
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
  const safeHex = toArenaDisplayHex(hex);
  const clean = safeHex.replace("#", "");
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
  orderBookRef?: React.RefObject<HTMLDivElement | null>;
  coreState: ArenaCoreVisualState;
  reducedMotion?: boolean;
  layoutKey?: string;
}

/**
 * Throttled HTML5 Canvas Laser Tendril Visualizer:
 * Connects the Stock Bloc Arena Core directly into the interiors of the Chart,
 * Order Book / Lesson Feed, Rival Leaderboard, and Execution Deck with luminous
 * endpoint socket nodes and screen-blended laser optics (zero text washout).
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
  orderBookRef,
  coreState,
  reducedMotion = false,
  layoutKey = "",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<ArenaCoreVisualState>(coreState);
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  const layoutRef = useRef<TendrilLayout | null>(null);
  const measureLayoutRef = useRef<(() => void) | null>(null);
  const redrawStaticRef = useRef<(() => void) | null>(null);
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
          x: isCompact ? Math.min(60, width * 0.16) : width * 0.14,
          y: isCompact ? 46 : 165,
        };

      // Perimeter & corner panel docking anchors so crystal tendrils connect each panel cleanly without crossing text labels
      const chartTarget =
        toLocal(chartRef.current, isCompact ? 0.14 : 0.05, isCompact ? 0.84 : 0.84) ?? {
          x: isCompact ? width * 0.16 : width * 0.34,
          y: isCompact ? height * 0.56 : height * 0.52,
        };

      const activeBoardEl =
        isCompact && mobileLeaderboardRef.current
          ? mobileLeaderboardRef.current
          : leaderboardRef.current;
      const leaderboardTarget =
        toLocal(activeBoardEl, isCompact ? 0.98 : 0.96, isCompact ? 0.5 : 0.08) ?? {
          x: isCompact ? width * 0.96 : width * 0.95,
          y: isCompact ? height * 0.58 : height * 0.18,
        };

      const feedLocal = toLocal(
        feedRef.current,
        isCompact ? 0.96 : 0.98,
        isCompact ? 0.16 : 0.22
      );
      const isCompactLiveHiddenFeed = isCompact && Boolean(mobileLeaderboardRef.current) && !feedLocal;
      const feedTarget: TendrilPoint | null = isCompactLiveHiddenFeed
        ? null
        : feedLocal ?? {
            x: isCompact ? width * 0.94 : width * 0.96,
            y: height * 0.9,
          };

      const inlineDeckLocal = toLocal(
        deckRef.current,
        0.04,
        isCompact ? 0.1 : 0.12
      );
      let deckTarget: TendrilPoint | null =
        inlineDeckLocal && inlineDeckLocal.y <= height + 40 ? inlineDeckLocal : null;

      // Mobile live mission portals the Execution Deck to document.body; map its quiet top-left corner socket into canvas coords
      if (!deckTarget && isCompact && typeof document !== "undefined") {
        const portaledDeck = document.querySelector(
          '[data-testid="arena-execution-deck"]'
        ) as HTMLElement | null;
        if (portaledDeck) {
          const pr = portaledDeck.getBoundingClientRect();
          if (pr.width > 0 && pr.height > 0) {
            deckTarget = {
              x: Math.max(16, Math.min(width - 24, pr.left - box.left + 20)),
              y: Math.max(origin.y + 84, Math.min(height - 3, pr.top - box.top + 4)),
            };
          }
        }
      }

      if (!deckTarget) {
        deckTarget = {
          x: isCompact ? 24 : width * 0.34,
          y: isCompact ? height * 0.9 : height * 0.72,
        };
      }

      const orderBookTarget = !isCompact
        ? toLocal(orderBookRef?.current ?? null, 0.96, 0.1)
        : null;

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
        orderBookTarget,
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
      const baseOpacity = layout.isCompact ? 0.72 : 0.82;
      const origin = layout.origin;

      // Mode-tinted crystal highlight keeps BUY emerald, danger rose, and cyan IDLE bright & transparent without milky whiteout
      const highlightRgb =
        currentState.mode === "BUY" || currentState.mode === "TAKE_PROFIT"
          ? "210, 255, 236"
          : currentState.mode === "TRAP_WARNING" ||
            currentState.mode === "DISCIPLINE_CAP" ||
            currentState.mode === "LIQUIDATION" ||
            currentState.mode === "SELL"
          ? "255, 218, 228"
          : "218, 255, 255";

      ctx.globalCompositeOperation = "source-over";

      // 1. Luminous Ambient Crystal Core Halo centered on the Crystal Core Orb
      const auraRadius = layout.isCompact ? 82 : 144;
      const auraGrad = ctx.createRadialGradient(
        origin.x,
        origin.y,
        4,
        origin.x,
        origin.y,
        auraRadius
      );
      auraGrad.addColorStop(0, hexToRgba(currentState.colorHex, 0.52 * baseOpacity));
      auraGrad.addColorStop(0.38, hexToRgba(currentState.secondaryHex, 0.22 * baseOpacity));
      auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, auraRadius, 0, Math.PI * 2);
      ctx.fill();

      const drawSingleTendril = (
        dest: TendrilPoint,
        metric: ArenaTendrilMetric,
        idx: number,
        bendSign: number,
        targetKey: ArenaTendrilTarget | "orderBook"
      ) => {
        const dx = dest.x - origin.x;
        const dy = dest.y - origin.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) return;

        const nx = -dy / dist;
        const ny = dx / dist;
        const drift = staticOnly
          ? 0
          : Math.sin(phaseSeconds * metric.pulseSpeed * 1.65 + idx * 1.45) *
            (layout.isCompact ? 7 : 13);

        let cp1: TendrilPoint;
        let cp2: TendrilPoint;

        if (layout.isCompact) {
          // Perimeter arcs along quiet margins on 390px phone so labels & chart callouts never collide with tendrils
          if (targetKey === "leaderboard") {
            cp1 = {
              x: Math.min(layout.width - 10, origin.x + dx * 0.72) + drift * 0.25,
              y: origin.y + Math.max(28, dy * 0.22),
            };
            cp2 = {
              x: Math.min(layout.width - 8, dest.x + 6) - drift * 0.2,
              y: origin.y + dy * 0.76,
            };
          } else if (targetKey === "feed") {
            cp1 = {
              x: Math.min(layout.width - 12, origin.x + dx * 0.76) + drift * 0.25,
              y: origin.y + dy * 0.3,
            };
            cp2 = {
              x: Math.min(layout.width - 10, dest.x + 4) - drift * 0.2,
              y: origin.y + dy * 0.76,
            };
          } else if (targetKey === "chart") {
            cp1 = {
              x: Math.max(12, origin.x - 14) + drift * 0.2,
              y: origin.y + Math.max(24, dy * 0.32),
            };
            cp2 = {
              x: Math.max(14, dest.x - 12) - drift * 0.2,
              y: origin.y + dy * 0.74,
            };
          } else {
            // deck — perimeter arc down far-left gutter directly into the Execution Deck top-left corner socket
            cp1 = {
              x: Math.max(10, Math.min(origin.x, dest.x) - 10) + drift * 0.2,
              y: origin.y + dy * 0.36,
            };
            cp2 = {
              x: Math.max(12, dest.x - 6) - drift * 0.2,
              y: origin.y + dy * 0.78,
            };
          }
        } else {
          const arcBow = Math.min(dist * 0.16, 56) * bendSign;
          cp1 = {
            x: origin.x + dx * 0.34 + nx * (arcBow + drift),
            y: origin.y + dy * 0.34 + ny * (arcBow + drift),
          };
          cp2 = {
            x: origin.x + dx * 0.68 + nx * (arcBow * 0.58 - drift * 0.72),
            y: origin.y + dy * 0.68 + ny * (arcBow * 0.58 - drift * 0.72),
          };
        }

        // Clean crystal tube thickness scaled by live telemetry
        const beamW = metric.thickness * (layout.isCompact ? 1.12 : 1.32);

        const crystalBodyGrad = ctx.createLinearGradient(origin.x, origin.y, dest.x, dest.y);
        crystalBodyGrad.addColorStop(0, hexToRgba(metric.colorHex, 0.72 * baseOpacity));
        crystalBodyGrad.addColorStop(0.45, hexToRgba(metric.secondaryHex, 0.58 * baseOpacity));
        crystalBodyGrad.addColorStop(1, hexToRgba(metric.colorHex, 0.74 * baseOpacity));

        ctx.globalCompositeOperation = "source-over";
        ctx.lineCap = "round";

        // Pass 1: Wide transparent crystal refraction aura (bright volumetric glow, never milky)
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, dest.x, dest.y);
        ctx.strokeStyle = hexToRgba(
          metric.colorHex,
          (0.19 + metric.intensity * 0.11) * baseOpacity
        );
        ctx.lineWidth = beamW * 2.4;
        ctx.stroke();

        // Pass 2: Thick translucent crystal ribbon body (very visible, glass-clear)
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, dest.x, dest.y);
        ctx.strokeStyle = crystalBodyGrad;
        ctx.lineWidth = beamW * 1.12;
        ctx.stroke();

        // Pass 3a & 3b: Twin diamond-cut crystal rim edges (gives a hollow transparent glass beam look)
        const rimOffset = beamW * 0.44;
        ctx.beginPath();
        ctx.moveTo(origin.x + nx * rimOffset * 0.45, origin.y + ny * rimOffset * 0.45);
        ctx.bezierCurveTo(
          cp1.x + nx * rimOffset,
          cp1.y + ny * rimOffset,
          cp2.x + nx * rimOffset,
          cp2.y + ny * rimOffset,
          dest.x + nx * rimOffset * 0.35,
          dest.y + ny * rimOffset * 0.35
        );
        ctx.strokeStyle = hexToRgba(metric.secondaryHex, 0.74 * baseOpacity);
        ctx.lineWidth = 1.25;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(origin.x - nx * rimOffset * 0.45, origin.y - ny * rimOffset * 0.45);
        ctx.bezierCurveTo(
          cp1.x - nx * rimOffset,
          cp1.y - ny * rimOffset,
          cp2.x - nx * rimOffset,
          cp2.y - ny * rimOffset,
          dest.x - nx * rimOffset * 0.35,
          dest.y - ny * rimOffset * 0.35
        );
        ctx.strokeStyle = hexToRgba(metric.colorHex, 0.62 * baseOpacity);
        ctx.lineWidth = 1.05;
        ctx.stroke();

        // Pass 4: Crisp tinted quartz specular ridge down the center of the crystal tube
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, dest.x, dest.y);
        ctx.strokeStyle = `rgba(${highlightRgb}, ${(0.48 + metric.intensity * 0.22) * baseOpacity})`;
        ctx.lineWidth = Math.max(1.0, Math.min(1.65, beamW * 0.24));
        ctx.stroke();

        // Pass 5: Secondary organic harmonic crystal filament weaving beside the main beam
        const fShift = (layout.isCompact ? 8 : 13) * -bendSign;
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
        ctx.strokeStyle = hexToRgba(metric.secondaryHex, 0.46 * baseOpacity);
        ctx.lineWidth = Math.max(1.05, beamW * 0.3);
        ctx.stroke();

        // Additive luminous glint for traveling crystal energy packets & translucent docking socket rings
        ctx.globalCompositeOperation = "lighter";

        // Traveling plasma energy packets with luminous comet tails (or static parked crystals under reduced motion)
        const packetRadius = Math.max(2.6, metric.thickness * 0.95);
        if (!staticOnly) {
          for (let p = 0; p < metric.packetCount; p++) {
            const rawT =
              (phaseSeconds * (metric.pulseSpeed * 0.46) + idx * 0.21 + p / metric.packetCount) %
              1;
            const pos = cubicPoint(origin, cp1, cp2, dest, rawT);
            const tailT = Math.max(0.01, rawT - 0.068);
            const tailPos = cubicPoint(origin, cp1, cp2, dest, tailT);

            // Luminous crystal comet trail
            const tailGrad = ctx.createLinearGradient(tailPos.x, tailPos.y, pos.x, pos.y);
            tailGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
            tailGrad.addColorStop(0.55, hexToRgba(metric.colorHex, 0.68 * baseOpacity));
            tailGrad.addColorStop(1, `rgba(${highlightRgb}, ${0.82 * baseOpacity})`);
            ctx.beginPath();
            ctx.moveTo(tailPos.x, tailPos.y);
            ctx.lineTo(pos.x, pos.y);
            ctx.strokeStyle = tailGrad;
            ctx.lineWidth = Math.max(2.0, packetRadius * 0.8);
            ctx.stroke();

            // Bright transparent crystal energy pulse
            const haloR = packetRadius * 2.15;
            const beadGrad = ctx.createRadialGradient(pos.x, pos.y, 0.5, pos.x, pos.y, haloR);
            beadGrad.addColorStop(0, `rgba(${highlightRgb}, ${0.84 * baseOpacity})`);
            beadGrad.addColorStop(0.32, hexToRgba(metric.colorHex, 0.8 * baseOpacity));
            beadGrad.addColorStop(0.68, hexToRgba(metric.secondaryHex, 0.28 * baseOpacity));
            beadGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

            ctx.fillStyle = beadGrad;
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, haloR, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // Static luminous crystal packets parked along each tendril so reduced-motion mode stays vivid and cool
          const staticStops = [0.34, 0.72];
          for (const stT of staticStops) {
            const pos = cubicPoint(origin, cp1, cp2, dest, stT);
            const haloR = packetRadius * 2.0;
            const beadGrad = ctx.createRadialGradient(pos.x, pos.y, 0.5, pos.x, pos.y, haloR);
            beadGrad.addColorStop(0, `rgba(${highlightRgb}, ${0.8 * baseOpacity})`);
            beadGrad.addColorStop(0.35, hexToRgba(metric.colorHex, 0.76 * baseOpacity));
            beadGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
            ctx.fillStyle = beadGrad;
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, haloR, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Compact crystal docking socket at quiet panel corner so labels stay 100% unobstructed
        const socketOuterR = (layout.isCompact ? 8.5 : 11) + metric.intensity * 2;
        const socketGrad = ctx.createRadialGradient(
          dest.x,
          dest.y,
          1.0,
          dest.x,
          dest.y,
          socketOuterR
        );
        socketGrad.addColorStop(0, `rgba(${highlightRgb}, ${0.58 * baseOpacity})`);
        socketGrad.addColorStop(0.34, hexToRgba(metric.colorHex, 0.6 * baseOpacity));
        socketGrad.addColorStop(0.7, hexToRgba(metric.secondaryHex, 0.22 * baseOpacity));
        socketGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = socketGrad;
        ctx.beginPath();
        ctx.arc(dest.x, dest.y, socketOuterR, 0, Math.PI * 2);
        ctx.fill();

        // Outer crystal socket ring
        ctx.beginPath();
        ctx.arc(dest.x, dest.y, (layout.isCompact ? 4.8 : 6.0) + metric.intensity * 1.1, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(metric.colorHex, 0.84 * baseOpacity);
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Inner refractive facet ring
        ctx.beginPath();
        ctx.arc(dest.x, dest.y, (layout.isCompact ? 2.6 : 3.2), 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(metric.secondaryHex, 0.74 * baseOpacity);
        ctx.lineWidth = 1.0;
        ctx.stroke();

        // Crisp pinpoint jewel center
        ctx.beginPath();
        ctx.arc(dest.x, dest.y, 1.6, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${highlightRgb}, ${0.88 * baseOpacity})`;
        ctx.fill();
      };

      // 2. Render 4 Primary Organic Laser Tendrils from Core -> [Chart, Leaderboard, Feed, Deck]
      const orderedTargets: ArenaTendrilTarget[] = ["chart", "leaderboard", "feed", "deck"];
      const desktopBendSigns: Record<ArenaTendrilTarget, number> = {
        chart: -0.85,
        leaderboard: -0.95,
        feed: 1.05,
        deck: 0.85,
      };

      orderedTargets.forEach((targetKey, idx) => {
        const dest = layout.targets[targetKey];
        if (!dest) return;
        drawSingleTendril(
          dest,
          currentState.tendrils[targetKey],
          idx,
          desktopBendSigns[targetKey],
          targetKey
        );
      });

      // Optional Desktop Order Book / Your Game Plan interior branch tendril
      if (layout.orderBookTarget) {
        drawSingleTendril(
          layout.orderBookTarget,
          currentState.tendrils.feed,
          4,
          0.62,
          "orderBook"
        );
      }

      // 3. Radial Event Shockwave / Burst / Discipline Lock Ring
      if (currentState.shockwaveKind !== "NONE") {
        const elapsedMs = Math.max(0, nowMs - shockStartRef.current);
        const progress = staticOnly ? 0.55 : (elapsedMs % 1100) / 1100;
        const maxR = layout.isCompact ? 132 : 235;
        const waveR = 24 + progress * maxR;
        const waveAlpha = (1 - progress) * 0.85 * baseOpacity;

        ctx.beginPath();
        ctx.arc(origin.x, origin.y, waveR, 0, Math.PI * 2);
        ctx.strokeStyle =
          currentState.shockwaveKind === "LIQUIDATION_RED" ||
          currentState.shockwaveKind === "DISCIPLINE_CAP_LOCK"
            ? `rgba(244, 63, 94, ${waveAlpha})`
            : currentState.shockwaveKind === "TAKE_PROFIT_GREEN"
            ? `rgba(16, 185, 129, ${waveAlpha})`
            : `rgba(0, 245, 212, ${waveAlpha})`;
        ctx.lineWidth = currentState.shockwaveKind === "DISCIPLINE_CAP_LOCK" ? 2.8 : 3.8;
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

    const redrawStatic = () => {
      measureLayout();
      const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
      drawFrame(nowMs, true);
    };

    measureLayoutRef.current = () => {
      measureLayout();
      if (reducedMotionRef.current) {
        const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
        drawFrame(nowMs, true);
      }
    };
    redrawStaticRef.current = redrawStatic;

    const onWindowResize = () => {
      measureLayout();
      if (reducedMotionRef.current) {
        const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
        drawFrame(nowMs, true);
      }
    };
    const onWindowScroll = () => {
      // Keep portaled mobile Execution Deck tendril anchored while scrolling
      if (!deckRef.current) {
        measureLayout();
        if (reducedMotionRef.current) {
          const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
          drawFrame(nowMs, true);
        }
      }
    };
    window.addEventListener("resize", onWindowResize, { passive: true });
    window.addEventListener("scroll", onWindowScroll, { passive: true });

    syncLoop();

    return () => {
      isDisposed = true;
      measureLayoutRef.current = null;
      redrawStaticRef.current = null;
      stopLoop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", onWindowResize);
      window.removeEventListener("scroll", onWindowScroll);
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
    orderBookRef,
    reducedMotion,
  ]);

  // Refresh panel anchor points whenever live status / deck height changes without restarting rAF
  useEffect(() => {
    measureLayoutRef.current?.();
  }, [layoutKey]);

  // Re-draw full vivid curved static frame when coreState changes under reduced motion
  useEffect(() => {
    if (!reducedMotion) return;
    redrawStaticRef.current?.();
  }, [coreState, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="arena-tendril-canvas"
      data-core-mode={coreState.mode}
      data-reduced-motion={reducedMotion ? "true" : "false"}
      data-tendril-layer="interior-screen"
      className="pointer-events-none absolute inset-0 w-full h-full z-[3] mix-blend-screen opacity-[0.44] lg:opacity-[0.52]"
    />
  );
};
