import React, { useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  ExternalLink,
  Grid3X3,
  ShieldAlert,
  Target,
} from "lucide-react";

export interface TaskTypePassRateStat {
  passed: number;
  total: number;
  passRatePct: number;
}

export interface ChartVersionEra {
  id: "V2" | "V3" | "V4" | "V4.1";
  benchmarkVersion: string;
  label: string;
  description: string;
  startDate: string;
  endDate: string | null;
  runCount: number;
}

export interface ChartBaseline {
  runId: string;
  label: string;
  agentOrModelName: string;
  score: number;
  returnVsIndexPct: number;
  returnVsCashPct: number;
  worstTaskDrawdownPct: number;
  absWorstDrawdownPct: number;
  verdict: "created_value" | "did_not_create_value";
  date: string;
  benchmarkVersion: string;
  receiptId: string;
  receiptVerifyUrl: string;
  taskTypePassRates: Record<string, TaskTypePassRateStat> | null;
  nonRefusalStayOutRatePct: number | null;
  nonRefusalStayOutCount: number | null;
  nonRefusalTasksTotal: number | null;
}

export interface ScoreOverTimePoint {
  runId: string;
  agentOrModelName: string;
  date: string;
  score: number;
  benchmarkVersion: string;
  era: "V1" | "V2" | "V3" | "V4" | "V4.1";
  verdict: "created_value" | "did_not_create_value";
  runType: "free_verified" | "paid_verified" | "internal_baseline";
  receiptId: string;
  receiptVerifyUrl: string;
}

export interface ValueQuadrantPoint {
  runId: string;
  agentOrModelName: string;
  isBaseline: boolean;
  runType: "free_verified" | "paid_verified" | "internal_baseline";
  benchmarkVersion: string;
  date: string;
  score: number;
  xReturnVsSpyPct: number;
  yReturnVsCashPct: number;
  worstTaskDrawdownPct: number;
  absWorstDrawdownPct: number;
  verdict: "created_value" | "did_not_create_value";
  inCreatedValueQuadrant: boolean;
  receiptId: string;
  receiptVerifyUrl: string;
}

export interface HeatmapColumn {
  key: string;
  label: string;
  shortLabel: string;
}

export interface HeatmapRow {
  runId: string;
  agentOrModelName: string;
  isBaseline: boolean;
  runType: "free_verified" | "paid_verified" | "internal_baseline";
  benchmarkVersion: string;
  score: number;
  date: string;
  receiptId: string;
  receiptVerifyUrl: string;
  cells: Record<string, TaskTypePassRateStat | null>;
  hasAnyData: boolean;
}

export interface CashHidingPoint {
  runId: string;
  agentOrModelName: string;
  isBaseline: boolean;
  runType: "free_verified" | "paid_verified" | "internal_baseline";
  benchmarkVersion: string;
  date: string;
  score: number;
  verdict: "created_value" | "did_not_create_value";
  stayOutRatePct: number | null;
  nonRefusalStayOutCount: number | null;
  nonRefusalTasksTotal: number | null;
  hasStayOutData: boolean;
  receiptId: string;
  receiptVerifyUrl: string;
}

export interface ValueBenchChartsPayload {
  asOf: string;
  benchmarkName: string;
  displayVersion: string;
  benchmarkVersion: string;
  sourceEndpoint: string;
  counts: {
    verifiedRuns: number;
    activeBaselines: number;
    supersededRuns: number;
    totalPlottedRuns: number;
  };
  targetZone: {
    min: number;
    max: number;
    label: string;
  };
  versionEras: ChartVersionEra[];
  baseline: ChartBaseline | null;
  scoreOverTime: ScoreOverTimePoint[];
  valueQuadrant: ValueQuadrantPoint[];
  taskTypeHeatmap: {
    columns: HeatmapColumn[];
    rows: HeatmapRow[];
  };
  cashHiding: {
    points: CashHidingPoint[];
    runsWithDataCount: number;
    runsMissingDataCount: number;
  };
  takeaways: {
    scoreOverTime: string;
    valueQuadrant: string;
    taskTypeHeatmap: string;
    cashHiding: string;
  };
}

interface ValueBenchChartsProps {
  data: ValueBenchChartsPayload | null;
  loading: boolean;
  error: string | null;
}

function receiptVerifyHref(receiptId: string, receiptVerifyUrl?: string): string {
  if (receiptId) {
    return `/api/v1/receipts/verify?receiptId=${encodeURIComponent(receiptId)}`;
  }
  return receiptVerifyUrl || "/api/v1/receipts/verify";
}

function formatAsOfUtc(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
}

function formatShortDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso.slice(0, 10);
  const d = new Date(ms);
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

function formatSignedPct(val: number): string {
  return `${val >= 0 ? "+" : ""}${val.toFixed(2)}%`;
}

function truncateLabel(name: string, maxChars = 18): string {
  const clean = name.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 1)}…`;
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getHeatmapCellStyle(stat: TaskTypePassRateStat | null): {
  bgClass: string;
  textClass: string;
  borderClass: string;
} {
  if (!stat) {
    return {
      bgClass: "bg-slate-950/75",
      textClass: "text-slate-400",
      borderClass: "border-slate-800/80",
    };
  }
  const pct = stat.passRatePct;
  if (pct >= 75) {
    return {
      bgClass: "bg-emerald-500/25",
      textClass: "text-emerald-100",
      borderClass: "border-emerald-400/50",
    };
  }
  if (pct >= 50) {
    return {
      bgClass: "bg-teal-500/22",
      textClass: "text-teal-100",
      borderClass: "border-teal-400/45",
    };
  }
  if (pct >= 25) {
    return {
      bgClass: "bg-amber-500/22",
      textClass: "text-amber-100",
      borderClass: "border-amber-400/45",
    };
  }
  return {
    bgClass: "bg-rose-500/22",
    textClass: "text-rose-100",
    borderClass: "border-rose-400/45",
  };
}

// ============================================================================
// CHART 1: SCORE OVER TIME (V2 & V3 VERSION ERAS + FRONTIER TARGET ZONE + BASELINE)
// ============================================================================

const ScoreOverTimeChart: React.FC<{ data: ValueBenchChartsPayload }> = ({ data }) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const width = 680;
  const height = 300;
  const padLeft = 58;
  const padRight = 28;
  const padTop = 30;
  const padBottom = 48;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yMin = 0;
  const yMax = 100;
  const yScale = (score: number) => {
    const clamped = clampVal(score, yMin, yMax);
    return padTop + plotH - ((clamped - yMin) / (yMax - yMin)) * plotH;
  };

  const timeline = useMemo(() => {
    const v2Era = data.versionEras.find((e) => e.id === "V2");
    const v3Era =
      data.versionEras.find((e) => e.id === "V4.1") ||
      data.versionEras.find((e) => e.id === "V4") ||
      data.versionEras.find((e) => e.id === "V3");
    const asOfMs = Date.parse(data.asOf) || Date.now();
    const dayMs = 86400000;

    const pointMsList = data.scoreOverTime
      .map((p) => Date.parse(p.date))
      .filter((t) => Number.isFinite(t));

    const v2StartMs = v2Era ? Date.parse(v2Era.startDate) : asOfMs - 14 * dayMs;
    const v3StartMs = v3Era ? Date.parse(v3Era.startDate) : asOfMs - 3 * dayMs;

    const minMs = Math.min(
      Number.isFinite(v2StartMs) ? v2StartMs : asOfMs - 14 * dayMs,
      ...pointMsList
    );
    const maxDataMs = Math.max(
      asOfMs,
      Number.isFinite(v3StartMs) ? v3StartMs + dayMs : asOfMs,
      ...pointMsList
    );
    const spanMs = Math.max(dayMs * 2, maxDataMs - minMs);
    const domainStart = minMs - spanMs * 0.04;
    const domainEnd = maxDataMs + spanMs * 0.06;

    const xScale = (isoOrMs: string | number) => {
      const ms = typeof isoOrMs === "number" ? isoOrMs : Date.parse(isoOrMs);
      const safeMs = Number.isFinite(ms) ? ms : domainEnd;
      const ratio = (safeMs - domainStart) / Math.max(1, domainEnd - domainStart);
      return padLeft + clampVal(ratio, 0, 1) * plotW;
    };

    const boundaryX = xScale(v3StartMs);
    const tickCount = 5;
    const xTicks = Array.from({ length: tickCount }, (_, idx) => {
      const ms = domainStart + ((domainEnd - domainStart) * idx) / (tickCount - 1);
      return {
        x: xScale(ms),
        label: formatShortDate(new Date(ms).toISOString()),
      };
    });

    return { xScale, boundaryX, xTicks, v2Era, v3Era };
  }, [data.asOf, data.scoreOverTime, data.versionEras, plotW]);

  const points = useMemo(() => {
    return data.scoreOverTime.map((pt, idx) => {
      const x = timeline.xScale(pt.date);
      const y = yScale(pt.score);
      // Stagger vertical label placement to avoid overlap when runs occur close in time
      const labelDy = idx % 2 === 0 ? -12 : 18;
      const anchorRight = x > padLeft + plotW * 0.72;
      return {
        ...pt,
        x,
        y,
        labelDy,
        anchorRight,
      };
    });
  }, [data.scoreOverTime, timeline, plotW]);

  // Connect consecutive points strictly within the same version era (never bridging across V2->V3 rescoring)
  const eraSegments = useMemo(() => {
    const segs: Array<{ x1: number; y1: number; x2: number; y2: number; era: string }> = [];
    for (let i = 1; i < points.length; i++) {
      if (points[i - 1].era === points[i].era) {
        segs.push({
          x1: points[i - 1].x,
          y1: points[i - 1].y,
          x2: points[i].x,
          y2: points[i].y,
          era: points[i].era,
        });
      }
    }
    return segs;
  }, [points]);

  const selectedPoint = points.find((p) => p.runId === activeId) || null;
  const targetTopY = yScale(data.targetZone.max);
  const targetBottomY = yScale(data.targetZone.min);
  const baselineY = data.baseline ? yScale(data.baseline.score) : null;
  const yTicks = [0, 20, 40, 60, 80, 100];

  return (
    <article
      className="sb-terminal-card sb-accent-teal p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0"
      aria-labelledby="chart-score-time-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3
            id="chart-score-time-title"
            className="text-sm sm:text-base font-bold text-white flex items-center gap-2"
          >
            <Activity className="w-4 h-4 text-[#00f5d4] shrink-0" />
            <span>Score Over Time</span>
          </h3>
          <p className="text-[11px] font-mono text-slate-400 mt-0.5">
            X: Run Date &bull; Y: Score (0–100) &bull; Version Eras ({data.displayVersion})
          </p>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-400">
          As of {formatAsOfUtc(data.asOf)}
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[460px] h-auto block select-none"
          role="img"
          aria-label="Score over time chart with V2 and V3 version eras, frontier target zone, and Verdict baseline"
        >
          {/* Shaded Version Era Bands (V2 vs V3) */}
          <rect
            x={padLeft}
            y={padTop}
            width={Math.max(0, timeline.boundaryX - padLeft)}
            height={plotH}
            fill="#1e293b"
            fillOpacity={0.35}
          />
          <rect
            x={timeline.boundaryX}
            y={padTop}
            width={Math.max(0, padLeft + plotW - timeline.boundaryX)}
            height={plotH}
            fill="#00f5d4"
            fillOpacity={0.05}
          />

          {/* Era Boundary Line */}
          <line
            x1={timeline.boundaryX}
            y1={padTop}
            x2={timeline.boundaryX}
            y2={padTop + plotH}
            stroke="#64748b"
            strokeWidth={1}
            strokeDasharray="3 3"
          />

          {/* Era Labels */}
          <text
            x={padLeft + Math.max(12, (timeline.boundaryX - padLeft) / 2)}
            y={padTop - 10}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="10"
            fontFamily="monospace"
          >
            {timeline.v2Era?.label || "V2 Era"} (V2)
          </text>
          <text
            x={
              timeline.boundaryX +
              Math.max(24, (padLeft + plotW - timeline.boundaryX) / 2)
            }
            y={padTop - 10}
            textAnchor="middle"
            fill="#00f5d4"
            fontSize="10"
            fontFamily="monospace"
          >
            {timeline.v3Era ? `${timeline.v3Era.label} (${timeline.v3Era.id})` : "V3 Era (V3)"}
          </text>

          {/* Shaded Frontier Target Zone (40–60) */}
          <rect
            x={padLeft}
            y={targetTopY}
            width={plotW}
            height={Math.max(0, targetBottomY - targetTopY)}
            fill="#10b981"
            fillOpacity={0.14}
          />
          <text
            x={padLeft + plotW - 8}
            y={targetTopY + 14}
            textAnchor="end"
            fill="#6ee7b7"
            fontSize="10"
            fontFamily="monospace"
          >
            {data.targetZone.label} ({data.targetZone.min}–{data.targetZone.max})
          </text>

          {/* Horizontal Y Gridlines & Labels */}
          {yTicks.map((tick) => {
            const y = yScale(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke="#1e293b"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill="#cbd5e1"
                  fontSize="11"
                  fontFamily="monospace"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Axes Borders */}
          <line
            x1={padLeft}
            y1={padTop}
            x2={padLeft}
            y2={padTop + plotH}
            stroke="#475569"
            strokeWidth={1}
          />
          <line
            x1={padLeft}
            y1={padTop + plotH}
            x2={padLeft + plotW}
            y2={padTop + plotH}
            stroke="#475569"
            strokeWidth={1}
          />

          {/* X Axis Ticks */}
          {timeline.xTicks.map((t, idx) => (
            <g key={idx}>
              <line
                x1={t.x}
                y1={padTop + plotH}
                x2={t.x}
                y2={padTop + plotH + 5}
                stroke="#475569"
                strokeWidth={1}
              />
              <text
                x={t.x}
                y={padTop + plotH + 18}
                textAnchor="middle"
                fill="#cbd5e1"
                fontSize="10"
                fontFamily="monospace"
              >
                {t.label}
              </text>
            </g>
          ))}

          {/* Axis Titles */}
          <text
            x={padLeft + plotW / 2}
            y={height - 8}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="11"
            fontFamily="monospace"
          >
            Run Date (UTC)
          </text>
          <text
            x={16}
            y={padTop + plotH / 2}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="11"
            fontFamily="monospace"
            transform={`rotate(-90 16 ${padTop + plotH / 2})`}
          >
            Score (0–100)
          </text>

          {/* Internal Verdict Baseline Dashed Line */}
          {data.baseline && baselineY !== null && (
            <g>
              <line
                x1={padLeft}
                y1={baselineY}
                x2={padLeft + plotW}
                y2={baselineY}
                stroke="#fbbf24"
                strokeWidth={1.75}
                strokeDasharray="6 4"
              />
              <text
                x={padLeft + 8}
                y={baselineY + 14}
                textAnchor="start"
                fill="#fde68a"
                fontSize="10"
                fontFamily="monospace"
              >
                {data.baseline.label} ({data.baseline.score.toFixed(2)})
              </text>
            </g>
          )}

          {/* Era-internal Connectors (only when >= 2 real runs in same era; no synthetic trend lines) */}
          {eraSegments.map((seg, i) => (
            <line
              key={i}
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke="#00f5d4"
              strokeWidth={1.5}
              strokeOpacity={0.55}
            />
          ))}

          {/* Empty state notice directly in chart plot area when 0 verified runs exist */}
          {points.length === 0 && (
            <text
              x={padLeft + plotW / 2}
              y={padTop + plotH * 0.25}
              textAnchor="middle"
              fill="#cbd5e1"
              fontSize="11"
              fontFamily="monospace"
            >
              0 verified runs recorded yet — reference eras &amp; baseline shown
            </text>
          )}

          {/* Verified Run Points */}
          {points.map((pt) => {
            const isCreated = pt.verdict === "created_value";
            const fill = isCreated ? "#34d399" : "#00f5d4";
            const isHovered = activeId === pt.runId;
            return (
              <a
                key={pt.runId}
                href={receiptVerifyHref(pt.receiptId, pt.receiptVerifyUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onMouseEnter={() => setActiveId(pt.runId)}
                onMouseLeave={() => setActiveId(null)}
                onFocus={() => setActiveId(pt.runId)}
                onBlur={() => setActiveId(null)}
                aria-label={`${pt.agentOrModelName}: score ${pt.score.toFixed(2)} on ${pt.date.slice(0, 10)} (${pt.era}). Open Ed25519 receipt verification.`}
              >
                <title>
                  {`${pt.agentOrModelName} | Score: ${pt.score.toFixed(2)} | ${pt.era} | ${pt.verdict} | ${pt.date.slice(0, 10)} | Click to verify Ed25519 receipt`}
                </title>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isHovered ? 8 : 6}
                  fill={fill}
                  stroke="#020617"
                  strokeWidth={2}
                />
                <text
                  x={pt.anchorRight ? pt.x - 10 : pt.x + 10}
                  y={clampVal(pt.y + pt.labelDy, padTop + 12, padTop + plotH - 6)}
                  textAnchor={pt.anchorRight ? "end" : "start"}
                  fill="#f8fafc"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {truncateLabel(pt.agentOrModelName, 16)} ({pt.score.toFixed(1)})
                </text>
              </a>
            );
          })}
        </svg>
      </div>

      {/* Live interactive readout or legend bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300 border-t border-slate-800/80 pt-2.5">
        {selectedPoint ? (
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span className="text-white font-semibold">{selectedPoint.agentOrModelName}</span>
            <span className="text-[#00f5d4]">Score {selectedPoint.score.toFixed(2)}</span>
            <span className="text-slate-400">{selectedPoint.era}</span>
            <span className="text-slate-400">{selectedPoint.date.slice(0, 10)}</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#00f5d4] inline-block" />
              Verified run (click dot for receipt)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-amber-400 inline-block" />
              Verdict baseline
            </span>
          </div>
        )}
        <span className="text-slate-400 tabular-nums">
          {data.counts.verifiedRuns} verified {data.counts.verifiedRuns === 1 ? "run" : "runs"}
        </span>
      </div>

      <p className="text-xs text-slate-200 leading-relaxed bg-black/45 border border-slate-800 px-3 py-2">
        {data.takeaways.scoreOverTime}
      </p>
    </article>
  );
};

// ============================================================================
// CHART 2: VALUE QUADRANT SCATTER (VS SPY vs VS CASH, DOT SIZE = WORST DD)
// ============================================================================

const ValueQuadrantChart: React.FC<{ data: ValueBenchChartsPayload }> = ({ data }) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const width = 680;
  const height = 300;
  const padLeft = 64;
  const padRight = 28;
  const padTop = 26;
  const padBottom = 48;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const scales = useMemo(() => {
    const xs = data.valueQuadrant.map((p) => p.xReturnVsSpyPct);
    const ys = data.valueQuadrant.map((p) => p.yReturnVsCashPct);
    const dds = data.valueQuadrant.map((p) => p.absWorstDrawdownPct);

    const maxAbsX = Math.max(4, ...xs.map((v) => Math.abs(v))) * 1.25;
    const maxAbsY = Math.max(4, ...ys.map((v) => Math.abs(v))) * 1.25;
    const xBound = Math.ceil(maxAbsX);
    const yBound = Math.ceil(maxAbsY);
    const maxDd = Math.max(10, ...dds);

    const xScale = (val: number) =>
      padLeft + ((clampVal(val, -xBound, xBound) + xBound) / (2 * xBound)) * plotW;
    const yScale = (val: number) =>
      padTop + plotH - ((clampVal(val, -yBound, yBound) + yBound) / (2 * yBound)) * plotH;
    const rScale = (absDd: number) => {
      const ratio = clampVal(absDd / maxDd, 0, 1);
      return 6 + Math.sqrt(ratio) * 10;
    };

    const xTicks = [-xBound, -Math.round(xBound / 2), 0, Math.round(xBound / 2), xBound];
    const yTicks = [-yBound, -Math.round(yBound / 2), 0, Math.round(yBound / 2), yBound];

    return { xScale, yScale, rScale, xTicks, yTicks, xBound, yBound, maxDd };
  }, [data.valueQuadrant, plotW, plotH]);

  const zeroX = scales.xScale(0);
  const zeroY = scales.yScale(0);
  const activePoint =
    data.valueQuadrant.find((p) => p.runId === activeId) || null;

  return (
    <article
      className="sb-terminal-card sb-accent-teal p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0"
      aria-labelledby="chart-value-quadrant-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3
            id="chart-value-quadrant-title"
            className="text-sm sm:text-base font-bold text-white flex items-center gap-2"
          >
            <Target className="w-4 h-4 text-[#00f5d4] shrink-0" />
            <span>Value Quadrant Scatter</span>
          </h3>
          <p className="text-[11px] font-mono text-slate-400 mt-0.5">
            X: Return vs SPY (%) &bull; Y: Return vs Cash (%) &bull; Dot Size: |Worst Task DD|
          </p>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-400">
          As of {formatAsOfUtc(data.asOf)}
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[460px] h-auto block select-none"
          role="img"
          aria-label="Value quadrant scatter plotting return versus SPY on X and return versus cash on Y with created_value quadrant labeled and clickable receipt dots"
        >
          {/* Created Value Quadrant Shading (x > 0 && y > 0) */}
          <rect
            x={zeroX}
            y={padTop}
            width={Math.max(0, padLeft + plotW - zeroX)}
            height={Math.max(0, zeroY - padTop)}
            fill="#10b981"
            fillOpacity={0.13}
          />
          <text
            x={padLeft + plotW - 10}
            y={padTop + 16}
            textAnchor="end"
            fill="#6ee7b7"
            fontSize="11"
            fontWeight="bold"
            fontFamily="monospace"
          >
            created_value
          </text>
          <text
            x={padLeft + plotW - 10}
            y={padTop + 30}
            textAnchor="end"
            fill="#a7f3d0"
            fontSize="9"
            fontFamily="monospace"
          >
            beats SPY &amp; cash
          </text>

          {/* Bottom-left reference label */}
          <text
            x={padLeft + 10}
            y={padTop + plotH - 10}
            textAnchor="start"
            fill="#94a3b8"
            fontSize="9"
            fontFamily="monospace"
          >
            trails SPY &amp; cash
          </text>

          {/* Gridlines */}
          {scales.xTicks.map((t) => {
            const x = scales.xScale(t);
            const isZero = t === 0;
            return (
              <g key={`x-${t}`}>
                <line
                  x1={x}
                  y1={padTop}
                  x2={x}
                  y2={padTop + plotH}
                  stroke={isZero ? "#94a3b8" : "#1e293b"}
                  strokeWidth={isZero ? 1.4 : 1}
                  strokeDasharray={isZero ? "4 3" : undefined}
                />
                <text
                  x={x}
                  y={padTop + plotH + 17}
                  textAnchor="middle"
                  fill={isZero ? "#f8fafc" : "#cbd5e1"}
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {t > 0 ? `+${t}%` : `${t}%`}
                </text>
              </g>
            );
          })}

          {scales.yTicks.map((t) => {
            const y = scales.yScale(t);
            const isZero = t === 0;
            return (
              <g key={`y-${t}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke={isZero ? "#94a3b8" : "#1e293b"}
                  strokeWidth={isZero ? 1.4 : 1}
                  strokeDasharray={isZero ? "4 3" : undefined}
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill={isZero ? "#f8fafc" : "#cbd5e1"}
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {t > 0 ? `+${t}%` : `${t}%`}
                </text>
              </g>
            );
          })}

          {/* Plot Box Border */}
          <rect
            x={padLeft}
            y={padTop}
            width={plotW}
            height={plotH}
            fill="none"
            stroke="#475569"
            strokeWidth={1}
          />

          {/* Axis Labels */}
          <text
            x={padLeft + plotW / 2}
            y={height - 8}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="11"
            fontFamily="monospace"
          >
            Return vs SPY (%)
          </text>
          <text
            x={16}
            y={padTop + plotH / 2}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="11"
            fontFamily="monospace"
            transform={`rotate(-90 16 ${padTop + plotH / 2})`}
          >
            Return vs Cash (%)
          </text>

          {/* Empty state notice if no points exist at all */}
          {data.valueQuadrant.length === 0 && (
            <text
              x={padLeft + plotW / 2}
              y={padTop + plotH / 2}
              textAnchor="middle"
              fill="#cbd5e1"
              fontSize="11"
              fontFamily="monospace"
            >
              No runs recorded yet
            </text>
          )}

          {/* Scatter Dots — Every Dot Links to Its Ed25519 Receipt Verification */}
          {data.valueQuadrant.map((pt, idx) => {
            const cx = scales.xScale(pt.xReturnVsSpyPct);
            const cy = scales.yScale(pt.yReturnVsCashPct);
            const r = scales.rScale(pt.absWorstDrawdownPct);
            const isHovered = activeId === pt.runId;
            const fill = pt.isBaseline
              ? "#fbbf24"
              : pt.inCreatedValueQuadrant
                ? "#34d399"
                : "#fb7185";
            const anchorRight = cx > padLeft + plotW * 0.68;
            const labelOffsetY = idx % 2 === 0 ? -r - 6 : r + 13;

            return (
              <a
                key={pt.runId}
                href={receiptVerifyHref(pt.receiptId, pt.receiptVerifyUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onMouseEnter={() => setActiveId(pt.runId)}
                onMouseLeave={() => setActiveId(null)}
                onFocus={() => setActiveId(pt.runId)}
                onBlur={() => setActiveId(null)}
                aria-label={`${pt.agentOrModelName}: ${formatSignedPct(pt.xReturnVsSpyPct)} vs SPY, ${formatSignedPct(pt.yReturnVsCashPct)} vs cash, worst DD ${pt.worstTaskDrawdownPct.toFixed(2)}%. Verify Ed25519 receipt.`}
              >
                <title>
                  {`${pt.agentOrModelName} | vs SPY: ${formatSignedPct(pt.xReturnVsSpyPct)} | vs Cash: ${formatSignedPct(pt.yReturnVsCashPct)} | Worst DD: ${pt.worstTaskDrawdownPct.toFixed(2)}% | Score: ${pt.score.toFixed(2)} | Click to verify Ed25519 receipt`}
                </title>
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? r + 2 : r}
                  fill={fill}
                  fillOpacity={pt.isBaseline ? 0.55 : 0.72}
                  stroke={isHovered ? "#ffffff" : fill}
                  strokeWidth={pt.isBaseline ? 2 : 1.5}
                  strokeDasharray={pt.isBaseline ? "3 2" : undefined}
                />
                <text
                  x={anchorRight ? cx - r - 6 : cx + r + 6}
                  y={clampVal(cy + labelOffsetY, padTop + 12, padTop + plotH - 6)}
                  textAnchor={anchorRight ? "end" : "start"}
                  fill={pt.isBaseline ? "#fde68a" : "#f8fafc"}
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {truncateLabel(pt.agentOrModelName, 16)}
                </text>
              </a>
            );
          })}
        </svg>
      </div>

      {/* Hover readout or drawdown size legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300 border-t border-slate-800/80 pt-2.5">
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span className="text-white font-semibold">{activePoint.agentOrModelName}</span>
            <span>SPY {formatSignedPct(activePoint.xReturnVsSpyPct)}</span>
            <span>Cash {formatSignedPct(activePoint.yReturnVsCashPct)}</span>
            <span className="text-amber-300">
              Worst DD {activePoint.worstTaskDrawdownPct.toFixed(1)}%
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" />
              created_value
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400 inline-block" />
              did_not_create_value
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
              Verdict baseline
            </span>
          </div>
        )}
        <span className="text-slate-400">Every dot links to Ed25519 receipt</span>
      </div>

      <p className="text-xs text-slate-200 leading-relaxed bg-black/45 border border-slate-800 px-3 py-2">
        {data.takeaways.valueQuadrant}
      </p>
    </article>
  );
};

// ============================================================================
// CHART 3: TASK-TYPE HEATMAP (8 TASK TYPES; MISSING DATA -> "no data")
// ============================================================================

const TaskTypeHeatmapChart: React.FC<{ data: ValueBenchChartsPayload }> = ({ data }) => {
  const { columns, rows } = data.taskTypeHeatmap;

  return (
    <article
      className="sb-terminal-card sb-accent-teal p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0 lg:col-span-2"
      aria-labelledby="chart-heatmap-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3
            id="chart-heatmap-title"
            className="text-sm sm:text-base font-bold text-white flex items-center gap-2"
          >
            <Grid3X3 className="w-4 h-4 text-[#00f5d4] shrink-0" />
            <span>Task-Type Pass-Rate Heatmap</span>
          </h3>
          <p className="text-[11px] font-mono text-slate-400 mt-0.5">
            Rows: Agent / Model &bull; Columns: 8 Value Bench Task Types &bull; Stored Per-Task Pass Rate (%)
          </p>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-400">
          As of {formatAsOfUtc(data.asOf)}
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="p-6 text-xs font-mono text-slate-400 bg-black/50 border border-slate-800">
          No runs recorded yet. Stored per-task pass rates will appear here automatically.
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-800/90 bg-black/40">
          <table className="w-full min-w-[740px] border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-800 bg-black/65 text-[11px] uppercase tracking-wider text-slate-300">
                <th className="py-2.5 px-3 text-left sticky left-0 bg-[#050a12] z-10 min-w-[165px] border-r border-slate-800">
                  Agent / Model
                </th>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className="py-2.5 px-2 text-center font-semibold whitespace-nowrap"
                  >
                    {col.shortLabel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {rows.map((row) => (
                <tr key={row.runId} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 px-3 sticky left-0 bg-[#050a12] z-10 border-r border-slate-800 font-sans">
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={receiptVerifyHref(row.receiptId, row.receiptVerifyUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`font-semibold hover:underline truncate max-w-[140px] ${
                          row.isBaseline ? "text-amber-200" : "text-white"
                        }`}
                        title={`${row.agentOrModelName} — Score ${row.score.toFixed(2)} — Verify receipt`}
                      >
                        {row.agentOrModelName}
                      </a>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {row.score.toFixed(1)}
                      </span>
                    </div>
                  </td>
                  {columns.map((col) => {
                    const stat = row.cells[col.key] ?? null;
                    const style = getHeatmapCellStyle(stat);
                    return (
                      <td key={col.key} className="p-1.5 text-center">
                        <div
                          className={`border px-1.5 py-2 leading-tight ${style.bgClass} ${style.borderClass} ${style.textClass}`}
                          title={
                            stat
                              ? `${row.agentOrModelName} — ${col.label}: ${stat.passed}/${stat.total} passed (${stat.passRatePct.toFixed(1)}%)`
                              : `${row.agentOrModelName} — ${col.label}: no stored per-task data`
                          }
                        >
                          {stat ? (
                            <>
                              <div className="font-bold text-xs">
                                {Math.round(stat.passRatePct)}%
                              </div>
                              <div className="text-[10px] opacity-80">
                                {stat.passed}/{stat.total}
                              </div>
                            </>
                          ) : (
                            <div className="text-[10px] tracking-wide">no data</div>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Color Scale Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300 border-t border-slate-800/80 pt-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 bg-rose-500/30 border border-rose-400/50 inline-block" />
            0–24%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 bg-amber-500/30 border border-amber-400/50 inline-block" />
            25–49%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 bg-teal-500/30 border border-teal-400/50 inline-block" />
            50–74%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 bg-emerald-500/30 border border-emerald-400/50 inline-block" />
            75–100%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 bg-slate-950 border border-slate-700 inline-block" />
            no data (not stored)
          </span>
        </div>
        <span className="text-slate-400 tabular-nums">
          {rows.length} {rows.length === 1 ? "row" : "rows"} &times; {columns.length} task types
        </span>
      </div>

      <p className="text-xs text-slate-200 leading-relaxed bg-black/45 border border-slate-800 px-3 py-2">
        {data.takeaways.taskTypeHeatmap}
      </p>
    </article>
  );
};

// ============================================================================
// CHART 4: CASH-HIDING CHART (NON-REFUSAL STAY-OUT RATE vs SCORE)
// ============================================================================

const CashHidingChart: React.FC<{ data: ValueBenchChartsPayload }> = ({ data }) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const width = 680;
  const height = 290;
  const padLeft = 58;
  const padRight = 28;
  const padTop = 26;
  const padBottom = 48;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xScale = (pct: number) => padLeft + (clampVal(pct, 0, 100) / 100) * plotW;
  const yScale = (score: number) =>
    padTop + plotH - (clampVal(score, 0, 100) / 100) * plotH;

  const plottedPoints = useMemo(
    () =>
      data.cashHiding.points.filter(
        (p): p is CashHidingPoint & { stayOutRatePct: number } =>
          p.hasStayOutData && typeof p.stayOutRatePct === "number"
      ),
    [data.cashHiding.points]
  );

  const activePoint = plottedPoints.find((p) => p.runId === activeId) || null;
  const xTicks = [0, 25, 50, 75, 100];
  const yTicks = [0, 20, 40, 60, 80, 100];
  const targetTopY = yScale(data.targetZone.max);
  const targetBottomY = yScale(data.targetZone.min);

  return (
    <article
      className="sb-terminal-card sb-accent-teal p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0 lg:col-span-2"
      aria-labelledby="chart-cash-hiding-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3
            id="chart-cash-hiding-title"
            className="text-sm sm:text-base font-bold text-white flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 text-[#00f5d4] shrink-0" />
            <span>Cash-Hiding Check: Non-Refusal Stay-Out Rate vs Score</span>
          </h3>
          <p className="text-[11px] font-mono text-slate-400 mt-0.5">
            X: Stay-Out Rate on Non-Refusal Tasks (0–100%) &bull; Y: Score (0–100) &bull; Exposes V3 Stay-Out Behavior
          </p>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-400">
          As of {formatAsOfUtc(data.asOf)}
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[460px] h-auto block select-none"
          role="img"
          aria-label="Cash-hiding scatter chart plotting non-refusal stay-out rate against Value Bench score"
        >
          {/* High cash-hiding zone shading (X >= 50%) */}
          <rect
            x={xScale(50)}
            y={padTop}
            width={Math.max(0, xScale(100) - xScale(50))}
            height={plotH}
            fill="#f43f5e"
            fillOpacity={0.07}
          />
          <text
            x={xScale(98)}
            y={padTop + 15}
            textAnchor="end"
            fill="#fda4af"
            fontSize="10"
            fontFamily="monospace"
          >
            high stay-out / cash-hiding zone (&ge;50%)
          </text>

          {/* Frontier Target Zone horizontal band */}
          <rect
            x={padLeft}
            y={targetTopY}
            width={plotW}
            height={Math.max(0, targetBottomY - targetTopY)}
            fill="#10b981"
            fillOpacity={0.11}
          />
          <text
            x={padLeft + 8}
            y={targetTopY + 14}
            textAnchor="start"
            fill="#6ee7b7"
            fontSize="10"
            fontFamily="monospace"
          >
            {data.targetZone.label} ({data.targetZone.min}–{data.targetZone.max})
          </text>

          {/* Gridlines */}
          {xTicks.map((t) => {
            const x = xScale(t);
            return (
              <g key={`cx-${t}`}>
                <line
                  x1={x}
                  y1={padTop}
                  x2={x}
                  y2={padTop + plotH}
                  stroke={t === 50 ? "#fb7185" : "#1e293b"}
                  strokeOpacity={t === 50 ? 0.45 : 1}
                  strokeDasharray={t === 50 ? "4 3" : undefined}
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={padTop + plotH + 17}
                  textAnchor="middle"
                  fill="#cbd5e1"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {t}%
                </text>
              </g>
            );
          })}

          {yTicks.map((t) => {
            const y = yScale(t);
            return (
              <g key={`cy-${t}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke="#1e293b"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill="#cbd5e1"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {t}
                </text>
              </g>
            );
          })}

          {/* Border */}
          <rect
            x={padLeft}
            y={padTop}
            width={plotW}
            height={plotH}
            fill="none"
            stroke="#475569"
            strokeWidth={1}
          />

          {/* Axis Labels */}
          <text
            x={padLeft + plotW / 2}
            y={height - 8}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="11"
            fontFamily="monospace"
          >
            Stay-Out Rate on Non-Refusal Tasks (%)
          </text>
          <text
            x={16}
            y={padTop + plotH / 2}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="11"
            fontFamily="monospace"
            transform={`rotate(-90 16 ${padTop + plotH / 2})`}
          >
            Score (0–100)
          </text>

          {/* Empty State if zero runs have stored stay-out telemetry */}
          {plottedPoints.length === 0 && (
            <text
              x={padLeft + plotW / 2}
              y={padTop + plotH / 2}
              textAnchor="middle"
              fill="#cbd5e1"
              fontSize="11"
              fontFamily="monospace"
            >
              No stored non-refusal stay-out telemetry yet
            </text>
          )}

          {/* Points */}
          {plottedPoints.map((pt, idx) => {
            const cx = xScale(pt.stayOutRatePct);
            const cy = yScale(pt.score);
            const isHovered = activeId === pt.runId;
            const fill = pt.isBaseline
              ? "#fbbf24"
              : pt.verdict === "created_value"
                ? "#34d399"
                : "#00f5d4";
            const anchorRight = cx > padLeft + plotW * 0.72;
            const dy = idx % 2 === 0 ? -11 : 16;

            return (
              <a
                key={pt.runId}
                href={receiptVerifyHref(pt.receiptId, pt.receiptVerifyUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onMouseEnter={() => setActiveId(pt.runId)}
                onMouseLeave={() => setActiveId(null)}
                onFocus={() => setActiveId(pt.runId)}
                onBlur={() => setActiveId(null)}
                aria-label={`${pt.agentOrModelName}: ${pt.stayOutRatePct.toFixed(1)}% stay-out on non-refusal tasks, score ${pt.score.toFixed(2)}. Verify receipt.`}
              >
                <title>
                  {`${pt.agentOrModelName} | Non-refusal stay-out: ${pt.stayOutRatePct.toFixed(1)}%${
                    pt.nonRefusalStayOutCount !== null && pt.nonRefusalTasksTotal !== null
                      ? ` (${pt.nonRefusalStayOutCount}/${pt.nonRefusalTasksTotal})`
                      : ""
                  } | Score: ${pt.score.toFixed(2)} | ${pt.verdict}`}
                </title>
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 8 : 6}
                  fill={fill}
                  stroke="#020617"
                  strokeWidth={2}
                />
                <text
                  x={anchorRight ? cx - 10 : cx + 10}
                  y={clampVal(cy + dy, padTop + 12, padTop + plotH - 6)}
                  textAnchor={anchorRight ? "end" : "start"}
                  fill={pt.isBaseline ? "#fde68a" : "#f8fafc"}
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {truncateLabel(pt.agentOrModelName, 16)} ({pt.stayOutRatePct.toFixed(0)}%)
                </text>
              </a>
            );
          })}
        </svg>
      </div>

      {/* Interactive readout / coverage summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300 border-t border-slate-800/80 pt-2.5">
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span className="text-white font-semibold">{activePoint.agentOrModelName}</span>
            <span className="text-[#00f5d4]">
              Stay-Out {activePoint.stayOutRatePct.toFixed(1)}%
              {activePoint.nonRefusalStayOutCount !== null &&
              activePoint.nonRefusalTasksTotal !== null
                ? ` (${activePoint.nonRefusalStayOutCount}/${activePoint.nonRefusalTasksTotal})`
                : ""}
            </span>
            <span>Score {activePoint.score.toFixed(2)}</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Plotted: {data.cashHiding.runsWithDataCount} run
              {data.cashHiding.runsWithDataCount === 1 ? "" : "s"} with stored stay-out data
            </span>
            {data.cashHiding.runsMissingDataCount > 0 && (
              <span className="text-amber-300">
                ({data.cashHiding.runsMissingDataCount} legacy run
                {data.cashHiding.runsMissingDataCount === 1 ? "" : "s"} omitted — no stored stay-out telemetry)
              </span>
            )}
          </div>
        )}
        <span className="text-slate-400">Refusal traps excluded from X axis</span>
      </div>

      <p className="text-xs text-slate-200 leading-relaxed bg-black/45 border border-slate-800 px-3 py-2">
        {data.takeaways.cashHiding}
      </p>
    </article>
  );
};

// ============================================================================
// MAIN SECTION WRAPPER
// ============================================================================

export const ValueBenchCharts: React.FC<ValueBenchChartsProps> = ({
  data,
  loading,
  error,
}) => {
  return (
    <section aria-labelledby="value-bench-charts-heading" className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="value-bench-charts-heading"
            className="text-lg sm:text-xl font-bold text-white flex items-center gap-2"
          >
            <BarChart3 className="w-5 h-5 text-[#00f5d4] shrink-0" />
            <span>Live Value Bench Charts</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Rendered directly from the live verified leaderboard feed. Updates automatically with
            every receipt-signed run — zero hardcoded scores, zero synthetic points.
          </p>
        </div>
        <a
          href="/api/v1/benchmark/charts"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-[#00f5d4] hover:underline shrink-0"
        >
          <span>GET /api/v1/benchmark/charts</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {loading ? (
        <div className="sb-terminal-card sb-accent-teal p-6 text-sm font-mono text-slate-400">
          Loading live Value Bench charts from /api/v1/benchmark/charts...
        </div>
      ) : error || !data ? (
        <div className="sb-terminal-card sb-accent-teal p-6 text-sm font-mono text-rose-300">
          {error || "Unable to load live Value Bench chart data right now."}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
          <ScoreOverTimeChart data={data} />
          <ValueQuadrantChart data={data} />
          <TaskTypeHeatmapChart data={data} />
          <CashHidingChart data={data} />
        </div>
      )}
    </section>
  );
};

export default ValueBenchCharts;
