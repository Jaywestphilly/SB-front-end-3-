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
  isPhoneLandscape?: boolean;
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
  // Distinct dark-crystal colors separated from the white-hot cyan price hero (zero pink/purple/orange/amber)
  if (key.includes("aegis")) return "#34d399"; // emerald
  if (key.includes("fomo")) return "#f43f5e"; // crimson danger signal
  if (key.includes("diamond")) return "#38bdf8"; // sapphire
  if (
    key.includes("paper") ||
    hex === "#f59e0b" ||
    hex === "#fbbf24" ||
    hex === "#d97706"
  ) {
    return "#bae6fd"; // cool ice diamond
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
  isPhoneLandscape = false,
  mobileControlsOverlay,
  bigScreenCompactHeight = false,
}) => {
  const isBigScreen = !isMobileViewport && !isPhoneLandscape;
  // Rivals dimmed by default so price candles + white-hot line remain the undisputed hero
  const [rivalsDimmed, setRivalsDimmed] = React.useState<boolean>(true);
  const svgContainerRef = React.useRef<HTMLDivElement | null>(null);
  const [measuredBox, setMeasuredBox] = React.useState<{ w: number; h: number }>(() =>
    isBigScreen
      ? { w: 1240, h: 356 }
      : isPhoneLandscape
      ? { w: 800, h: 168 }
      : { w: 380, h: 256 }
  );

  React.useEffect(() => {
    const el = svgContainerRef.current;
    if (!el || typeof window === "undefined") return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width >= 200 && rect.height >= 96) {
        const nextW = Math.round(Math.max(280, Math.min(1600, rect.width)));
        const nextH = Math.round(Math.max(110, Math.min(540, rect.height)));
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
  }, [isBigScreen, isPhoneLandscape, isMobileViewport]);

  const safeTick = Math.max(0, Math.min(tick, scenario.bars.length - 1));
  const totalSlots = Math.max(scenario.bars.length - 1, 1);
  // Seed opening candlesticks + white-hot curve + 4 rival equity lines pre-mission so the chart is alive immediately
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

  // Compute Y-axis price bounds around active window bars + SL/TP rails (never distorted by rival bot equity)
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

  // Generous vertical headroom so TP, SL, and candles never crowd top/bottom borders
  const rawRange = Math.max(maxPrice - minPrice, currentBar.close * 0.018);
  const padY = rawRange * 0.20;
  const yMin = minPrice - padY;
  const yMax = maxPrice + padY;

  // 1:1 CSS-pixel viewBox across portrait phone, landscape phone, and Tesla big screen (zero empty sides!)
  const width = measuredBox.w;
  const height = measuredBox.h;
  const useLeftRivalRail = isBigScreen || isPhoneLandscape || width >= 540;
  const marginLeft = isBigScreen ? 236 : useLeftRivalRail ? 148 : 16;
  const marginRight = isBigScreen ? 144 : 82;
  const marginTop = isBigScreen ? 26 : isPhoneLandscape ? 11 : 18;
  const marginBottom = isBigScreen ? 34 : isPhoneLandscape ? 19 : 26;
  const plotW = Math.max(140, width - marginLeft - marginRight);
  const plotH = Math.max(76, height - marginTop - marginBottom);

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

  // Independent Rival Bot Paper Equity Lines (secondary translucent trails — never distorting price scale)
  const rivalTendrilSeries = characters
    .map((ch, idx) => {
      const color = resolveRivalCrystalColor(ch.id, ch.accentColor);
      const rawSeries = ch.equitySeries ?? [];
      const laneOffsetPx = (idx - 1.5) * (isBigScreen ? 18 : isPhoneLandscape ? 10 : 14);
      const endIdx = Math.min(renderTick, scenario.bars.length - 1);

      let series = rawSeries;
      if (isPreMissionPreview && rawSeries.length < 2 && endIdx >= 1) {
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
      const eqHalfSpan = Math.max(8, Math.max(Math.abs(maxEq - 100), Math.abs(100 - minEq)) * 1.22);
      const eqCenterY = marginTop + plotH * 0.50 + laneOffsetPx;
      const eqScaleH = plotH * 0.30;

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
        equityText: formatCompactEquity(ch.simulatedEquity),
        status: ch.status,
        color,
        glyph: getRivalGlyphKind(ch.id),
        isLiquidated: ch.isLiquidated,
        isDashed: ch.id.toLowerCase().includes("paper"),
        path: buildSmoothCurvePath(pts),
        start: pts[0],
        tip: pts[pts.length - 1],
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const candleWidth = isFollowZoom
    ? Math.max(
        isBigScreen ? 10 : isPhoneLandscape ? 6 : 6.4,
        Math.min(isBigScreen ? 20 : 10.5, (plotW / windowSpan) * 0.54)
      )
    : Math.max(
        isBigScreen ? 6 : 3.4,
        Math.min(isBigScreen ? 10.5 : 6.2, (plotW / windowSpan) * 0.62)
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

  const tpBandY = activeTargetPrice !== null ? toY(activeTargetPrice) : null;
  const slBandY = activeStopPrice !== null ? toY(activeStopPrice) : null;
  const entryRailY = lockedEntryPrice !== null ? toY(lockedEntryPrice) : null;
  const currentPriceY = toY(currentBar.close);

  const tpSign = isShortPosition ? "-" : "+";
  const slSign = isShortPosition ? "+" : "-";

  // Single clean Entry marker tag at left edge of plot (only shown when entry exists; never duplicated)
  const entryChipLabel =
    lockedEntryPrice !== null
      ? `${position ? "ENTRY" : "LAST"} $${lockedEntryPrice.toFixed(2)}`
      : "";
  const entryChipH = isBigScreen ? 26 : 18;
  const entryChipW =
    lockedEntryPrice !== null
      ? Math.max(
          isBigScreen ? 148 : 96,
          Math.ceil(entryChipLabel.length * (isBigScreen ? 9.8 : 6.2) + 18)
        )
      : 0;
  const entryChipX = marginLeft + 8;
  const entryChipY =
    entryRailY !== null
      ? Math.max(
          marginTop + 6,
          Math.min(marginTop + plotH - entryChipH - 6, entryRailY - entryChipH - 4)
        )
      : marginTop + 6;

  // Build collision-free left-edge rival legend chips (wide/landscape/Tesla) so labels NEVER cover candles, price, TP, SL, or each other
  const maxLeftRailChipH = isBigScreen ? 30 : 21;
  const maxLeftRailGap = isBigScreen ? 8 : 5;
  const rivalCount = Math.max(1, characters.length);
  const availLeftSpan = Math.max(40, plotH - 4);
  const maxStepNeeded = rivalCount > 1 ? Math.floor((availLeftSpan - 2) / rivalCount) : availLeftSpan;
  const leftRailGap =
    rivalCount > 1
      ? Math.max(2, Math.min(maxLeftRailGap, Math.floor(maxStepNeeded * 0.2)))
      : 0;
  const leftRailChipH =
    rivalCount > 1
      ? Math.max(
          13,
          Math.min(
            maxLeftRailChipH,
            Math.floor((availLeftSpan - (rivalCount - 1) * leftRailGap) / rivalCount)
          )
        )
      : maxLeftRailChipH;
  const leftRailItems = React.useMemo(() => {
    const raw = characters.map((ch, idx) => {
      const rt = rivalTendrilSeries.find((r) => r.id === ch.id);
      const color = resolveRivalCrystalColor(ch.id, ch.accentColor);
      const fullName = getFullRivalChartName(ch.id, ch.name);
      const eqTag = formatCompactEquity(ch.simulatedEquity);
      const statusTag = ch.isLiquidated
        ? " LIQ!"
        : ch.status === "PANIC_OUT"
        ? " PANIC"
        : ch.status === "PROFIT_TAKEN"
        ? " TP"
        : "";
      const desiredY = rt
        ? rt.start.y
        : marginTop + ((idx + 0.5) / Math.max(1, characters.length)) * plotH;
      return {
        id: ch.id,
        fullName,
        label: `${fullName} ${eqTag}${statusTag}`,
        shortLabel: `${fullName} ${eqTag}${ch.isLiquidated ? " LIQ!" : ""}`,
        color,
        glyph: getRivalGlyphKind(ch.id),
        isLiquidated: ch.isLiquidated,
        isDashed: ch.id.toLowerCase().includes("paper"),
        startX: rt ? rt.start.x : marginLeft,
        startY: desiredY,
        y: desiredY,
      };
    });

    // Sort by vertical position and enforce guaranteed non-overlapping vertical separation
    const sorted = [...raw].sort((a, b) => a.startY - b.startY);
    const minCenterY = marginTop + leftRailChipH / 2 + 1;
    const maxCenterY = marginTop + plotH - leftRailChipH / 2 - 1;
    const stepY = leftRailChipH + leftRailGap;
    for (let i = 0; i < sorted.length; i++) {
      sorted[i].y = Math.max(minCenterY, Math.min(maxCenterY, sorted[i].y));
      if (i > 0 && sorted[i].y < sorted[i - 1].y + stepY) {
        sorted[i].y = sorted[i - 1].y + stepY;
      }
    }
    // Pull back up from bottom if stack overflowed
    for (let i = sorted.length - 1; i >= 0; i--) {
      if (i === sorted.length - 1 && sorted[i].y > maxCenterY) {
        sorted[i].y = maxCenterY;
      } else if (i < sorted.length - 1 && sorted[i].y > sorted[i + 1].y - stepY) {
        sorted[i].y = sorted[i + 1].y - stepY;
      }
      sorted[i].y = Math.max(minCenterY, sorted[i].y);
    }
    return sorted;
  }, [characters, rivalTendrilSeries, marginTop, plotH, marginLeft, leftRailChipH, leftRailGap]);

  // Right-rail TP, SL, and Current Price chips cleanly de-conflicted via 1D interval solver (ZERO overlap!)
  const axisTagHalfH = isBigScreen ? 21 : 13;
  const axisCurHalfH = isBigScreen ? 20 : 13.5;
  const axisGap = isBigScreen ? 4 : 3;
  const solvedAxisTags = (() => {
    const nodes: Array<{ id: "tp" | "sl" | "current"; y: number; halfH: number }> = [];
    if (tpBandY !== null) {
      nodes.push({ id: "tp", y: tpBandY, halfH: axisTagHalfH });
    }
    if (slBandY !== null) {
      nodes.push({ id: "sl", y: slBandY, halfH: axisTagHalfH });
    }
    nodes.push({ id: "current", y: currentPriceY, halfH: axisCurHalfH });
    nodes.sort((a, b) => a.y - b.y);
    for (let i = 0; i < nodes.length; i++) {
      const minY = marginTop + nodes[i].halfH;
      nodes[i].y = Math.max(minY, nodes[i].y);
      if (i > 0) {
        const minFromPrev = nodes[i - 1].y + nodes[i - 1].halfH + nodes[i].halfH + axisGap;
        if (nodes[i].y < minFromPrev) {
          nodes[i].y = minFromPrev;
        }
      }
    }
    for (let i = nodes.length - 1; i >= 0; i--) {
      const maxY = marginTop + plotH - nodes[i].halfH;
      nodes[i].y = Math.min(maxY, nodes[i].y);
      if (i < nodes.length - 1) {
        const maxFromNext = nodes[i + 1].y - nodes[i + 1].halfH - nodes[i].halfH - axisGap;
        if (nodes[i].y > maxFromNext) {
          nodes[i].y = maxFromNext;
        }
      }
    }
    for (let i = 0; i < nodes.length; i++) {
      const minY = marginTop + nodes[i].halfH;
      nodes[i].y = Math.max(minY, nodes[i].y);
      if (i > 0) {
        const minFromPrev = nodes[i - 1].y + nodes[i - 1].halfH + nodes[i].halfH + axisGap;
        if (nodes[i].y < minFromPrev) {
          nodes[i].y = minFromPrev;
        }
      }
    }
    return {
      tp: nodes.find((n) => n.id === "tp")?.y ?? null,
      sl: nodes.find((n) => n.id === "sl")?.y ?? null,
      current: nodes.find((n) => n.id === "current")?.y ?? currentPriceY,
    };
  })();
  const tpAxisTagY = solvedAxisTags.tp;
  const slAxisTagY = solvedAxisTags.sl;
  const currentAxisTagY = solvedAxisTags.current;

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

  const currentX = toX(currentBar.tick);

  // Rival line visual weight: always clearly secondary to white-hot Price hero (dimmed default, brighten toggleable)
  const rivalGroupOpacity = rivalsDimmed ? 0.56 : 0.84;
  const rivalHaloWidth = isBigScreen ? (rivalsDimmed ? 4.8 : 6.8) : rivalsDimmed ? 3.8 : 5.4;
  const rivalHaloOpacity = rivalsDimmed ? 0.10 : 0.18;
  const rivalStrokeWidth = isBigScreen ? (rivalsDimmed ? 1.65 : 2.3) : rivalsDimmed ? 1.35 : 1.9;
  const rivalStrokeOpacity = rivalsDimmed ? 0.72 : 0.92;

  const lessonTag =
    flashEvent === "STOP_LOSS"
      ? "STOP HIT"
      : flashEvent === "TAKE_PROFIT"
      ? "GOAL HIT"
      : flashEvent === "TAKE_PROFIT_RECKLESS"
      ? "LUCKY TP"
      : showConceptCallout && latestConceptEvent
      ? latestConceptEvent.conceptName
      : latestCharEvent
      ? latestCharEvent.characterName
      : scenario.conceptName;

  const lessonText =
    flashEvent === "STOP_LOSS"
      ? "Safety net closed your trade early — account saved from deeper loss."
      : flashEvent === "TAKE_PROFIT"
      ? "Take Profit filled on plan — disciplined execution rewarded."
      : flashEvent === "TAKE_PROFIT_RECKLESS"
      ? "Lucky TP without a safety net or oversized bet — Discipline Cap active."
      : showConceptCallout && latestConceptEvent
      ? latestConceptEvent.lesson
      : latestCharEvent
      ? latestCharEvent.lesson
      : scenario.conceptPlainSummary;

  const chartSurfaceHeightClass = isPhoneLandscape
    ? position
      ? "sb-arena-chart-landscape h-[clamp(146px,41dvh,176px)] min-h-[144px]"
      : "sb-arena-chart-landscape h-[clamp(172px,48dvh,202px)] min-h-[168px]"
    : isMobileViewport
    ? compactTuneOpen
      ? "h-[26dvh] min-h-[186px] max-h-[240px]"
      : "h-[41dvh] min-h-[262px] max-h-[396px]"
    : bigScreenCompactHeight
    ? "sb-arena-chart-bigscreen sb-arena-chart-bigscreen--compact h-[36dvh] min-h-[246px] max-h-[392px]"
    : "sb-arena-chart-bigscreen h-[42dvh] min-h-[290px] max-h-[470px]";

  return (
    <div className={isMobileViewport && !isPhoneLandscape ? "space-y-1" : "w-full"}>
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
            <span className="sb-crystal-gem-pill px-2 py-0.5 border border-cyan-400/35 bg-[#061826]/75 text-[10px] font-bold uppercase tracking-wider text-[#00f5d4] whitespace-nowrap">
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

      {/* HERO Translucent Dark Crystal SVG Chart Surface:
          Background laser tendrils cross visibly behind this crystal glass frame while price candles, white-hot core, and labels stay razor crisp on top. */}
      <div
        className={`sb-crystal-cut sb-crystal-cut--diamond sb-arena-chart-command relative w-full overflow-hidden transition-colors duration-300 flex flex-col ${chartSurfaceHeightClass} ${regimeVis.frameClass} ${flashClass}`}
        data-testid="arena-chart-surface"
        data-zoom-mode={zoomMode}
        data-rivals-dimmed={rivalsDimmed ? "true" : "false"}
      >
        {/* Dedicated Top Controls Flex Slot (NEVER overlaps TP/SL or candles) */}
        {mobileControlsOverlay && (
          <div
            data-testid="arena-chart-controls-slot"
            className={`shrink-0 border-b border-cyan-400/20 bg-[#041426]/62 backdrop-blur-sm z-[8] ${
              isPhoneLandscape
                ? "px-2 py-1"
                : isMobileViewport
                ? "px-2 pt-1 pb-1"
                : "px-3.5 py-2"
            }`}
          >
            {mobileControlsOverlay}
          </div>
        )}

        {/* Compact Legend Bar: PRICE (candles + line), AI RIVALS (4 bots, not humans — bot paper equity), TP, SL + Rivals Dim Toggle */}
        <div
          data-testid="chart-legend-bar"
          className={`shrink-0 border-b border-cyan-400/15 bg-[#031020]/56 flex flex-wrap items-center justify-between gap-x-2.5 gap-y-0.5 font-mono z-[7] ${
            isPhoneLandscape
              ? "px-2 py-0.5 text-[9.5px]"
              : isMobileViewport
              ? "px-2 py-1 text-[9.5px]"
              : "px-3.5 py-1 text-xs"
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
            <span className="inline-flex items-center gap-1.5 text-white font-extrabold whitespace-nowrap">
              <span
                className="inline-block h-[2.5px] w-3.5 rounded-full bg-white shadow-[0_0_6px_#00f5d4]"
                aria-hidden="true"
              />
              <span>PRICE</span>
              {!isMobileViewport && (
                <span className="text-cyan-200/80 font-medium">(Candles + Line)</span>
              )}
            </span>
            <span className="inline-flex items-center gap-1.5 text-cyan-100/90 font-bold whitespace-nowrap">
              <span
                className="inline-flex items-center gap-0.5"
                aria-hidden="true"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#34d399]" />
                <span className="h-1.5 w-1.5 rounded-full bg-[#f43f5e]" />
                <span className="h-1.5 w-1.5 rounded-full bg-[#38bdf8]" />
                <span className="h-1.5 w-1.5 rounded-full bg-[#bae6fd]" />
              </span>
              <span>AI RIVALS</span>
              <span className="text-slate-300 font-normal">
                {isMobileViewport && !isPhoneLandscape
                  ? "(4 AI bots · paper equity)"
                  : "(4 labeled AI bots, not humans · bot paper equity)"}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-300 font-bold whitespace-nowrap">
              <span className="inline-block w-3 border-t-[1.5px] border-dashed border-emerald-400" aria-hidden="true" />
              <span>TP</span>
            </span>
            <span className="inline-flex items-center gap-1 text-rose-300 font-bold whitespace-nowrap">
              <span className="inline-block w-3 border-t-[1.5px] border-dashed border-rose-400" aria-hidden="true" />
              <span>SL</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setRivalsDimmed((d) => !d)}
            data-testid="chart-rivals-dim-toggle"
            aria-pressed={!rivalsDimmed}
            title={
              rivalsDimmed
                ? "AI rival bot equity lines are dimmed behind price. Click to brighten."
                : "AI rival bot equity lines are bright. Click to dim."
            }
            className={`px-2 py-0.5 rounded border font-mono font-bold uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              isBigScreen ? "text-[11px] min-h-[24px]" : "text-[9px] min-h-[20px]"
            } ${
              rivalsDimmed
                ? "border-cyan-400/35 bg-[#051b30]/75 text-cyan-200 hover:border-cyan-300/70"
                : "border-[#00f5d4]/75 bg-[#06323e]/85 text-white"
            }`}
          >
            {rivalsDimmed ? "Rivals: Dim" : "Rivals: Bright"}
          </button>
        </div>

        {/* Portrait Mobile Compact 4-AI-Bot Legend Row (keeps rival names 100% readable above plot with ZERO overlap over candles/TP/SL) */}
        {!useLeftRivalRail && (
          <div
            data-testid="chart-rivals-inline-legend"
            className="shrink-0 border-b border-cyan-400/12 bg-[#030e1d]/54 px-2 py-1 grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[9.5px] z-[7]"
          >
            {leftRailItems.map((item) => (
              <div
                key={`inline-${item.id}`}
                className="flex items-center justify-between gap-1 min-w-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
              >
                <span className="inline-flex items-center gap-1 min-w-0">
                  <span
                    className={`inline-block w-2.5 shrink-0 ${
                      item.isDashed ? "border-t-[1.5px] border-dashed" : "h-[2px] rounded-full"
                    }`}
                    style={
                      item.isDashed
                        ? { borderColor: item.color }
                        : { backgroundColor: item.color }
                    }
                    aria-hidden="true"
                  />
                  <span
                    className="font-extrabold tracking-tight truncate"
                    style={{ color: item.isLiquidated ? "#fda4af" : item.color }}
                  >
                    {item.fullName}
                  </span>
                </span>
                <span
                  className={`tabular-nums font-bold shrink-0 ${
                    item.isLiquidated ? "text-rose-300" : "text-slate-200"
                  }`}
                >
                  {item.label.replace(`${item.fullName} `, "")}
                </span>
              </div>
            ))}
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
            preserveAspectRatio="none"
            className="block w-full h-full"
            role="img"
            aria-label={`Simulated Solo Ops price chart for ${scenario.symbol} with price candles, white-hot price line, TP/SL rails, and 4 labeled AI bot paper equity lines`}
          >
            <defs>
              {/* Translucent dark inner reading tint — lets bright laser tendrils shine visibly behind the plot */}
              <radialGradient id="sbArenaChartSpaceBg" cx="48%" cy="44%" r="76%">
                <stop offset="0%" stopColor="#05172b" stopOpacity="0.30" />
                <stop offset="58%" stopColor="#030f20" stopOpacity="0.40" />
                <stop offset="100%" stopColor="#020a16" stopOpacity="0.48" />
              </radialGradient>
              <linearGradient id="sbArenaPriceFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#00f5d4" stopOpacity="0.22" />
                <stop offset="58%" stopColor="#0ea5e9" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#020812" stopOpacity="0" />
              </linearGradient>
              <radialGradient id="sbArenaEndOrbGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
                <stop offset="28%" stopColor="#67e8f9" stopOpacity="0.95" />
                <stop offset="62%" stopColor="#00f5d4" stopOpacity="0.42" />
                <stop offset="100%" stopColor="#00f5d4" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="sbArenaTpBandGrad" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="#10b981"
                  stopOpacity={isShortPosition ? (position ? "0.24" : "0.13") : position ? "0.09" : "0.05"}
                />
                <stop
                  offset="100%"
                  stopColor="#10b981"
                  stopOpacity={isShortPosition ? (position ? "0.08" : "0.04") : position ? "0.24" : "0.13"}
                />
              </linearGradient>
              <linearGradient id="sbArenaSlBandGrad" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="#f43f5e"
                  stopOpacity={isShortPosition ? (position ? "0.09" : "0.05") : position ? "0.24" : "0.13"}
                />
                <stop
                  offset="100%"
                  stopColor="#f43f5e"
                  stopOpacity={isShortPosition ? (position ? "0.24" : "0.13") : position ? "0.08" : "0.04"}
                />
              </linearGradient>
            </defs>

            {/* Translucent Dark-Crystal Reading Tint (background laser tendrils remain clearly visible behind) */}
            <rect x="0" y="0" width={width} height={height} fill="url(#sbArenaChartSpaceBg)" />

            {/* Subtle Left Rail Divider (when left rival legend rail is active on landscape / Tesla) */}
            {useLeftRivalRail && (
              <line
                x1={marginLeft - 8}
                x2={marginLeft - 8}
                y1={marginTop}
                y2={marginTop + plotH}
                stroke="rgba(103, 232, 249, 0.14)"
                strokeWidth="1"
              />
            )}

            {/* Subtle Right Axis Rail Divider */}
            <line
              x1={width - marginRight}
              x2={width - marginRight}
              y1={marginTop}
              y2={marginTop + plotH}
              stroke="rgba(103, 232, 249, 0.18)"
              strokeWidth="1"
            />

            {/* Plot Bottom Axis Divider */}
            <line
              x1={marginLeft}
              x2={width - marginRight}
              y1={marginTop + plotH}
              y2={marginTop + plotH}
              stroke="rgba(103, 232, 249, 0.16)"
              strokeWidth="1"
            />

            {/* Horizontal Price Grid (Y-axis labels on right rail ONLY, evenly spaced, suppressed near TP/SL/Current chips) */}
            {gridLevels.map((lvl, idx) => {
              const overlapsAxisTag =
                (tpAxisTagY !== null && Math.abs(lvl.y - tpAxisTagY) < (isBigScreen ? 28 : 18)) ||
                (slAxisTagY !== null && Math.abs(lvl.y - slAxisTagY) < (isBigScreen ? 28 : 18)) ||
                Math.abs(lvl.y - currentAxisTagY) < (isBigScreen ? 26 : 16);
              return (
                <g key={idx}>
                  <line
                    x1={marginLeft}
                    x2={width - marginRight}
                    y1={lvl.y}
                    y2={lvl.y}
                    stroke="rgba(148, 197, 232, 0.12)"
                    strokeWidth="1"
                  />
                  {!overlapsAxisTag && (
                    <text
                      x={width - marginRight + (isBigScreen ? 10 : 6)}
                      y={lvl.y + (isBigScreen ? 5.5 : 3.8)}
                      fill="#c8e6fa"
                      fontSize={isBigScreen ? "16" : "10"}
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {lvl.price.toFixed(2)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Time Axis Markers (clean breathing room below plot) */}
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
                  y={height - (isBigScreen ? 10 : 7)}
                  textAnchor={idx === 0 ? "start" : idx === timeTicks.length - 1 ? "end" : "middle"}
                  fill="#b2d5eb"
                  fontSize={isBigScreen ? "16" : "10"}
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {t === 0 ? "00s" : `${t}s`}
                </text>
              </g>
            ))}

            {/* Take Profit Dashed Line Across Plot + SINGLE Right-Rail Chip (ZERO duplicate in-plot label!) */}
            {activeTargetPrice !== null && tpBandY !== null && tpAxisTagY !== null && (
              <g data-testid="chart-tp-band" data-entry-anchored={isEntryAnchored ? "true" : "preview"}>
                <rect
                  x={marginLeft}
                  y={isShortPosition ? tpBandY : marginTop}
                  width={plotW}
                  height={Math.max(
                    4,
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
                  strokeWidth={isEntryAnchored ? "2.4" : "1.9"}
                  strokeDasharray="8 4"
                  strokeOpacity={isEntryAnchored ? "0.98" : "0.86"}
                />
                <rect
                  x={width - marginRight + 3}
                  y={tpAxisTagY - (isBigScreen ? 21 : 12.5)}
                  width={marginRight - 6}
                  height={isBigScreen ? 42 : 25}
                  rx={isBigScreen ? 6 : 4}
                  fill="rgba(4, 44, 36, 0.94)"
                  stroke="#10b981"
                  strokeWidth={isBigScreen ? "1.6" : "1.25"}
                />
                <text
                  x={width - marginRight + (isBigScreen ? 10 : 7)}
                  y={tpAxisTagY - (isBigScreen ? 3.5 : 2)}
                  fill="#6ee7b7"
                  fontSize={isBigScreen ? "16" : "8.6"}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="800"
                >
                  TP {tpSign}{activeTargetPctLabel ?? ""}%
                </text>
                <text
                  x={width - marginRight + (isBigScreen ? 10 : 7)}
                  y={tpAxisTagY + (isBigScreen ? 15 : 8.8)}
                  fill="#ecfdf5"
                  fontSize={isBigScreen ? "16" : "8.8"}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  ${activeTargetPrice.toFixed(1)}
                </text>
              </g>
            )}

            {/* Stop Loss Dashed Line Across Plot + SINGLE Right-Rail Chip (ZERO duplicate in-plot label!) */}
            {activeStopPrice !== null && slBandY !== null && slAxisTagY !== null ? (
              <g data-testid="chart-sl-band" data-entry-anchored={isEntryAnchored ? "true" : "preview"}>
                <rect
                  x={marginLeft}
                  y={isShortPosition ? marginTop : slBandY}
                  width={plotW}
                  height={Math.max(
                    4,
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
                  strokeWidth={isEntryAnchored ? "2.4" : "1.9"}
                  strokeDasharray="8 4"
                  strokeOpacity={isEntryAnchored ? "0.98" : "0.86"}
                />
                <rect
                  x={width - marginRight + 3}
                  y={slAxisTagY - (isBigScreen ? 21 : 12.5)}
                  width={marginRight - 6}
                  height={isBigScreen ? 42 : 25}
                  rx={isBigScreen ? 6 : 4}
                  fill="rgba(43, 10, 20, 0.94)"
                  stroke="#f43f5e"
                  strokeWidth={isBigScreen ? "1.6" : "1.25"}
                />
                <text
                  x={width - marginRight + (isBigScreen ? 10 : 7)}
                  y={slAxisTagY - (isBigScreen ? 3.5 : 2)}
                  fill="#fda4af"
                  fontSize={isBigScreen ? "16" : "8.6"}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="800"
                >
                  SL {slSign}{activeStopPctLabel ?? ""}%
                </text>
                <text
                  x={width - marginRight + (isBigScreen ? 10 : 7)}
                  y={slAxisTagY + (isBigScreen ? 15 : 8.8)}
                  fill="#fff1f2"
                  fontSize={isBigScreen ? "16" : "8.8"}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  ${activeStopPrice.toFixed(1)}
                </text>
              </g>
            ) : (
              <g data-testid="chart-no-safety-net">
                <rect
                  x={width - marginRight + 3}
                  y={marginTop + plotH - (isBigScreen ? 34 : 22)}
                  width={marginRight - 6}
                  height={isBigScreen ? 30 : 20}
                  rx={isBigScreen ? 6 : 4}
                  fill="rgba(45, 7, 18, 0.94)"
                  stroke="#f43f5e"
                  strokeWidth="1.4"
                />
                <text
                  x={width - marginRight + (isBigScreen ? 10 : 7)}
                  y={marginTop + plotH - (isBigScreen ? 13 : 8.5)}
                  fill="#ffe4e6"
                  fontSize={isBigScreen ? "16" : "9"}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="bold"
                >
                  SL OFF
                </text>
              </g>
            )}

            {/* Shaded crystal area under elapsed price */}
            {areaPath && <path d={areaPath} fill="url(#sbArenaPriceFill)" />}

            {/* Secondary Translucent AI Rival Bot Paper Equity Lines (thinner & lower glow than Price hero) */}
            {rivalTendrilSeries.length > 0 && (
              <g
                data-testid="chart-rival-tendrils"
                data-rivals-dimmed={rivalsDimmed ? "true" : "false"}
                aria-hidden="true"
              >
                {rivalTendrilSeries.map((rt) => (
                  <g
                    key={`tendril-${rt.id}`}
                    opacity={rt.isLiquidated ? rivalGroupOpacity * 0.65 : rivalGroupOpacity}
                  >
                    {/* Subtle low-glow halo (never competing with Price hero) */}
                    <path
                      d={rt.path}
                      fill="none"
                      stroke={rt.color}
                      strokeWidth={rivalHaloWidth}
                      strokeOpacity={rivalHaloOpacity}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {/* Crisp secondary bot equity filament */}
                    <path
                      d={rt.path}
                      fill="none"
                      stroke={rt.color}
                      strokeWidth={rivalStrokeWidth}
                      strokeOpacity={rivalStrokeOpacity}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={
                        rt.isLiquidated ? "4 4" : rt.isDashed ? "6 4" : undefined
                      }
                    />
                    {/* Compact end node */}
                    <circle
                      cx={rt.tip.x}
                      cy={rt.tip.y}
                      r={isBigScreen ? 3.2 : 2.4}
                      fill={rt.color}
                      stroke="#030b16"
                      strokeWidth="1"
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
              const rimStroke = isUp ? "#67f8c3" : "#fb7185";
              return (
                <g key={b.tick} opacity={b.tick === safeTick ? 1 : 0.94}>
                  <line
                    x1={cx}
                    x2={cx}
                    y1={yHigh}
                    y2={yLow}
                    stroke={rimStroke}
                    strokeWidth={isFollowZoom ? (isBigScreen ? "2.4" : "1.8") : "1.5"}
                  />
                  <rect
                    x={cx - candleWidth / 2}
                    y={bodyTop}
                    width={candleWidth}
                    height={bodyH}
                    fill={bodyFill}
                    stroke={rimStroke}
                    strokeWidth={isBigScreen ? "1.1" : "0.75"}
                    rx={isBigScreen ? "2" : "1.2"}
                  />
                </g>
              );
            })}

            {/* Subtle EMA Sapphire Guide Line */}
            {activeBars.length > 1 && (
              <polyline
                fill="none"
                stroke="#38bdf8"
                strokeWidth={isBigScreen ? "1.5" : "1.15"}
                strokeOpacity="0.42"
                strokeDasharray="3 4"
                points={emaLinePoints}
              />
            )}

            {/* HERO Smooth White-Hot Price Core + Cyan-Emerald Photonic Glow Beam (undisputed dominant curve) */}
            {priceCurvePath && (
              <g data-testid="chart-photonic-price-core">
                <path
                  d={priceCurvePath}
                  fill="none"
                  stroke="#00f5d4"
                  strokeWidth={isFollowZoom ? (isBigScreen ? "17" : "13") : "10"}
                  strokeOpacity="0.22"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={priceCurvePath}
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth={isFollowZoom ? (isBigScreen ? "8.2" : "6.2") : "5"}
                  strokeOpacity="0.62"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={priceCurvePath}
                  fill="none"
                  stroke="#a5f3fc"
                  strokeWidth={isFollowZoom ? (isBigScreen ? "4.2" : "3.2") : "2.8"}
                  strokeOpacity="0.96"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={priceCurvePath}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={isFollowZoom ? (isBigScreen ? "2.4" : "1.9") : "1.6"}
                  strokeOpacity="1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            )}

            {/* Single Clean Entry Reference Rail (persists during open trade & debrief — never duplicated) */}
            {lockedEntryPrice !== null && entryRailY !== null && (
              <g data-testid="chart-entry-rail">
                <line
                  x1={marginLeft}
                  x2={width - marginRight}
                  y1={entryRailY}
                  y2={entryRailY}
                  stroke="#e0f2fe"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                  strokeOpacity={position ? "0.95" : "0.75"}
                />
                <rect
                  x={entryChipX}
                  y={entryChipY}
                  width={entryChipW}
                  height={entryChipH}
                  rx={isBigScreen ? 5 : 3.5}
                  fill="rgba(4, 18, 34, 0.92)"
                  stroke="rgba(186, 230, 253, 0.8)"
                  strokeWidth="1.2"
                />
                <text
                  x={entryChipX + (isBigScreen ? 9 : 6)}
                  y={entryChipY + (isBigScreen ? 18.5 : 12.5)}
                  fill="#f0f9ff"
                  fontSize={isBigScreen ? "16" : "9.4"}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="800"
                >
                  {entryChipLabel}
                </text>
              </g>
            )}

            {/* Live Current Price Crosshair + Brightest Right-Rail Cyan Price Capsule */}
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
                strokeWidth="1.4"
                strokeDasharray="3 3"
                strokeOpacity="0.82"
              />
              {/* Bright outer halo behind current price chip */}
              <rect
                x={width - marginRight + 1}
                y={currentAxisTagY - (isBigScreen ? 20 : 13.5)}
                width={marginRight - 2}
                height={isBigScreen ? 40 : 27}
                rx={isBigScreen ? 8 : 6}
                fill="#00f5d4"
                fillOpacity="0.28"
              />
              <rect
                x={width - marginRight + 2.5}
                y={currentAxisTagY - (isBigScreen ? 18 : 12)}
                width={marginRight - 5}
                height={isBigScreen ? 36 : 24}
                rx={isBigScreen ? 7 : 5}
                fill="#052e42"
                stroke="#5efce8"
                strokeWidth={isBigScreen ? "2.2" : "1.7"}
              />
              <text
                x={width - marginRight + (isBigScreen ? 10 : 7)}
                y={currentAxisTagY + (isBigScreen ? 6 : 3.8)}
                fill="#ffffff"
                fontSize={isBigScreen ? "17" : "10.2"}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="800"
              >
                ${currentBar.close.toFixed(2)}
              </text>
            </g>

            {/* Dedicated Left-Edge AI Rival Legend Chips (landscape phone & Tesla/desktop — ZERO collision with plot!) */}
            {useLeftRivalRail && (
              <g data-testid="chart-rival-left-legend">
                {leftRailItems.map((item) => {
                  const chipX = 6;
                  const chipW = marginLeft - 18;
                  const chipY = item.y - leftRailChipH / 2;
                  const iconCenterX = chipX + (isBigScreen ? 16 : 11);
                  const iconCenterY = item.y;
                  return (
                    <g key={`left-rival-${item.id}`}>
                      {/* Faint leader connecting left-rail chip to bot's starting point on left plot edge */}
                      <line
                        x1={chipX + chipW}
                        y1={item.y}
                        x2={item.startX}
                        y2={item.startY}
                        stroke={item.color}
                        strokeWidth="1"
                        strokeOpacity={rivalsDimmed ? "0.35" : "0.62"}
                        strokeDasharray="2 3"
                      />
                      <rect
                        x={chipX}
                        y={chipY}
                        width={chipW}
                        height={leftRailChipH}
                        rx={isBigScreen ? 7 : 5}
                        fill={
                          item.isLiquidated
                            ? "rgba(56, 8, 22, 0.88)"
                            : "rgba(3, 14, 28, 0.82)"
                        }
                        stroke={item.color}
                        strokeOpacity={item.isLiquidated ? "0.95" : rivalsDimmed ? "0.62" : "0.9"}
                        strokeWidth={isBigScreen ? "1.4" : "1.15"}
                      />
                      {renderSvgRivalGlyph(
                        item.glyph,
                        iconCenterX,
                        iconCenterY,
                        item.color,
                        isBigScreen ? 1.3 : leftRailChipH <= 16 ? 0.78 : 0.92
                      )}
                      <text
                        x={chipX + (isBigScreen ? 29 : 21)}
                        y={item.y + (isBigScreen ? 5.5 : leftRailChipH <= 16 ? 2.8 : 3.4)}
                        fill={item.isLiquidated ? "#ffe4e6" : "#f0f9ff"}
                        fontSize={isBigScreen ? "16" : leftRailChipH <= 16 ? "8.2" : "9.0"}
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="800"
                      >
                        {item.shortLabel}
                      </text>
                    </g>
                  );
                })}
              </g>
            )}

            {/* FOMO Liquidation X + Shockwave Ring (visual burst only — no overlapping floating text box over candles!) */}
            {fomoLiqEvent && (
              <g data-testid="chart-liquidation-marker">
                {(() => {
                  const lx = toClampedX(fomoLiqEvent.tick);
                  const ly = Math.max(
                    marginTop + 12,
                    Math.min(marginTop + plotH - 12, toY(fomoLiqEvent.price))
                  );
                  return (
                    <>
                      {isFreshLiqBurst && (
                        <g key={`burst-${safeTick}`} data-testid="chart-liquidation-explosion">
                          <circle
                            cx={lx}
                            cy={ly}
                            r="13"
                            fill="none"
                            stroke="#f43f5e"
                            strokeWidth="2.8"
                            className="arena-explosion-ring"
                          />
                          <circle
                            cx={lx}
                            cy={ly}
                            r="13"
                            fill="none"
                            stroke="#fb7185"
                            strokeWidth="1.8"
                            className="arena-explosion-ring-outer"
                          />
                          {EXPLOSION_SHARDS.map((sh, sIdx) => (
                            <circle
                              key={sIdx}
                              cx={lx}
                              cy={ly}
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
                      <circle cx={lx} cy={ly} r="9" fill="rgba(244, 63, 94, 0.34)" />
                      <line
                        x1={lx - 6}
                        y1={ly - 6}
                        x2={lx + 6}
                        y2={ly + 6}
                        stroke="#fda4af"
                        strokeWidth="2.2"
                      />
                      <line
                        x1={lx + 6}
                        y1={ly - 6}
                        x2={lx - 6}
                        y2={ly + 6}
                        stroke="#fda4af"
                        strokeWidth="2.2"
                      />
                    </>
                  );
                })()}
              </g>
            )}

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

            {/* Photonic White-Hot Starburst End Orb Spark at Live Current Tick (brightest focal marker) */}
            <g data-testid="chart-end-orb-spark">
              <circle
                key={`beacon-${safeTick}`}
                cx={currentX}
                cy={currentPriceY}
                r="22"
                fill="url(#sbArenaEndOrbGlow)"
                className={isRunning ? "arena-tick-pulse" : ""}
              />
              <g stroke="#a5f3fc" strokeLinecap="round" strokeOpacity="0.88">
                <line x1={currentX - 15} y1={currentPriceY - 12} x2={currentX - 6} y2={currentPriceY - 5} strokeWidth="1.3" />
                <line x1={currentX + 6} y1={currentPriceY - 5} x2={currentX + 16} y2={currentPriceY - 14} strokeWidth="1.35" />
                <line x1={currentX - 14} y1={currentPriceY + 12} x2={currentX - 6} y2={currentPriceY + 5} strokeWidth="1.2" />
                <line x1={currentX + 6} y1={currentPriceY + 5} x2={currentX + 15} y2={currentPriceY + 14} strokeWidth="1.3" />
                <line x1={currentX} y1={currentPriceY - 17} x2={currentX} y2={currentPriceY - 7} strokeWidth="1.3" />
                <line x1={currentX} y1={currentPriceY + 7} x2={currentX} y2={currentPriceY + 17} strokeWidth="1.3" />
              </g>
              <path
                d={`M ${currentX - 12} ${currentPriceY} L ${currentX - 2.6} ${currentPriceY - 1.5} L ${currentX} ${currentPriceY - 12} L ${currentX + 2.6} ${currentPriceY - 1.5} L ${currentX + 12} ${currentPriceY} L ${currentX + 2.6} ${currentPriceY + 1.5} L ${currentX} ${currentPriceY + 12} L ${currentX - 2.6} ${currentPriceY + 1.5} Z`}
                fill="#ffffff"
                fillOpacity="0.98"
              />
              <circle
                cx={currentX}
                cy={currentPriceY}
                r="5.5"
                fill="#ffffff"
                stroke="#5efce8"
                strokeWidth="2.4"
              />
            </g>
          </svg>
        </div>

        {/* Full Readable Wrapping Lesson Strip (ZERO mid-word truncation across portrait, landscape, and Tesla) */}
        <div
          key={`callout-bar-${calloutKey}`}
          data-testid="chart-lesson-callout"
          className={`shrink-0 border-t border-cyan-400/20 bg-[#041426]/68 backdrop-blur-sm font-mono text-cyan-50 ${
            isPhoneLandscape
              ? "px-2.5 py-1 text-[10px] leading-snug"
              : isMobileViewport
              ? "px-2.5 py-1.5 text-[10.5px] leading-snug"
              : "px-3.5 py-1.5 text-xs min-[1200px]:text-sm leading-snug"
          }`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
            <p className="min-w-0 flex-1 whitespace-normal break-words m-0">
              <span className="font-extrabold uppercase text-[#00f5d4] mr-2">
                {lessonTag}
              </span>
              <span className="text-slate-100">{lessonText}</span>
            </p>
            {isBigScreen && (
              <span className="text-xs text-cyan-200/80 whitespace-nowrap shrink-0">
                4 AI Bots (Not Humans) · Paper Money Only
              </span>
            )}
          </div>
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
