import React from "react";
import type {
  ArenaScenario,
  CharacterSimEvent,
  ConceptSimEvent,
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
  characters: SimulatedAgentStation[];
  characterEvents: CharacterSimEvent[];
  conceptEvents?: ConceptSimEvent[];
  humanEquity?: number;
  flashEvent?: "LIQUIDATION" | "STOP_LOSS" | "TAKE_PROFIT" | "TAKE_PROFIT_RECKLESS" | null;
  isRunning?: boolean;
  isFinalTenSeconds?: boolean;
  compactMobile?: boolean;
  compactTuneOpen?: boolean;
  zoomMode?: "FOLLOW" | "FULL";
  onToggleZoomMode?: () => void;
  simpleMode?: boolean;
  isMobileViewport?: boolean;
  mobileControlsOverlay?: React.ReactNode;
  bigScreenCompactHeight?: boolean;
}

const EXPLOSION_SHARDS: ReadonlyArray<{ sx: string; sy: string; color: string }> = [
  { sx: "28px", sy: "0px", color: "#fb7185" },
  { sx: "20px", sy: "-20px", color: "#fda4af" },
  { sx: "0px", sy: "-28px", color: "#f43f5e" },
  { sx: "-20px", sy: "-20px", color: "#fecdd3" },
  { sx: "-28px", sy: "0px", color: "#fb7185" },
  { sx: "-20px", sy: "20px", color: "#fda4af" },
  { sx: "0px", sy: "28px", color: "#f43f5e" },
  { sx: "20px", sy: "20px", color: "#ffffff" },
];

const ROLLING_WINDOW_SECONDS = 28;

function resolveRivalCrystalColor(idOrName: string, fallbackColor: string): string {
  const key = idOrName.toLowerCase();
  const hex = fallbackColor.toLowerCase();
  if (key.includes("aegis")) return "#00f5d4";
  if (key.includes("fomo")) return "#f43f5e";
  if (key.includes("diamond")) return "#38bdf8";
  if (
    key.includes("paper") ||
    hex === "#f59e0b" ||
    hex === "#fbbf24" ||
    hex === "#d97706"
  ) {
    return "#bae6fd";
  }
  return fallbackColor;
}

type RivalGlyphKind = "shield" | "flame" | "diamond" | "plane" | "you";

function getRivalGlyphKind(idOrLabel: string): RivalGlyphKind {
  const key = idOrLabel.toLowerCase();
  if (key.includes("aegis")) return "shield";
  if (key.includes("fomo")) return "flame";
  if (key.includes("diamond")) return "diamond";
  if (key.includes("paper")) return "plane";
  return "you";
}

function getFullRivalChartName(idOrLabel: string, fallback: string): string {
  const key = idOrLabel.toLowerCase();
  if (key.includes("aegis")) return "AEGIS";
  if (key.includes("fomo")) return "FOMO";
  if (key.includes("diamond")) return "DIAMOND HANDS";
  if (key.includes("paper")) return "PAPER HANDS";
  return fallback.toUpperCase();
}

function renderSvgRivalGlyph(kind: RivalGlyphKind, x: number, y: number, color: string, scale = 1) {
  switch (kind) {
    case "shield":
      return (
        <g transform={`translate(${x}, ${y}) scale(${scale})`}>
          <path
            d="M 0 -5.2 L 4.4 -3.4 V 0.5 C 4.4 3.2 2.3 5 0 5.8 C -2.3 5 -4.4 3.2 -4.4 0.5 V -3.4 Z"
            fill={`${color}44`}
            stroke={color}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M 0 -4.2 L -3.3 -2.7 V 0.4 C -3.3 2.4 -1.8 3.9 0 4.6 Z"
            fill="#e0faff"
            fillOpacity="0.28"
          />
          <line x1="0" y1="-4.5" x2="0" y2="5" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="0.7" />
        </g>
      );
    case "flame":
      return (
        <g transform={`translate(${x}, ${y}) scale(${scale})`}>
          <path
            d="M 0.5 -5.6 C 3.3 -2.5 4.4 -0.1 4 2.4 C 3.5 4.6 1.8 5.7 0 5.7 C -2.2 5.7 -4.1 4 -4.1 1.6 C -4.1 -0.6 -2.3 -2.1 -1.4 -3.2 C -1.3 -1.4 -0.3 -0.8 0.1 -1.8 C 0.6 -2.9 0.5 -4.4 0.5 -5.6 Z"
            fill={`${color}58`}
            stroke={color}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <path
            d="M 0 -1.2 C 1.3 0.2 1.8 1.5 1.5 2.8 C 1.2 3.9 0.6 4.4 0 4.4 C -0.9 4.4 -1.6 3.7 -1.6 2.6 C -1.6 1.5 -0.8 0.5 0 -1.2 Z"
            fill="#fff1f2"
            fillOpacity="0.88"
          />
        </g>
      );
    case "diamond":
      return (
        <g transform={`translate(${x}, ${y}) scale(${scale})`}>
          <polygon
            points="-3.2,-4.4 3.2,-4.4 5.4,-1.2 0,5.2 -5.4,-1.2"
            fill={`${color}52`}
            stroke={color}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <polygon points="-3.2,-4.4 3.2,-4.4 1.9,-1.2 -1.9,-1.2" fill="#e0f2fe" fillOpacity="0.82" />
          <line x1="-5.2" y1="-1.2" x2="5.2" y2="-1.2" stroke="#ffffff" strokeOpacity="0.72" strokeWidth="0.75" />
        </g>
      );
    case "plane":
      return (
        <g transform={`translate(${x}, ${y}) scale(${scale})`}>
          <path
            d="M -5 0.6 L 5.2 -4.2 L 2 4.8 L -0.6 1.7 Z"
            fill={`${color}48`}
            stroke={color}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <line x1="5" y1="-4" x2="-0.6" y2="1.7" stroke="#ffffff" strokeOpacity="0.82" strokeWidth="0.85" />
        </g>
      );
    case "you":
    default:
      return (
        <circle
          cx={x}
          cy={y}
          r="3.2"
          fill="#ffffff"
          stroke={color}
          strokeWidth="1.2"
        />
      );
  }
}

function buildSmoothCurvePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  let d = `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

function formatCompactEquity(equity: number): string {
  const k = equity / 1000;
  return k >= 100 ? `$${Math.round(k)}k` : `$${k.toFixed(0)}k`;
}

function getRegimeVisuals(regime: ArenaScenario["bars"][number]["regime"]) {
  switch (regime) {
    case "Sweep":
      return {
        frameClass: "arena-regime-sweep",
        lineColor: "#fb7185",
        fillTop: "#f43f5e",
        labelClass: "text-rose-400",
        tag: "SWEEP · HIGH DANGER",
      };
    case "Expansion":
      return {
        frameClass: "arena-regime-expansion",
        lineColor: "#00f5d4",
        fillTop: "#00f5d4",
        labelClass: "text-[#00f5d4]",
        tag: "EXPANSION · FAST TAPE",
      };
    case "Trend":
      return {
        frameClass: "arena-regime-trend",
        lineColor: "#10b981",
        fillTop: "#10b981",
        labelClass: "text-emerald-300",
        tag: "TREND · CLEAN FLOW",
      };
    case "Mean Revert":
      return {
        frameClass: "arena-regime-mean",
        lineColor: "#67e8f9",
        fillTop: "#67e8f9",
        labelClass: "text-cyan-200",
        tag: "MEAN REVERT",
      };
    case "Compression":
    default:
      return {
        frameClass: "arena-regime-compression",
        lineColor: "#38bdf8",
        fillTop: "#38bdf8",
        labelClass: "text-sky-300",
        tag: "COMPRESSION · COIL",
      };
  }
}

export const SoloOpsChart: React.FC<SoloOpsChartProps> = ({
  scenario,
  tick,
  position,
  trades,
  previewStopLossPct,
  previewTakeProfitPct,
  characters,
  characterEvents,
  conceptEvents = [],
  humanEquity,
  flashEvent = null,
  isRunning = false,
  isFinalTenSeconds = false,
  compactMobile = false,
  compactTuneOpen = false,
  zoomMode = "FOLLOW",
  onToggleZoomMode,
  simpleMode = true,
  isMobileViewport = false,
  mobileControlsOverlay,
  bigScreenCompactHeight = false,
}) => {
  const isBigScreen = !isMobileViewport;
  const svgContainerRef = React.useRef<HTMLDivElement | null>(null);
  const [measuredBox, setMeasuredBox] = React.useState<{ w: number; h: number }>({
    w: 1240,
    h: 340,
  });

  React.useEffect(() => {
    if (!isBigScreen) return;
    const el = svgContainerRef.current;
    if (!el || typeof window === "undefined") return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width >= 320 && rect.height >= 160) {
        const nextW = Math.round(Math.max(820, Math.min(1500, rect.width)));
        const nextH = Math.round(Math.max(220, Math.min(480, rect.height)));
        setMeasuredBox((prev) =>
          Math.abs(prev.w - nextW) <= 2 && Math.abs(prev.h - nextH) <= 2
            ? prev
            : { w: nextW, h: nextH }
        );
      }
    };

    updateSize();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, [isBigScreen]);

  const safeTick = Math.max(0, Math.min(tick, scenario.bars.length - 1));
  const totalSlots = Math.max(scenario.bars.length - 1, 1);
  // Seed opening candlesticks + white-hot curve + 4 rival tendrils pre-mission so the chart is alive immediately
  const isPreMissionPreview = safeTick === 0 && !position && trades.length === 0;
  const renderTick = isPreMissionPreview
    ? Math.min(18, scenario.bars.length - 1)
    : safeTick;

  // Rolling 28s live follow window (default) vs Full 90s overview
  const isFollowZoom = zoomMode === "FOLLOW";
  const windowEnd = isFollowZoom
    ? Math.max(ROLLING_WINDOW_SECONDS - 2, Math.min(totalSlots, renderTick + 4))
    : totalSlots;
  const windowStart = isFollowZoom
    ? Math.max(0, windowEnd - ROLLING_WINDOW_SECONDS)
    : 0;
  const windowSpan = Math.max(1, windowEnd - windowStart);

  // Compute tight Y-axis price bounds around active window bars + SL/TP goal/safety rails (NEVER distorted by rival trails)
  const yScaleEnd = Math.min(
    scenario.bars.length,
    Math.max(windowStart + 14, renderTick + 1)
  );
  const visibleBars = scenario.bars.slice(windowStart, yScaleEnd);
  const currentBar = scenario.bars[renderTick];
  const prevBar = scenario.bars[Math.max(0, renderTick - 1)];
  const sessionDeltaPct =
    ((currentBar.close - scenario.basePrice) / scenario.basePrice) * 100;
  const barDeltaPct =
    prevBar.close > 0 ? ((currentBar.close - prevBar.close) / prevBar.close) * 100 : 0;

  const regimeVis = getRegimeVisuals(currentBar.regime);

  let minPrice = Infinity;
  let maxPrice = -Infinity;
  for (const b of visibleBars) {
    if (b.low < minPrice) minPrice = b.low;
    if (b.high > maxPrice) maxPrice = b.high;
  }

  const latestTrade = trades.length > 0 ? trades[trades.length - 1] : null;
  const anchoredSide: "LONG" | "SHORT" =
    position !== null
      ? position.side
      : latestTrade !== null
      ? latestTrade.side
      : "LONG";
  const isShortPosition = anchoredSide === "SHORT";
  const lockedEntryPrice: number | null =
    position !== null
      ? position.entryPrice
      : latestTrade !== null
      ? latestTrade.entryPrice
      : null;
  const isEntryAnchored = lockedEntryPrice !== null;
  const referenceEntryPrice = lockedEntryPrice ?? currentBar.close;

  const activeStopPctLabel =
    position !== null
      ? position.stopLossPct
      : latestTrade !== null
      ? latestTrade.stopLossPct
      : previewStopLossPct;
  const activeTargetPctLabel =
    position !== null
      ? position.takeProfitPct
      : latestTrade !== null
      ? latestTrade.takeProfitPct
      : previewTakeProfitPct;

  const activeStopPrice =
    position !== null
      ? position.stopPrice
      : activeStopPctLabel !== null
      ? Number(
          (
            referenceEntryPrice *
            (isShortPosition ? 1 + activeStopPctLabel / 100 : 1 - activeStopPctLabel / 100)
          ).toFixed(2)
        )
      : null;
  const activeTargetPrice =
    position !== null
      ? position.takeProfitPrice
      : activeTargetPctLabel !== null
      ? Number(
          (
            referenceEntryPrice *
            (isShortPosition ? 1 - activeTargetPctLabel / 100 : 1 + activeTargetPctLabel / 100)
          ).toFixed(2)
        )
      : null;

  if (lockedEntryPrice !== null) {
    minPrice = Math.min(minPrice, lockedEntryPrice);
    maxPrice = Math.max(maxPrice, lockedEntryPrice);
  }
  if (activeStopPrice !== null) {
    minPrice = Math.min(minPrice, activeStopPrice);
    maxPrice = Math.max(maxPrice, activeStopPrice);
  }
  if (activeTargetPrice !== null) {
    minPrice = Math.min(minPrice, activeTargetPrice);
    maxPrice = Math.max(maxPrice, activeTargetPrice);
  }

  const rawRange = Math.max(maxPrice - minPrice, currentBar.close * 0.015);
  const padY = rawRange * 0.14;
  const yMin = minPrice - padY;
  const yMax = maxPrice + padY;

  // Edge-to-edge viewBox: exact 440x244 on mobile (<900px); live 1:1 CSS-pixel viewBox on 900px+ so zero empty sides & crisp 16px+ typography
  const width = isMobileViewport ? 440 : measuredBox.w;
  const height = isMobileViewport ? 244 : measuredBox.h;
  const marginLeft = isMobileViewport ? 8 : 20;
  const marginRight = isMobileViewport ? 68 : 148;
  const marginTop = isMobileViewport ? 14 : 26;
  const marginBottom = isMobileViewport ? 18 : 32;
  const plotW = Math.max(120, width - marginLeft - marginRight);
  const plotH = Math.max(100, height - marginTop - marginBottom);

  const toX = (t: number) =>
    marginLeft + ((t - windowStart) / windowSpan) * plotW;
  const toClampedX = (t: number) =>
    Math.max(marginLeft + 6, Math.min(width - marginRight - 6, toX(t)));
  const toY = (price: number) =>
    marginTop + ((yMax - price) / Math.max(yMax - yMin, 0.01)) * plotH;

  const activeBars = scenario.bars.slice(windowStart, renderTick + 1);
  const priceCurvePoints = activeBars.map((b) => ({
    x: toX(b.tick),
    y: toY(b.close),
  }));
  const priceCurvePath =
    priceCurvePoints.length > 1 ? buildSmoothCurvePath(priceCurvePoints) : "";
  const emaLinePoints = activeBars
    .map((b) => `${toX(b.tick).toFixed(1)},${toY(b.ema).toFixed(1)}`)
    .join(" ");

  const areaPath =
    priceCurvePoints.length > 1
      ? `${priceCurvePath} L ${priceCurvePoints[priceCurvePoints.length - 1].x.toFixed(1)},${(
          marginTop + plotH
        ).toFixed(1)} L ${priceCurvePoints[0].x.toFixed(1)},${(marginTop + plotH).toFixed(1)} Z`
      : "";

  // Independent Rival Equity Tendril Trails (follow actual simulated rival equitySeries without distorting price scale)
  const rivalTendrilSeries = characters
    .map((ch, idx) => {
      const color = resolveRivalCrystalColor(ch.id, ch.accentColor);
      const rawSeries = ch.equitySeries ?? [];
      // Distinct lane baseline offsets so all 4 trails fan cleanly across the chart even pre-mission
      const laneOffsetPx = (idx - 1.5) * (isMobileViewport ? 14 : 16);
      const endIdx = Math.min(renderTick, scenario.bars.length - 1);

      let series = rawSeries;
      if (isPreMissionPreview && rawSeries.length < 2 && endIdx >= 1) {
        // Deterministic opening preview fan anchored to scenario opening bars
        const betaByIdx = [0.65, 1.55, 0.95, -0.85];
        const driftByIdx = [0.22, -0.18, 0.1, -0.26];
        const beta = betaByIdx[idx % betaByIdx.length];
        const drift = driftByIdx[idx % driftByIdx.length];
        const preview: number[] = [];
        for (let t = 0; t <= endIdx; t++) {
          const bar = scenario.bars[t];
          const pctMove =
            scenario.basePrice > 0
              ? ((bar.close - scenario.basePrice) / scenario.basePrice) * 100
              : 0;
          preview.push(100 + pctMove * beta + t * drift);
        }
        series = preview;
      }

      if (series.length < 2) return null;

      let minEq = 100;
      let maxEq = 100;
      for (const chItem of characters) {
        const s = chItem.equitySeries ?? [];
        for (let i = windowStart; i <= Math.min(renderTick, s.length - 1); i++) {
          if (s[i] < minEq) minEq = s[i];
          if (s[i] > maxEq) maxEq = s[i];
        }
      }
      for (let i = windowStart; i <= Math.min(endIdx, series.length - 1); i++) {
        if (series[i] < minEq) minEq = series[i];
        if (series[i] > maxEq) maxEq = series[i];
      }
      const eqHalfSpan = Math.max(8, Math.max(Math.abs(maxEq - 100), Math.abs(100 - minEq)) * 1.18);
      const eqCenterY = marginTop + plotH * 0.50 + laneOffsetPx;
      const eqScaleH = plotH * 0.34;

      const pts: Array<{ x: number; y: number }> = [];
      const cappedEndIdx = Math.min(renderTick, series.length - 1);
      const step = cappedEndIdx - windowStart > 36 ? 2 : 1;
      for (let t = windowStart; t <= cappedEndIdx; t += step) {
        const eqVal = series[t] ?? 100;
        const norm = (eqVal - 100) / eqHalfSpan;
        const y = Math.max(
          marginTop + 14,
          Math.min(marginTop + plotH - 14, eqCenterY - norm * eqScaleH)
        );
        pts.push({ x: toX(t), y });
      }
      if (pts.length > 0 && (cappedEndIdx - windowStart) % step !== 0) {
        const eqVal = series[cappedEndIdx] ?? 100;
        const norm = (eqVal - 100) / eqHalfSpan;
        pts.push({
          x: toX(cappedEndIdx),
          y: Math.max(
            marginTop + 14,
            Math.min(marginTop + plotH - 14, eqCenterY - norm * eqScaleH)
          ),
        });
      }
      if (pts.length < 2) return null;
      return {
        id: ch.id,
        fullLabel: getFullRivalChartName(ch.id, ch.name),
        color,
        glyph: getRivalGlyphKind(ch.id),
        isLiquidated: ch.isLiquidated,
        path: buildSmoothCurvePath(pts),
        tip: pts[pts.length - 1],
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const candleWidth = isFollowZoom
    ? Math.max(
        isMobileViewport ? 6.2 : 11,
        Math.min(isMobileViewport ? 10.5 : 22, (plotW / windowSpan) * 0.56)
      )
    : Math.max(
        isMobileViewport ? 3.6 : 6.5,
        Math.min(isMobileViewport ? 6.4 : 11, (plotW / windowSpan) * 0.65)
      );

  const gridLevels = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const price = yMax - ratio * (yMax - yMin);
    return { y: marginTop + ratio * plotH, price };
  });

  const timeTicks = isFollowZoom
    ? [
        windowStart,
        Math.round(windowStart + windowSpan / 3),
        Math.round(windowStart + (windowSpan * 2) / 3),
        windowEnd,
      ]
    : [0, 30, 60, 90];

  const triggeredEvents = characterEvents.filter((ev) => ev.tick <= safeTick);
  const triggeredConceptEvents = conceptEvents.filter((ev) => ev.tick <= safeTick);
  const latestCharEvent =
    triggeredEvents.length > 0
      ? triggeredEvents[triggeredEvents.length - 1]
      : null;
  const latestConceptEvent =
    triggeredConceptEvents.length > 0
      ? triggeredConceptEvents[triggeredConceptEvents.length - 1]
      : null;

  // Prefer whichever lesson event happened most recently (concept tie-breaks ahead of non-liq character event)
  const showConceptCallout =
    latestConceptEvent !== null &&
    (latestCharEvent === null ||
      latestConceptEvent.tick > latestCharEvent.tick ||
      (latestConceptEvent.tick === latestCharEvent.tick &&
        latestCharEvent.type !== "LIQUIDATED"));

  const fomoLiqEvent = triggeredEvents.find((ev) => ev.type === "LIQUIDATED");
  const isFreshLiqBurst =
    Boolean(fomoLiqEvent) &&
    safeTick >= (fomoLiqEvent?.tick ?? 999) &&
    safeTick <= (fomoLiqEvent?.tick ?? -10) + 5;

  const characterById = new Map(characters.map((c) => [c.id, c]));

  const tpBandY = activeTargetPrice !== null ? toY(activeTargetPrice) : null;
  const slBandY = activeStopPrice !== null ? toY(activeStopPrice) : null;
  const entryRailY = lockedEntryPrice !== null ? toY(lockedEntryPrice) : null;
  const currentPriceY = toY(currentBar.close);

  const tpSign = isShortPosition ? "-" : "+";
  const slSign = isShortPosition ? "+" : "-";
  const tpPillLabel = isMobileViewport
    ? isEntryAnchored
      ? `TP ${tpSign}${activeTargetPctLabel ?? ""}% @ $${referenceEntryPrice.toFixed(1)}`
      : `TP +${activeTargetPctLabel ?? ""}% (ENTRY)`
    : isEntryAnchored
    ? `GOAL · TP ${tpSign}${activeTargetPctLabel ?? ""}% FROM ENTRY ($${activeTargetPrice?.toFixed(2) ?? ""})`
    : `GOAL · TP +${activeTargetPctLabel ?? ""}% FROM ENTRY (EST $${activeTargetPrice?.toFixed(2) ?? ""})`;
  const slPillLabel = isMobileViewport
    ? isEntryAnchored
      ? `SL ${slSign}${activeStopPctLabel ?? ""}% @ $${referenceEntryPrice.toFixed(1)}`
      : `SL -${activeStopPctLabel ?? ""}% (ENTRY)`
    : isEntryAnchored
    ? `SAFETY NET · SL ${slSign}${activeStopPctLabel ?? ""}% FROM ENTRY ($${activeStopPrice?.toFixed(2) ?? ""})`
    : `SAFETY NET · SL -${activeStopPctLabel ?? ""}% FROM ENTRY (EST $${activeStopPrice?.toFixed(2) ?? ""})`;
  const entryPillLabel =
    lockedEntryPrice !== null
      ? `${position ? "ENTRY" : "LAST ENTRY"} ${anchoredSide} $${lockedEntryPrice.toFixed(2)}`
      : "";

  const tpPillH = isMobileViewport ? 17 : 28;
  const tpPillW = Math.max(
    isMobileViewport ? 118 : 310,
    Math.ceil(tpPillLabel.length * (isMobileViewport ? 6.1 : 9.8) + (isMobileViewport ? 14 : 22))
  );
  const tpPillX = isMobileViewport
    ? Math.max(marginLeft + 152, width - marginRight - tpPillW - 6)
    : Math.max(marginLeft + 12, Math.min(width - marginRight - tpPillW - 12, marginLeft + plotW * 0.44));
  const tpPillY =
    tpBandY !== null
      ? Math.max(
          marginTop + 2,
          Math.min(
            marginTop + plotH - tpPillH - 2,
            isShortPosition ? tpBandY + 5 : tpBandY - tpPillH - 4
          )
        )
      : marginTop + 2;

  const slPillH = isMobileViewport ? 17 : 28;
  const slPillW = Math.max(
    isMobileViewport ? 118 : 326,
    Math.ceil(slPillLabel.length * (isMobileViewport ? 6.1 : 9.8) + (isMobileViewport ? 14 : 22))
  );
  const slPillX = Math.max(marginLeft + 8, width - marginRight - slPillW - (isMobileViewport ? 6 : 12));
  const slPillY =
    slBandY !== null
      ? Math.min(
          marginTop + plotH - slPillH - 2,
          Math.max(marginTop + 2, isShortPosition ? slBandY - slPillH - 4 : slBandY + 5)
        )
      : marginTop + plotH - slPillH - 2;

  const entryPillH = isMobileViewport ? 17 : 26;
  const entryPillW =
    lockedEntryPrice !== null
      ? Math.max(
          isMobileViewport ? 138 : 220,
          Math.ceil(entryPillLabel.length * (isMobileViewport ? 6.3 : 9.6) + 18)
        )
      : 0;
  const entryPillX = marginLeft + 8;
  const entryPillY =
    entryRailY !== null
      ? Math.max(
          marginTop + (isMobileViewport ? 22 : 34),
          Math.min(marginTop + plotH - entryPillH - 4, entryRailY - entryPillH - 2)
        )
      : 0;

  // Deterministic collision-free label placement with leader lines for BOTH event pins and racing markers (name + equity + rival icon)
  type ChartCallout = {
    id: string;
    kind: "event" | "racing";
    glyph: RivalGlyphKind;
    anchorX: number;
    anchorY: number;
    boxX: number;
    boxY: number;
    boxW: number;
    boxH: number;
    label: string;
    accentColor: string;
    bgFill: string;
    textFill: string;
    isLiq: boolean;
  };

  const charScale = isMobileViewport ? 6.2 : 10.4;
  const pillH = isMobileViewport ? 22 : 34;
  const pillFontSize = isMobileViewport ? 9.4 : 16;
  const iconPad = isMobileViewport ? 22 : 42;

  const fixedObstacles: Array<{ boxX: number; boxY: number; boxW: number; boxH: number }> = [];
  if (compactMobile && onToggleZoomMode && !mobileControlsOverlay) {
    fixedObstacles.push({ boxX: marginLeft, boxY: marginTop, boxW: 148, boxH: 34 });
  }
  if (activeTargetPrice !== null && tpBandY !== null) {
    fixedObstacles.push({ boxX: tpPillX, boxY: tpPillY, boxW: tpPillW, boxH: tpPillH + 2 });
  }
  if (activeStopPrice !== null && slBandY !== null) {
    fixedObstacles.push({ boxX: slPillX, boxY: slPillY, boxW: slPillW, boxH: slPillH + 2 });
  } else {
    const noStopW = isMobileViewport ? 186 : 330;
    fixedObstacles.push({
      boxX: Math.max(marginLeft + 8, width - marginRight - noStopW - 8),
      boxY: marginTop + plotH - (isMobileViewport ? 22 : 32),
      boxW: noStopW,
      boxH: isMobileViewport ? 19 : 30,
    });
  }
  if (lockedEntryPrice !== null && entryRailY !== null) {
    fixedObstacles.push({ boxX: entryPillX, boxY: entryPillY, boxW: entryPillW, boxH: entryPillH + 2 });
  }

  const chartCallouts: ChartCallout[] = [];
  const pinEvents = triggeredEvents.filter(
    (ev) =>
      ev.type === "LIQUIDATED" ||
      ev.type === "PANIC_SELL" ||
      ev.type === "TAKE_PROFIT" ||
      (ev.characterId === "char-aegis" && ev.type === "ENTRY")
  );

  for (const ev of pinEvents) {
    const ex = toClampedX(ev.tick);
    const ey = Math.max(marginTop + 10, Math.min(marginTop + plotH - 10, toY(ev.price)));
    const isLiq = ev.type === "LIQUIDATED";
    const station = characterById.get(ev.characterId);
    const fullName = getFullRivalChartName(ev.characterId, ev.shortLabel);
    const eqTag = !isMobileViewport && station ? ` ${formatCompactEquity(station.simulatedEquity)}` : "";
    const label = isLiq
      ? `${fullName}${eqTag} LIQ!`
      : `${fullName}${eqTag} ${ev.badge}`;
    const boxW = Math.max(
      isMobileViewport ? 86 : 118,
      Math.ceil(label.length * charScale + 14 + iconPad)
    );
    const desiredY = isLiq ? ey - 36 : ey + 14;
    const evCrystalColor = resolveRivalCrystalColor(ev.characterId, ev.accentColor);
    chartCallouts.push({
      id: ev.id,
      kind: "event",
      glyph: getRivalGlyphKind(ev.characterId),
      anchorX: ex,
      anchorY: ey,
      boxX: Math.min(Math.max(marginLeft + 4, ex - boxW / 2), width - marginRight - boxW - 4),
      boxY: Math.min(Math.max(marginTop + 4, desiredY), marginTop + plotH - pillH - 4),
      boxW,
      boxH: pillH,
      label,
      accentColor: evCrystalColor,
      bgFill: isLiq ? "rgba(68, 7, 25, 0.96)" : "rgba(4, 15, 29, 0.95)",
      textFill: isLiq ? "#ffe4e6" : evCrystalColor,
      isLiq,
    });
  }

  // Spread the 4 full-name rival labels across 4 cleanly spaced zones clear of top-right TP and bottom-right SL pills
  const tendrilTipById = new Map(rivalTendrilSeries.map((rt) => [rt.id, rt.tip]));
  const quadrantAnchors: Record<string, { xRatio: number; yRatio: number }> = isMobileViewport
    ? {
        "char-aegis": { xRatio: 0.02, yRatio: 0.09 },
        "char-fomo": { xRatio: 0.56, yRatio: 0.27 },
        "char-diamond": { xRatio: 0.02, yRatio: 0.68 },
        "char-paper": { xRatio: 0.48, yRatio: 0.72 },
      }
    : {
        "char-aegis": { xRatio: 0.03, yRatio: 0.14 },
        "char-fomo": { xRatio: 0.64, yRatio: 0.14 },
        "char-diamond": { xRatio: 0.03, yRatio: 0.74 },
        "char-paper": { xRatio: 0.58, yRatio: 0.74 },
      };

  for (const ch of characters) {
    if (
      ch.isLiquidated ||
      ch.status === "PANIC_OUT" ||
      ch.status === "PROFIT_TAKEN"
    ) {
      continue;
    }
    const tip = tendrilTipById.get(ch.id);
    const cx = tip ? tip.x : toClampedX(ch.markerTick);
    const cy = tip
      ? tip.y
      : Math.max(marginTop + 10, Math.min(marginTop + plotH - 10, toY(ch.markerPrice)));
    const fullName = getFullRivalChartName(ch.id, ch.name);
    const label = isMobileViewport
      ? fullName
      : `${fullName} ${formatCompactEquity(ch.simulatedEquity)}`;
    const boxW = Math.max(
      isMobileViewport ? 72 : 112,
      Math.ceil(label.length * charScale + 14 + iconPad)
    );
    const quad = quadrantAnchors[ch.id] ?? { xRatio: 0.2, yRatio: 0.35 };
    const preferredX = marginLeft + plotW * quad.xRatio;
    const preferredY = marginTop + plotH * quad.yRatio;
    const boxX = Math.min(
      Math.max(marginLeft + 4, preferredX),
      width - marginRight - boxW - 4
    );
    const boxY = Math.min(
      Math.max(marginTop + 4, preferredY),
      marginTop + plotH - pillH - 4
    );
    const chCrystalColor = resolveRivalCrystalColor(ch.id, ch.accentColor);
    chartCallouts.push({
      id: `race-${ch.id}`,
      kind: "racing",
      glyph: getRivalGlyphKind(ch.id),
      anchorX: cx,
      anchorY: cy,
      boxX,
      boxY,
      boxW,
      boxH: pillH,
      label,
      accentColor: chCrystalColor,
      bgFill: "rgba(3, 11, 22, 0.94)",
      textFill: chCrystalColor,
      isLiq: false,
    });
  }

  // Player racing beacon tag with live equity
  if (typeof humanEquity === "number" && safeTick > 0) {
    const ux = toClampedX(currentBar.tick);
    const uy = Math.max(marginTop + 10, Math.min(marginTop + plotH - 10, currentPriceY));
    const label = `YOU ${formatCompactEquity(humanEquity)}`;
    const boxW = Math.max(isMobileViewport ? 82 : 110, Math.ceil(label.length * charScale + 14 + iconPad));
    const boxX = Math.min(
      Math.max(marginLeft + 4, ux + 12),
      width - marginRight - boxW - 4
    );
    const boxY = Math.min(
      Math.max(marginTop + 4, uy - 12),
      marginTop + plotH - pillH - 4
    );
    chartCallouts.push({
      id: "race-human-you",
      kind: "racing",
      glyph: "you",
      anchorX: ux,
      anchorY: uy,
      boxX,
      boxY,
      boxW,
      boxH: pillH,
      label,
      accentColor: "#ffffff",
      bgFill: "rgba(4, 24, 36, 0.96)",
      textFill: "#ffffff",
      isLiq: false,
    });
  }

  // Deterministic collision resolution pass against fixed TP/SL/Entry pills AND sibling callout pills
  const minY = marginTop + 4;
  const maxY = marginTop + plotH - pillH - 2;
  const minX = marginLeft + 4;
  const maxRightX = width - marginRight - 4;
  const resolveBoxOverlap = (
    fixed: { boxX: number; boxY: number; boxW: number; boxH: number },
    movable: ChartCallout
  ) => {
    const overlapX =
      fixed.boxX < movable.boxX + movable.boxW + 5 &&
      fixed.boxX + fixed.boxW + 5 > movable.boxX;
    const overlapY =
      fixed.boxY < movable.boxY + movable.boxH + 4 &&
      fixed.boxY + fixed.boxH + 4 > movable.boxY;
    if (!overlapX || !overlapY) return;

    const pushDownY = fixed.boxY + fixed.boxH + 5;
    const pushUpY = fixed.boxY - movable.boxH - 5;
    if (pushDownY <= maxY) {
      movable.boxY = pushDownY;
    } else if (pushUpY >= minY) {
      movable.boxY = pushUpY;
    } else {
      const shiftLeft = fixed.boxX - movable.boxW - 6;
      const shiftRight = fixed.boxX + fixed.boxW + 6;
      if (shiftLeft >= minX) {
        movable.boxX = shiftLeft;
      } else if (shiftRight + movable.boxW <= maxRightX) {
        movable.boxX = shiftRight;
      }
    }
  };

  for (let pass = 0; pass < 7; pass++) {
    for (let i = 0; i < chartCallouts.length; i++) {
      for (const obs of fixedObstacles) {
        resolveBoxOverlap(obs, chartCallouts[i]);
      }
      for (let j = i + 1; j < chartCallouts.length; j++) {
        resolveBoxOverlap(chartCallouts[i], chartCallouts[j]);
      }
    }
  }

  // Right-axis TP, SL, and Current Price cyan tag Y positions de-conflicted cleanly
  const axisTagHalfH = isMobileViewport ? 13 : 21;
  const axisTagSep = isMobileViewport ? 28 : 44;
  const axisCurSep = isMobileViewport ? 24 : 38;
  const tpAxisTagY =
    tpBandY !== null
      ? Math.max(marginTop + axisTagHalfH, Math.min(marginTop + plotH - axisTagHalfH, tpBandY))
      : null;
  let slAxisTagY =
    slBandY !== null
      ? Math.max(marginTop + axisTagHalfH, Math.min(marginTop + plotH - axisTagHalfH, slBandY))
      : null;
  if (tpAxisTagY !== null && slAxisTagY !== null && Math.abs(tpAxisTagY - slAxisTagY) < axisTagSep) {
    slAxisTagY =
      slAxisTagY >= tpAxisTagY
        ? Math.min(marginTop + plotH - axisTagHalfH, tpAxisTagY + axisTagSep)
        : Math.max(marginTop + axisTagHalfH, tpAxisTagY - axisTagSep);
  }
  let currentAxisTagY = Math.max(
    marginTop + (isMobileViewport ? 11 : 17),
    Math.min(marginTop + plotH - (isMobileViewport ? 11 : 17), currentPriceY)
  );
  if (tpAxisTagY !== null && Math.abs(currentAxisTagY - tpAxisTagY) < axisCurSep) {
    currentAxisTagY =
      currentAxisTagY >= tpAxisTagY
        ? Math.min(marginTop + plotH - (isMobileViewport ? 11 : 17), tpAxisTagY + axisCurSep)
        : Math.max(marginTop + (isMobileViewport ? 11 : 17), tpAxisTagY - axisCurSep);
  }
  if (slAxisTagY !== null && Math.abs(currentAxisTagY - slAxisTagY) < axisCurSep) {
    currentAxisTagY =
      currentAxisTagY <= slAxisTagY
        ? Math.max(marginTop + (isMobileViewport ? 11 : 17), slAxisTagY - axisCurSep)
        : Math.min(marginTop + plotH - (isMobileViewport ? 11 : 17), slAxisTagY + axisCurSep);
  }

  const flashClass =
    flashEvent === "STOP_LOSS"
      ? "arena-flash-sl"
      : flashEvent === "TAKE_PROFIT"
      ? "arena-flash-tp"
      : flashEvent === "TAKE_PROFIT_RECKLESS"
      ? "border-rose-400/90 shadow-[0_0_24px_-6px_rgba(244,63,94,0.65)]"
      : isFinalTenSeconds
      ? "arena-heartbeat-frame"
      : "";

  const calloutKey =
    flashEvent ??
    (showConceptCallout
      ? latestConceptEvent?.id
      : latestCharEvent?.id) ??
    "intro";

  const latestCharCrystalColor = latestCharEvent
    ? resolveRivalCrystalColor(latestCharEvent.characterId, latestCharEvent.accentColor)
    : "#00f5d4";

  const currentX = toX(currentBar.tick);

  return (
    <div className={isMobileViewport ? "space-y-1.5" : "w-full"}>
      {/* Header Row: Only shown when no unified chart controls overlay owns the top bar */}
      {!mobileControlsOverlay && (
        <div
          className={`relative z-[4] ${
            compactMobile ? "hidden min-[900px]:flex min-[900px]:pb-1" : "flex pb-1.5"
          } flex-wrap lg:flex-nowrap items-center justify-between gap-x-2 gap-y-1 border-b border-cyan-400/15`}
        >
          <div className="flex items-baseline gap-x-2 min-w-0">
            <span className="text-[10.5px] font-mono font-bold uppercase tracking-[0.12em] text-[#00f5d4] shrink-0">
              SIM · {scenario.symbol}
            </span>
            <span
              key={`price-${safeTick}`}
              className="text-lg xl:text-xl font-mono font-extrabold tabular-nums text-white tracking-tight inline-block shrink-0"
            >
              ${currentBar.close.toFixed(2)}
            </span>
            <span
              className={`text-xs sm:text-sm font-mono font-bold tabular-nums shrink-0 ${
                sessionDeltaPct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
              }`}
            >
              {sessionDeltaPct >= 0 ? "+" : ""}
              {sessionDeltaPct.toFixed(2)}%
            </span>
            {!simpleMode && (
              <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0 hidden xl:inline">
                Tick {barDeltaPct >= 0 ? "+" : ""}
                {barDeltaPct.toFixed(2)}%
              </span>
            )}
          </div>

          <div className="flex items-center gap-x-1.5 text-[11px] font-mono text-slate-300 shrink-0">
            <span className="sb-crystal-gem-pill px-2 py-0.5 border border-cyan-400/35 bg-[#061826] text-[10px] font-bold uppercase tracking-wider text-[#00f5d4] whitespace-nowrap">
              {scenario.conceptName}
            </span>
            {!simpleMode && (
              <>
                <span className={`font-bold whitespace-nowrap ${regimeVis.labelClass}`}>
                  {regimeVis.tag}
                </span>
                <span className="text-slate-600">·</span>
              </>
            )}
            <span className="tabular-nums text-slate-300 whitespace-nowrap">
              {currentBar.timeLabel} / 01:30
            </span>
            {onToggleZoomMode && (
              <button
                type="button"
                onClick={onToggleZoomMode}
                data-testid="chart-zoom-toggle"
                aria-pressed={!isFollowZoom}
                className={`sb-hologlass-btn ${
                  isFollowZoom
                    ? "sb-hologlass-btn--teal sb-hologlass-btn--selected"
                    : "sb-hologlass-btn--blue"
                } min-h-[28px] px-2 py-0.5 text-[10px] font-mono font-extrabold uppercase tracking-wider text-white inline-flex items-center justify-center whitespace-nowrap cursor-pointer`}
              >
                <span className="relative z-[2] text-white">
                  {isFollowZoom ? "28s Zoom" : "Full 90s"}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* HERO Dark Command-Space Crystal SVG Chart Surface:
          Mobile (<900px): exact 36dvh stage preserved.
          Big Screen (>=900px — Tesla, tablet landscape, desktop): full-width 42dvh with ResizeObserver 1:1 viewBox and 16px+ SVG typography. */}
      <div
        className={`sb-crystal-cut sb-crystal-cut--diamond sb-arena-chart-command relative w-full overflow-hidden transition-colors duration-300 flex flex-col ${
          isMobileViewport
            ? compactTuneOpen
              ? "h-[24dvh] min-h-[168px] max-h-[214px]"
              : "h-[36dvh] min-h-[218px] max-h-[346px]"
            : bigScreenCompactHeight
            ? "sb-arena-chart-bigscreen sb-arena-chart-bigscreen--compact h-[36dvh] min-h-[240px] max-h-[390px]"
            : "sb-arena-chart-bigscreen h-[42dvh] min-h-[286px] max-h-[464px]"
        } ${regimeVis.frameClass} ${flashClass}`}
        data-testid="arena-chart-surface"
        data-zoom-mode={zoomMode}
      >
        {/* Dedicated Top Controls Flex Slot (mobile + 900px+ landscape — NEVER overlaps TP band or rival labels) */}
        {mobileControlsOverlay && (
          <div
            data-testid="arena-chart-controls-slot"
            className={`shrink-0 border-b border-cyan-400/20 bg-[#030d1a]/92 z-[8] ${
              isMobileViewport ? "px-1.5 pt-1 pb-1" : "px-3.5 py-2"
            }`}
          >
            {mobileControlsOverlay}
          </div>
        )}

        {/* Compact Zoom Toggle Overlay (only when no mission controls overlay owns top bar) */}
        {compactMobile && onToggleZoomMode && !mobileControlsOverlay && (
          <button
            type="button"
            onClick={onToggleZoomMode}
            data-testid="mobile-chart-zoom-toggle"
            aria-pressed={!isFollowZoom}
            className={`min-[900px]:hidden absolute top-1.5 left-1.5 z-[4] sb-hologlass-btn ${
              isFollowZoom
                ? "sb-hologlass-btn--teal sb-hologlass-btn--selected"
                : "sb-hologlass-btn--blue"
            } min-h-[30px] px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold uppercase tracking-wider text-white inline-flex items-center justify-center cursor-pointer`}
          >
            <span className="relative z-[2] text-white">
              {isFollowZoom ? "28s Zoom · Full 90s" : "Full 90s · 28s Zoom"}
            </span>
          </button>
        )}

        <div ref={svgContainerRef} className="relative flex-1 min-h-0 w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio={isMobileViewport ? "xMidYMid meet" : "none"}
          className="block w-full h-full"
          role="img"
          aria-label={`Simulated Solo Ops price chart for ${scenario.symbol} with live rival tendrils and character markers`}
        >
          <defs>
            <radialGradient id="sbArenaChartSpaceBg" cx="48%" cy="42%" r="76%">
              <stop offset="0%" stopColor="#07182c" stopOpacity="1" />
              <stop offset="56%" stopColor="#040e1d" stopOpacity="1" />
              <stop offset="100%" stopColor="#020812" stopOpacity="1" />
            </radialGradient>
            <linearGradient id="sbArenaPriceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00f5d4" stopOpacity="0.22" />
              <stop offset="58%" stopColor="#0ea5e9" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#020812" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="sbArenaEndOrbGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
              <stop offset="28%" stopColor="#67e8f9" stopOpacity="0.92" />
              <stop offset="62%" stopColor="#00f5d4" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#00f5d4" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="sbArenaTpBandGrad" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="#10b981"
                stopOpacity={isShortPosition ? (position ? "0.30" : "0.16") : position ? "0.12" : "0.07"}
              />
              <stop
                offset="100%"
                stopColor="#10b981"
                stopOpacity={isShortPosition ? (position ? "0.10" : "0.05") : position ? "0.30" : "0.16"}
              />
            </linearGradient>
            <linearGradient id="sbArenaSlBandGrad" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="#f43f5e"
                stopOpacity={isShortPosition ? (position ? "0.12" : "0.07") : position ? "0.30" : "0.17"}
              />
              <stop
                offset="100%"
                stopColor="#f43f5e"
                stopOpacity={isShortPosition ? (position ? "0.30" : "0.17") : position ? "0.10" : "0.06"}
              />
            </linearGradient>
          </defs>

          {/* Clean Dark Command-Space Backdrop */}
          <rect x="0" y="0" width={width} height={height} fill="url(#sbArenaChartSpaceBg)" />

          {/* Subtle Right Axis Rail Divider */}
          <line
            x1={width - marginRight}
            x2={width - marginRight}
            y1={marginTop}
            y2={marginTop + plotH}
            stroke="rgba(103, 232, 249, 0.16)"
            strokeWidth="1"
          />

          {/* Horizontal Price Grid (right-axis numbers suppressed when covered by TP/SL/Current Price axis tags) */}
          {gridLevels.map((lvl, idx) => {
            const overlapsAxisTag =
              (tpAxisTagY !== null && Math.abs(lvl.y - tpAxisTagY) < (isMobileViewport ? 16 : 26)) ||
              (slAxisTagY !== null && Math.abs(lvl.y - slAxisTagY) < (isMobileViewport ? 16 : 26)) ||
              Math.abs(lvl.y - currentAxisTagY) < (isMobileViewport ? 15 : 24);
            return (
              <g key={idx}>
                <line
                  x1={marginLeft}
                  x2={width - marginRight}
                  y1={lvl.y}
                  y2={lvl.y}
                  stroke="rgba(148, 197, 232, 0.11)"
                  strokeWidth="1"
                />
                {!overlapsAxisTag && (
                  <text
                    x={width - marginRight + (isMobileViewport ? 6 : 10)}
                    y={lvl.y + (isMobileViewport ? 4 : 5.5)}
                    fill="#b8dcf2"
                    fontSize={isMobileViewport ? "10.5" : "16"}
                    fontWeight={isMobileViewport ? "500" : "600"}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {lvl.price.toFixed(2)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Time axis markers */}
          {timeTicks.map((t, idx) => (
            <g key={`${t}-${idx}`}>
              <line
                x1={toX(t)}
                x2={toX(t)}
                y1={marginTop}
                y2={marginTop + plotH}
                stroke="rgba(148, 197, 232, 0.08)"
                strokeDasharray="2 5"
              />
              <text
                x={toX(t)}
                y={height - (isMobileViewport ? 6 : 9)}
                textAnchor={idx === 0 ? "start" : idx === timeTicks.length - 1 ? "end" : "middle"}
                fill="#9ec6e0"
                fontSize={isMobileViewport ? "10.2" : "16"}
                fontWeight={isMobileViewport ? "500" : "600"}
                fontFamily="JetBrains Mono, monospace"
              >
                {t === 0 ? "00s" : `${t}s`}
              </text>
            </g>
          ))}

          {/* Bold Green Entry-Anchored Take Profit Goal Band */}
          {activeTargetPrice !== null && tpBandY !== null && tpAxisTagY !== null && (
            <g data-testid="chart-tp-band" data-entry-anchored={isEntryAnchored ? "true" : "preview"}>
              <rect
                x={marginLeft}
                y={isShortPosition ? tpBandY : marginTop}
                width={plotW}
                height={Math.max(
                  6,
                  isShortPosition ? marginTop + plotH - tpBandY : tpBandY - marginTop
                )}
                fill="url(#sbArenaTpBandGrad)"
              />
              <line
                x1={marginLeft}
                x2={width - marginRight}
                y1={tpBandY}
                y2={tpBandY}
                stroke="#10b981"
                strokeWidth={isEntryAnchored ? "2.6" : "2.1"}
                strokeDasharray="8 4"
                strokeOpacity={isEntryAnchored ? "1" : "0.9"}
              />
              <rect
                x={tpPillX}
                y={tpPillY}
                width={tpPillW}
                height={tpPillH}
                rx={isMobileViewport ? 4 : 6}
                fill="rgba(4, 38, 30, 0.96)"
                stroke="#10b981"
                strokeWidth={isMobileViewport ? "1.15" : "1.5"}
              />
              <text
                x={tpPillX + (isMobileViewport ? 6 : 10)}
                y={tpPillY + (isMobileViewport ? 12 : 19.5)}
                fill="#d1fae5"
                fontSize={isMobileViewport ? "9.2" : "16"}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="800"
              >
                {tpPillLabel}
              </text>
              <rect
                x={width - marginRight + 2}
                y={tpAxisTagY - (isMobileViewport ? 12 : 21)}
                width={marginRight - 4}
                height={isMobileViewport ? 24 : 42}
                rx={isMobileViewport ? 3.5 : 6}
                fill="#042c24"
                stroke="#10b981"
                strokeWidth={isMobileViewport ? "1.15" : "1.5"}
              />
              <text
                x={width - marginRight + (isMobileViewport ? 6 : 10)}
                y={tpAxisTagY - (isMobileViewport ? 2 : 4)}
                fill="#6ee7b7"
                fontSize={isMobileViewport ? "8.2" : "16"}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="800"
              >
                TP {tpSign}{activeTargetPctLabel ?? ""}%
              </text>
              <text
                x={width - marginRight + (isMobileViewport ? 6 : 10)}
                y={tpAxisTagY + (isMobileViewport ? 8.5 : 15)}
                fill="#ecfdf5"
                fontSize={isMobileViewport ? "8.5" : "16"}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                ${activeTargetPrice.toFixed(1)}
              </text>
            </g>
          )}

          {/* Bold Red Entry-Anchored Stop Loss Safety Net Band */}
          {activeStopPrice !== null && slBandY !== null && slAxisTagY !== null ? (
            <g data-testid="chart-sl-band" data-entry-anchored={isEntryAnchored ? "true" : "preview"}>
              <rect
                x={marginLeft}
                y={isShortPosition ? marginTop : slBandY}
                width={plotW}
                height={Math.max(
                  6,
                  isShortPosition ? slBandY - marginTop : marginTop + plotH - slBandY
                )}
                fill="url(#sbArenaSlBandGrad)"
              />
              <line
                x1={marginLeft}
                x2={width - marginRight}
                y1={slBandY}
                y2={slBandY}
                stroke="#f43f5e"
                strokeWidth={isEntryAnchored ? "2.6" : "2.1"}
                strokeDasharray="8 4"
                strokeOpacity={isEntryAnchored ? "1" : "0.9"}
              />
              <rect
                x={slPillX}
                y={slPillY}
                width={slPillW}
                height={slPillH}
                rx={isMobileViewport ? 4 : 6}
                fill="rgba(45, 7, 18, 0.96)"
                stroke="#f43f5e"
                strokeWidth={isMobileViewport ? "1.15" : "1.5"}
              />
              <text
                x={slPillX + (isMobileViewport ? 6 : 10)}
                y={slPillY + (isMobileViewport ? 12 : 19.5)}
                fill="#ffe4e6"
                fontSize={isMobileViewport ? "9.2" : "16"}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="800"
              >
                {slPillLabel}
              </text>
              <rect
                x={width - marginRight + 2}
                y={slAxisTagY - (isMobileViewport ? 12 : 21)}
                width={marginRight - 4}
                height={isMobileViewport ? 24 : 42}
                rx={isMobileViewport ? 3.5 : 6}
                fill="#2b0a14"
                stroke="#f43f5e"
                strokeWidth={isMobileViewport ? "1.15" : "1.5"}
              />
              <text
                x={width - marginRight + (isMobileViewport ? 6 : 10)}
                y={slAxisTagY - (isMobileViewport ? 2 : 4)}
                fill="#fda4af"
                fontSize={isMobileViewport ? "8.2" : "16"}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="800"
              >
                SL {slSign}{activeStopPctLabel ?? ""}%
              </text>
              <text
                x={width - marginRight + (isMobileViewport ? 6 : 10)}
                y={slAxisTagY + (isMobileViewport ? 8.5 : 15)}
                fill="#fff1f2"
                fontSize={isMobileViewport ? "8.5" : "16"}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                ${activeStopPrice.toFixed(1)}
              </text>
            </g>
          ) : (
            <g data-testid="chart-no-safety-net">
              <rect
                x={Math.max(marginLeft + 8, width - marginRight - (isMobileViewport ? 194 : 338))}
                y={marginTop + plotH - (isMobileViewport ? 22 : 32)}
                width={isMobileViewport ? 186 : 330}
                height={isMobileViewport ? 18 : 28}
                rx={isMobileViewport ? 4 : 6}
                fill="rgba(45, 7, 18, 0.94)"
                stroke="#f43f5e"
                strokeWidth="1.4"
              />
              <text
                x={Math.max(marginLeft + 15, width - marginRight - (isMobileViewport ? 187 : 326))}
                y={marginTop + plotH - (isMobileViewport ? 10 : 12.5)}
                fill="#ffe4e6"
                fontSize={isMobileViewport ? "9" : "16"}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="bold"
              >
                ⚠ NO SAFETY NET · STOP LOSS OFF
              </text>
            </g>
          )}

          {/* Shaded crystal area under elapsed price */}
          {areaPath && <path d={areaPath} fill="url(#sbArenaPriceFill)" />}

          {/* Bright Transparent Thick AI Rival Equity Tendrils crossing the command chart (independent of price scale) */}
          {rivalTendrilSeries.length > 0 && (
            <g data-testid="chart-rival-tendrils" aria-hidden="true">
              {rivalTendrilSeries.map((rt) => (
                <g key={`tendril-${rt.id}`} opacity={rt.isLiquidated ? 0.62 : 0.96}>
                  {/* Outer wide luminous plasma veil */}
                  <path
                    d={rt.path}
                    fill="none"
                    stroke={rt.color}
                    strokeWidth={isMobileViewport ? 15 : 23}
                    strokeOpacity="0.18"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Thick transparent crystal glass comet ribbon */}
                  <path
                    d={rt.path}
                    fill="none"
                    stroke={rt.color}
                    strokeWidth={isMobileViewport ? 7.4 : 11}
                    strokeOpacity="0.40"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Luminous specular crystal filament core */}
                  <path
                    d={rt.path}
                    fill="none"
                    stroke={rt.color}
                    strokeWidth={isMobileViewport ? 2.5 : 3.6}
                    strokeOpacity="0.92"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={rt.isLiquidated ? "6 4" : undefined}
                  />
                  {/* White-hot specular glint centerline */}
                  <path
                    d={rt.path}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={isMobileViewport ? 0.95 : 1.35}
                    strokeOpacity={rt.isLiquidated ? "0.35" : "0.72"}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={rt.isLiquidated ? "6 4" : undefined}
                  />
                  {/* Glowing node at live tendril head */}
                  <circle
                    cx={rt.tip.x}
                    cy={rt.tip.y}
                    r={isMobileViewport ? 6.5 : 9}
                    fill={rt.color}
                    fillOpacity="0.32"
                  />
                  <circle
                    cx={rt.tip.x}
                    cy={rt.tip.y}
                    r={isMobileViewport ? "2.6" : "3.6"}
                    fill="#ffffff"
                    stroke={rt.color}
                    strokeWidth={isMobileViewport ? "1.4" : "1.8"}
                  />
                </g>
              ))}
            </g>
          )}

          {/* Crisp Green / Red Candlesticks for active window */}
          {activeBars.map((b) => {
            const cx = toX(b.tick);
            const isUp = b.close >= b.open;
            const yHigh = toY(b.high);
            const yLow = toY(b.low);
            const yOpen = toY(b.open);
            const yClose = toY(b.close);
            const bodyTop = Math.min(yOpen, yClose);
            const bodyH = Math.max(2.8, Math.abs(yClose - yOpen));
            const bodyFill = isUp ? "#10b981" : "#f43f5e";
            const rimStroke = isUp ? "#5efce8" : "#fb7185";
            return (
              <g key={b.tick} opacity={b.tick === safeTick ? 1 : 0.9}>
                <line
                  x1={cx}
                  x2={cx}
                  y1={yHigh}
                  y2={yLow}
                  stroke={rimStroke}
                  strokeWidth={isFollowZoom ? (isMobileViewport ? "1.8" : "2.4") : "1.5"}
                />
                <rect
                  x={cx - candleWidth / 2}
                  y={bodyTop}
                  width={candleWidth}
                  height={bodyH}
                  fill={bodyFill}
                  stroke={rimStroke}
                  strokeWidth={isMobileViewport ? "0.65" : "1"}
                  rx={isMobileViewport ? "1.2" : "1.8"}
                />
              </g>
            );
          })}

          {/* EMA Sapphire Guide Line */}
          {activeBars.length > 1 && (
            <polyline
              fill="none"
              stroke="#38bdf8"
              strokeWidth={isMobileViewport ? "1.35" : "1.8"}
              strokeOpacity="0.56"
              strokeDasharray="3 3"
              points={emaLinePoints}
            />
          )}

          {/* Smooth White-Hot Price Core + Cyan Photonic Glow Beam */}
          {priceCurvePath && (
            <g data-testid="chart-photonic-price-core">
              {/* Wide cyan-teal photonic aura */}
              <path
                d={priceCurvePath}
                fill="none"
                stroke="#00f5d4"
                strokeWidth={isFollowZoom ? (isMobileViewport ? "12.5" : "16") : "10"}
                strokeOpacity="0.16"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Mid cyan-sapphire plasma beam */}
              <path
                d={priceCurvePath}
                fill="none"
                stroke="#22d3ee"
                strokeWidth={isFollowZoom ? (isMobileViewport ? "5.4" : "7") : "4.4"}
                strokeOpacity="0.58"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Luminous ice-cyan core */}
              <path
                d={priceCurvePath}
                fill="none"
                stroke="#67e8f9"
                strokeWidth={isFollowZoom ? (isMobileViewport ? "2.6" : "3.5") : "2.4"}
                strokeOpacity="0.92"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* White-hot photonic filament */}
              <path
                d={priceCurvePath}
                fill="none"
                stroke="#ffffff"
                strokeWidth={isFollowZoom ? (isMobileViewport ? "1.45" : "2.0") : "1.35"}
                strokeOpacity="1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* Locked Entry Reference Rail (persists during open trade AND post-exit / debrief) */}
          {lockedEntryPrice !== null && entryRailY !== null && (
            <g data-testid="chart-entry-rail">
              <line
                x1={marginLeft}
                x2={width - marginRight}
                y1={entryRailY}
                y2={entryRailY}
                stroke="#e0f2fe"
                strokeWidth="1.4"
                strokeDasharray="4 3"
                strokeOpacity={position ? "0.95" : "0.75"}
              />
              <rect
                x={entryPillX}
                y={entryPillY}
                width={entryPillW}
                height={entryPillH}
                rx={isMobileViewport ? 3.5 : 5.5}
                fill="rgba(5, 16, 30, 0.96)"
                stroke="rgba(186, 230, 253, 0.72)"
                strokeWidth="1.2"
              />
              <text
                x={entryPillX + (isMobileViewport ? 6 : 10)}
                y={entryPillY + (isMobileViewport ? 11.5 : 18)}
                fill="#f0f9ff"
                fontSize={isMobileViewport ? "9.5" : "16"}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="bold"
              >
                {entryPillLabel}
              </text>
            </g>
          )}

          {/* Live Current Price Horizontal Trace + Vertical Crosshair + Glowing Right-Axis Cyan Price Capsule */}
          <g data-testid="chart-current-price-tag">
            <line
              x1={currentX}
              x2={currentX}
              y1={marginTop}
              y2={marginTop + plotH}
              stroke="#67e8f9"
              strokeWidth="1"
              strokeDasharray="3 4"
              strokeOpacity="0.34"
            />
            <line
              x1={currentX}
              x2={width - marginRight}
              y1={currentPriceY}
              y2={currentPriceY}
              stroke="#00f5d4"
              strokeWidth="1.25"
              strokeDasharray="3 3"
              strokeOpacity="0.72"
            />
            {/* Soft cyan glow halo behind price capsule */}
            <rect
              x={width - marginRight + 1}
              y={currentAxisTagY - (isMobileViewport ? 12.5 : 18.5)}
              width={marginRight - 2}
              height={isMobileViewport ? 25 : 37}
              rx={isMobileViewport ? 6 : 8}
              fill="#00f5d4"
              fillOpacity="0.22"
            />
            <rect
              x={width - marginRight + 2}
              y={currentAxisTagY - (isMobileViewport ? 11 : 17)}
              width={marginRight - 4}
              height={isMobileViewport ? 22 : 34}
              rx={isMobileViewport ? 5.5 : 7}
              fill="#052b3d"
              stroke="#5efce8"
              strokeWidth={isMobileViewport ? "1.6" : "2"}
            />
            <text
              x={width - marginRight + (isMobileViewport ? 6 : 10)}
              y={currentAxisTagY + (isMobileViewport ? 3.8 : 6)}
              fill="#ffffff"
              fontSize={isMobileViewport ? "9.8" : "17"}
              fontFamily="JetBrains Mono, monospace"
              fontWeight="800"
            >
              ${currentBar.close.toFixed(2)}
            </text>
          </g>

          {/* Collision-Resolved Rival Labels & Event Pins ON TOP (with Shield / Flame / Diamond / Paper Plane icons) */}
          {chartCallouts.map((c) => {
            const boxCenterX = c.boxX + c.boxW / 2;
            const boxEdgeY = c.boxY > c.anchorY ? c.boxY : c.boxY + c.boxH;
            return (
              <g key={c.id}>
                <line
                  x1={c.anchorX}
                  y1={c.anchorY}
                  x2={boxCenterX}
                  y2={boxEdgeY}
                  stroke={c.accentColor}
                  strokeWidth="1.35"
                  strokeOpacity="0.82"
                  strokeDasharray={c.kind === "racing" ? "3 2" : undefined}
                />

                {c.isLiq ? (
                  <>
                    {isFreshLiqBurst && (
                      <g key={`burst-${safeTick}`} data-testid="chart-liquidation-explosion">
                        <circle
                          cx={c.anchorX}
                          cy={c.anchorY}
                          r="13"
                          fill="none"
                          stroke="#f43f5e"
                          strokeWidth="2.8"
                          className="arena-explosion-ring"
                        />
                        <circle
                          cx={c.anchorX}
                          cy={c.anchorY}
                          r="13"
                          fill="none"
                          stroke="#fb7185"
                          strokeWidth="1.8"
                          className="arena-explosion-ring-outer"
                        />
                        {EXPLOSION_SHARDS.map((sh, sIdx) => (
                          <circle
                            key={sIdx}
                            cx={c.anchorX}
                            cy={c.anchorY}
                            r="2.6"
                            fill={sh.color}
                            className="arena-explosion-shard"
                            style={
                              {
                                "--arena-sx": sh.sx,
                                "--arena-sy": sh.sy,
                              } as React.CSSProperties
                            }
                          />
                        ))}
                      </g>
                    )}
                    <circle
                      cx={c.anchorX}
                      cy={c.anchorY}
                      r="10"
                      fill="rgba(244, 63, 94, 0.36)"
                    />
                    <line
                      x1={c.anchorX - 6.5}
                      y1={c.anchorY - 6.5}
                      x2={c.anchorX + 6.5}
                      y2={c.anchorY + 6.5}
                      stroke="#fda4af"
                      strokeWidth="2.4"
                    />
                    <line
                      x1={c.anchorX + 6.5}
                      y1={c.anchorY - 6.5}
                      x2={c.anchorX - 6.5}
                      y2={c.anchorY + 6.5}
                      stroke="#fda4af"
                      strokeWidth="2.4"
                    />
                  </>
                ) : (
                  <circle
                    cx={c.anchorX}
                    cy={c.anchorY}
                    r="4.8"
                    fill={c.accentColor}
                    stroke="#030711"
                    strokeWidth="1.5"
                    className="arena-racer-node"
                  />
                )}

                {/* Sleek tinted label plate + Glowing Circular Crystal Medallion ON TOP */}
                <rect
                  x={c.boxX + (isMobileViewport ? 9 : 14)}
                  y={c.boxY + 1}
                  width={Math.max(54, c.boxW - (isMobileViewport ? 9 : 14))}
                  height={c.boxH - 2}
                  rx={isMobileViewport ? 5.5 : 8}
                  fill={c.bgFill}
                  stroke={c.accentColor}
                  strokeWidth={isMobileViewport ? "1.45" : "1.8"}
                />
                {/* Glowing Circular Crystal Medallion */}
                <circle
                  cx={c.boxX + (isMobileViewport ? 10 : 16)}
                  cy={c.boxY + c.boxH / 2}
                  r={isMobileViewport ? 14.5 : 20}
                  fill={c.accentColor}
                  fillOpacity="0.24"
                />
                <circle
                  cx={c.boxX + (isMobileViewport ? 10 : 16)}
                  cy={c.boxY + c.boxH / 2}
                  r={isMobileViewport ? 11.2 : 16}
                  fill="#041526"
                  stroke={c.accentColor}
                  strokeWidth={isMobileViewport ? "1.8" : "2.1"}
                />
                <circle
                  cx={c.boxX + (isMobileViewport ? 10 : 16)}
                  cy={c.boxY + c.boxH / 2}
                  r={isMobileViewport ? 8.8 : 13}
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.34"
                  strokeWidth="0.9"
                />
                {renderSvgRivalGlyph(
                  c.glyph,
                  c.boxX + (isMobileViewport ? 10 : 16),
                  c.boxY + c.boxH / 2,
                  c.accentColor,
                  isMobileViewport ? 1.18 : 1.55
                )}
                <text
                  x={c.boxX + (isMobileViewport ? 25 : 38)}
                  y={c.boxY + (isMobileViewport ? 15.8 : 22.8)}
                  textAnchor="start"
                  fill={c.textFill}
                  fontSize={pillFontSize}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="800"
                >
                  {c.label}
                </text>
              </g>
            );
          })}

          {/* Closed Human Trade Markers + Event-Driven SL / TP Chart Shock Rings */}
          {trades
            .filter((tr) => tr.exitTick >= windowStart)
            .map((tr) => {
              const isLatest = latestTrade?.id === tr.id;
              const exitX = toClampedX(tr.exitTick);
              const exitY = toY(tr.exitPrice);
              return (
                <g key={tr.id}>
                  {tr.entryTick >= windowStart && (
                    <circle
                      cx={toX(tr.entryTick)}
                      cy={toY(tr.entryPrice)}
                      r="4.2"
                      fill={tr.side === "LONG" ? "#00f5d4" : "#f43f5e"}
                      stroke="#030711"
                      strokeWidth="1.2"
                    />
                  )}
                  {isLatest && flashEvent === "TAKE_PROFIT" && tr.exitReason === "TAKE_PROFIT" && (
                    <circle
                      cx={exitX}
                      cy={exitY}
                      r="13"
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2.8"
                      className="arena-tp-ring"
                    />
                  )}
                  {isLatest &&
                    flashEvent === "TAKE_PROFIT_RECKLESS" &&
                    tr.exitReason === "TAKE_PROFIT" && (
                      <circle
                        cx={exitX}
                        cy={exitY}
                        r="13"
                        fill="none"
                        stroke="#f43f5e"
                        strokeWidth="2.8"
                        className="arena-tp-ring"
                      />
                    )}
                  {isLatest && flashEvent === "STOP_LOSS" && tr.exitReason === "STOP_LOSS" && (
                    <circle
                      cx={exitX}
                      cy={exitY}
                      r="13"
                      fill="none"
                      stroke="#f43f5e"
                      strokeWidth="2.6"
                      className="arena-explosion-ring"
                    />
                  )}
                  <circle
                    cx={exitX}
                    cy={exitY}
                    r="4.5"
                    fill="#ffffff"
                    stroke={tr.pnlDollar >= 0 ? "#00f5d4" : "#f43f5e"}
                    strokeWidth="1.8"
                  />
                </g>
              );
            })}

          {/* Photonic White-Hot Starburst End Orb Spark at Live Current Tick */}
          <g data-testid="chart-end-orb-spark">
            <circle
              key={`beacon-${safeTick}`}
              cx={currentX}
              cy={currentPriceY}
              r="21"
              fill="url(#sbArenaEndOrbGlow)"
              className={isRunning ? "arena-tick-pulse" : ""}
            />
            {/* Radiant diagonal + cardinal photonic spark rays */}
            <g stroke="#a5f3fc" strokeLinecap="round" strokeOpacity="0.82">
              <line x1={currentX - 15} y1={currentPriceY - 12} x2={currentX - 6} y2={currentPriceY - 5} strokeWidth="1.2" />
              <line x1={currentX + 6} y1={currentPriceY - 5} x2={currentX + 16} y2={currentPriceY - 14} strokeWidth="1.3" />
              <line x1={currentX - 14} y1={currentPriceY + 12} x2={currentX - 6} y2={currentPriceY + 5} strokeWidth="1.1" />
              <line x1={currentX + 6} y1={currentPriceY + 5} x2={currentX + 15} y2={currentPriceY + 14} strokeWidth="1.25" />
              <line x1={currentX} y1={currentPriceY - 17} x2={currentX} y2={currentPriceY - 7} strokeWidth="1.2" />
              <line x1={currentX} y1={currentPriceY + 7} x2={currentX} y2={currentPriceY + 17} strokeWidth="1.2" />
            </g>
            {/* 4-Point Photonic Star Core */}
            <path
              d={`M ${currentX - 12} ${currentPriceY} L ${currentX - 2.6} ${currentPriceY - 1.5} L ${currentX} ${currentPriceY - 12} L ${currentX + 2.6} ${currentPriceY - 1.5} L ${currentX + 12} ${currentPriceY} L ${currentX + 2.6} ${currentPriceY + 1.5} L ${currentX} ${currentPriceY + 12} L ${currentX - 2.6} ${currentPriceY + 1.5} Z`}
              fill="#ecfeff"
              fillOpacity="0.95"
            />
            <circle
              cx={currentX}
              cy={currentPriceY}
              r="5.2"
              fill="#ffffff"
              stroke="#5efce8"
              strokeWidth="2.2"
            />
          </g>
        </svg>
        </div>

        {/* Bottom 1-Line Lesson Bar inside dedicated bottom flex slot (mobile: 20px compact; 900px+: 32px readable 14px) */}
        <div
          key={`callout-bar-${calloutKey}`}
          data-testid="chart-lesson-callout"
          className={`shrink-0 border-t border-cyan-400/20 bg-[#030d1a]/92 flex items-center justify-between gap-2 font-mono text-cyan-50 overflow-hidden ${
            isMobileViewport
              ? "h-[20px] px-2 text-[9.5px]"
              : "h-[32px] px-3.5 text-sm"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-extrabold uppercase text-[#00f5d4] shrink-0">
              {flashEvent === "STOP_LOSS"
                ? "STOP HIT"
                : flashEvent === "TAKE_PROFIT"
                ? "GOAL HIT"
                : flashEvent === "TAKE_PROFIT_RECKLESS"
                ? "LUCKY TP"
                : showConceptCallout && latestConceptEvent
                ? latestConceptEvent.conceptName
                : latestCharEvent
                ? latestCharEvent.characterName
                : scenario.conceptName}
            </span>
            <span className="truncate text-slate-100">
              {flashEvent === "STOP_LOSS"
                ? "Safety net closed your trade early — account saved from deeper loss."
                : flashEvent === "TAKE_PROFIT"
                ? "Take Profit filled on plan — disciplined execution rewarded."
                : flashEvent === "TAKE_PROFIT_RECKLESS"
                ? "Lucky TP without a safety net or oversized bet — Discipline Cap active."
                : showConceptCallout && latestConceptEvent
                ? latestConceptEvent.lesson
                : latestCharEvent
                ? latestCharEvent.lesson
                : scenario.conceptPlainSummary}
            </span>
          </div>
          {!isMobileViewport && (
            <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
              AI Rivals (4 Bots) · Paper Money Only
            </span>
          )}
        </div>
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
  const yMin = rawMin - span * 0.14;
  const yMax = rawMax + span * 0.14;

  const width = 760;
  const height = 210;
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
            {(humanLatest - 100).toFixed(1)}%)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#00f5d4]">
            <span className="inline-block h-0.5 w-3.5 bg-[#00f5d4]" />
            {selectedStation.name} ({stationLatest - 100 >= 0 ? "+" : ""}
            {(stationLatest - 100).toFixed(1)}%)
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-300">
            <span className="inline-block h-0.5 w-3.5 bg-[#38bdf8]" />
            {scenario.symbol} ({assetLatest - 100 >= 0 ? "+" : ""}
            {(assetLatest - 100).toFixed(1)}%)
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-400">
            <span className="inline-block h-0.5 w-3.5 border-t border-dashed border-rose-400" />
            {chaserStation.name} ({chaserLatest - 100 >= 0 ? "+" : ""}
            {(chaserLatest - 100).toFixed(1)}%)
          </span>
        </div>
        <span className="text-[11px] uppercase tracking-[0.14em] text-[#00f5d4]">
          SIMULATION · BASE 100
        </span>
      </div>

      <div className="w-full overflow-hidden rounded-lg border border-sky-400/20 bg-[#030711]/90">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block w-full h-[180px] sm:h-[205px]"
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
                  {(val - 100).toFixed(0)}%
                </text>
              </g>
            );
          })}

          {/* FOMO Liquidation Curve (Rose Dashed) */}
          {chaserSeries.length > 1 && (
            <polyline
              fill="none"
              stroke="#f43f5e"
              strokeWidth="1.6"
              strokeDasharray="5 4"
              strokeOpacity="0.9"
              points={toPolyline(chaserSeries)}
            />
          )}

          {/* Synthetic Asset Benchmark (Sky) */}
          {assetNorm.length > 1 && (
            <polyline
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.5"
              strokeOpacity="0.65"
              points={toPolyline(assetNorm)}
            />
          )}

          {/* Selected Character Station (Cyan) */}
          {stationSeries.length > 1 && (
            <polyline
              fill="none"
              stroke="#00f5d4"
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
