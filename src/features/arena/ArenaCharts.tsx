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
  if (
    key.includes("paper") ||
    hex === "#f59e0b" ||
    hex === "#fbbf24" ||
    hex === "#d97706"
  ) {
    return "#67e8f9";
  }
  return fallbackColor;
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
}) => {
  const safeTick = Math.max(0, Math.min(tick, scenario.bars.length - 1));
  const totalSlots = Math.max(scenario.bars.length - 1, 1);

  // Rolling 28s live follow window (default) vs Full 90s overview
  const isFollowZoom = zoomMode === "FOLLOW";
  const windowEnd = isFollowZoom
    ? Math.max(ROLLING_WINDOW_SECONDS - 2, Math.min(totalSlots, safeTick + 4))
    : totalSlots;
  const windowStart = isFollowZoom
    ? Math.max(0, windowEnd - ROLLING_WINDOW_SECONDS)
    : 0;
  const windowSpan = Math.max(1, windowEnd - windowStart);

  // Compute tight Y-axis price bounds around active window bars + SL/TP goal/safety rails
  const yScaleEnd = Math.min(
    scenario.bars.length,
    Math.max(windowStart + 12, safeTick + 1)
  );
  const visibleBars = scenario.bars.slice(windowStart, yScaleEnd);
  const currentBar = scenario.bars[safeTick];
  const prevBar = scenario.bars[Math.max(0, safeTick - 1)];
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

  // Edge-to-edge viewBox matched to mobile (1.35:1) and desktop hero (1.95:1) so candles never letterbox
  const width = isMobileViewport ? 430 : 760;
  const height = isMobileViewport ? 316 : 388;
  const marginLeft = isMobileViewport ? 10 : 14;
  const marginRight = isMobileViewport ? 62 : 76;
  const marginTop = 22;
  const marginBottom = 24;
  const plotW = width - marginLeft - marginRight;
  const plotH = height - marginTop - marginBottom;

  const toX = (t: number) =>
    marginLeft + ((t - windowStart) / windowSpan) * plotW;
  const toClampedX = (t: number) =>
    Math.max(marginLeft + 6, Math.min(width - marginRight - 6, toX(t)));
  const toY = (price: number) =>
    marginTop + ((yMax - price) / Math.max(yMax - yMin, 0.01)) * plotH;

  const activeBars = scenario.bars.slice(windowStart, safeTick + 1);
  const priceLinePoints = activeBars
    .map((b) => `${toX(b.tick).toFixed(1)},${toY(b.close).toFixed(1)}`)
    .join(" ");
  const emaLinePoints = activeBars
    .map((b) => `${toX(b.tick).toFixed(1)},${toY(b.ema).toFixed(1)}`)
    .join(" ");

  const areaPath =
    activeBars.length > 1
      ? `M ${toX(activeBars[0].tick).toFixed(1)},${(marginTop + plotH).toFixed(1)} ` +
        activeBars
          .map((b) => `L ${toX(b.tick).toFixed(1)},${toY(b.close).toFixed(1)}`)
          .join(" ") +
        ` L ${toX(activeBars[activeBars.length - 1].tick).toFixed(1)},${(
          marginTop + plotH
        ).toFixed(1)} Z`
      : "";

  const candleWidth = isFollowZoom
    ? Math.max(6.2, Math.min(isMobileViewport ? 10.5 : 14.5, (plotW / windowSpan) * 0.56))
    : Math.max(3.6, Math.min(6.4, (plotW / windowSpan) * 0.65));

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

  const tpSign = isShortPosition ? "-" : "+";
  const slSign = isShortPosition ? "+" : "-";
  const tpPillLabel = isMobileViewport
    ? isEntryAnchored
      ? `TP ${tpSign}${activeTargetPctLabel ?? ""}% @ ENTRY`
      : `TP +${activeTargetPctLabel ?? ""}% (ENTRY)`
    : isEntryAnchored
    ? `GOAL · TP ${tpSign}${activeTargetPctLabel ?? ""}% FROM ENTRY ($${activeTargetPrice?.toFixed(2) ?? ""})`
    : `GOAL · TP +${activeTargetPctLabel ?? ""}% FROM ENTRY (EST $${activeTargetPrice?.toFixed(2) ?? ""})`;
  const slPillLabel = isMobileViewport
    ? isEntryAnchored
      ? `SL ${slSign}${activeStopPctLabel ?? ""}% @ ENTRY`
      : `SL -${activeStopPctLabel ?? ""}% (ENTRY)`
    : isEntryAnchored
    ? `SAFETY NET · SL ${slSign}${activeStopPctLabel ?? ""}% FROM ENTRY ($${activeStopPrice?.toFixed(2) ?? ""})`
    : `SAFETY NET · SL -${activeStopPctLabel ?? ""}% FROM ENTRY (EST $${activeStopPrice?.toFixed(2) ?? ""})`;
  const entryPillLabel =
    lockedEntryPrice !== null
      ? `${position ? "ENTRY" : "LAST ENTRY"} ${anchoredSide} $${lockedEntryPrice.toFixed(2)}`
      : "";

  const tpPillW = Math.max(
    isMobileViewport ? 114 : 238,
    Math.ceil(tpPillLabel.length * (isMobileViewport ? 6.1 : 6.4) + 14)
  );
  const tpPillX = compactMobile
    ? Math.max(marginLeft + 152, width - marginRight - tpPillW - 6)
    : marginLeft + 8;
  const tpPillY =
    tpBandY !== null
      ? Math.max(
          marginTop + 2,
          Math.min(marginTop + plotH - 19, isShortPosition ? tpBandY + 4 : tpBandY - 19)
        )
      : marginTop + 2;

  const slPillW = Math.max(
    isMobileViewport ? 118 : 254,
    Math.ceil(slPillLabel.length * (isMobileViewport ? 6.1 : 6.4) + 14)
  );
  const slPillX = Math.max(marginLeft + 8, width - marginRight - slPillW - 6);
  const slPillY =
    slBandY !== null
      ? Math.min(
          marginTop + plotH - 19,
          Math.max(marginTop + 2, isShortPosition ? slBandY - 19 : slBandY + 4)
        )
      : marginTop + plotH - 19;

  const entryPillW =
    lockedEntryPrice !== null
      ? Math.max(138, Math.ceil(entryPillLabel.length * 6.3 + 12))
      : 0;
  const entryPillX = marginLeft + 6;
  const entryPillY =
    entryRailY !== null
      ? Math.max(marginTop + 22, Math.min(marginTop + plotH - 22, entryRailY - 18))
      : 0;

  // Deterministic collision-free label placement with leader lines for BOTH event pins and racing markers (name + equity)
  type ChartCallout = {
    id: string;
    kind: "event" | "racing";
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

  const charScale = isMobileViewport ? 7.3 : 8.7;
  const pillH = isMobileViewport ? 21 : 24;
  const pillFontSize = isMobileViewport ? 10.5 : 12.2;

  const fixedObstacles: Array<{ boxX: number; boxY: number; boxW: number; boxH: number }> = [];
  if (compactMobile && onToggleZoomMode) {
    fixedObstacles.push({ boxX: marginLeft, boxY: marginTop, boxW: 148, boxH: 34 });
  }
  if (activeTargetPrice !== null && tpBandY !== null) {
    fixedObstacles.push({ boxX: tpPillX, boxY: tpPillY, boxW: tpPillW, boxH: 18 });
  }
  if (activeStopPrice !== null && slBandY !== null) {
    fixedObstacles.push({ boxX: slPillX, boxY: slPillY, boxW: slPillW, boxH: 18 });
  } else {
    const noStopW = isMobileViewport ? 186 : 232;
    fixedObstacles.push({
      boxX: Math.max(marginLeft + 8, width - marginRight - (isMobileViewport ? 194 : 240)),
      boxY: marginTop + plotH - 22,
      boxW: noStopW,
      boxH: 19,
    });
  }
  if (lockedEntryPrice !== null && entryRailY !== null) {
    fixedObstacles.push({ boxX: entryPillX, boxY: entryPillY, boxW: entryPillW, boxH: 18 });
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
    const eqTag = station ? ` ${formatCompactEquity(station.simulatedEquity)}` : "";
    const label = isLiq
      ? `${ev.shortLabel}${eqTag} LIQ!`
      : `${ev.shortLabel}${eqTag} ${ev.badge}`;
    const boxW = Math.max(
      isMobileViewport ? 96 : 112,
      Math.min(isMobileViewport ? 156 : 196, Math.ceil(label.length * charScale + 16))
    );
    const desiredY = isLiq ? ey - 40 : ey + 16;
    const evCrystalColor = resolveRivalCrystalColor(ev.characterId, ev.accentColor);
    chartCallouts.push({
      id: ev.id,
      kind: "event",
      anchorX: ex,
      anchorY: ey,
      boxX: Math.min(Math.max(marginLeft + 4, ex - boxW / 2), width - marginRight - boxW - 4),
      boxY: Math.min(Math.max(marginTop + 4, desiredY), marginTop + plotH - pillH - 4),
      boxW,
      boxH: pillH,
      label,
      accentColor: evCrystalColor,
      bgFill: isLiq ? "#4c0519" : "#071426",
      textFill: isLiq ? "#ffe4e6" : evCrystalColor,
      isLiq,
    });
  }

  const racingOffsets: Record<string, { dx: number; dy: number }> = {
    "char-aegis": { dx: 14, dy: -40 },
    "char-diamond": { dx: 14, dy: 16 },
    "char-paper": { dx: isMobileViewport ? -104 : -136, dy: 18 },
    "char-fomo": { dx: isMobileViewport ? -104 : -136, dy: -40 },
  };

  for (const ch of characters) {
    if (
      ch.isLiquidated ||
      ch.status === "PANIC_OUT" ||
      ch.status === "PROFIT_TAKEN"
    ) {
      continue;
    }
    const cx = toClampedX(ch.markerTick);
    const cy = Math.max(marginTop + 10, Math.min(marginTop + plotH - 10, toY(ch.markerPrice)));
    const off = racingOffsets[ch.id] ?? { dx: 14, dy: -28 };
    const label = `${ch.shortLabel} ${formatCompactEquity(ch.simulatedEquity)}`;
    const boxW = Math.max(
      isMobileViewport ? 88 : 106,
      Math.min(isMobileViewport ? 128 : 154, Math.ceil(label.length * charScale + 15))
    );
    const boxX = Math.min(
      Math.max(marginLeft + 4, cx + off.dx),
      width - marginRight - boxW - 4
    );
    const boxY = Math.min(
      Math.max(marginTop + 4, cy + off.dy),
      marginTop + plotH - pillH - 4
    );
    const chCrystalColor = resolveRivalCrystalColor(ch.id, ch.accentColor);
    chartCallouts.push({
      id: `race-${ch.id}`,
      kind: "racing",
      anchorX: cx,
      anchorY: cy,
      boxX,
      boxY,
      boxW,
      boxH: pillH,
      label,
      accentColor: chCrystalColor,
      bgFill: "rgba(4, 10, 20, 0.94)",
      textFill: chCrystalColor,
      isLiq: false,
    });
  }

  // Player racing beacon tag with live equity
  if (typeof humanEquity === "number" && safeTick > 0) {
    const ux = toClampedX(currentBar.tick);
    const uy = Math.max(marginTop + 10, Math.min(marginTop + plotH - 10, toY(currentBar.close)));
    const label = `YOU ${formatCompactEquity(humanEquity)}`;
    const boxW = Math.max(isMobileViewport ? 84 : 102, Math.ceil(label.length * charScale + 16));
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
      anchorX: ux,
      anchorY: uy,
      boxX,
      boxY,
      boxW,
      boxH: pillH,
      label,
      accentColor: "#ffffff",
      bgFill: "rgba(6, 28, 38, 0.96)",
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

  // Right-axis TP/SL tag Y positions de-conflicted against each other
  const tpAxisTagY =
    tpBandY !== null ? Math.max(marginTop + 10, Math.min(marginTop + plotH - 10, tpBandY)) : null;
  let slAxisTagY =
    slBandY !== null ? Math.max(marginTop + 10, Math.min(marginTop + plotH - 10, slBandY)) : null;
  if (tpAxisTagY !== null && slAxisTagY !== null && Math.abs(tpAxisTagY - slAxisTagY) < 21) {
    slAxisTagY =
      slAxisTagY >= tpAxisTagY
        ? Math.min(marginTop + plotH - 10, tpAxisTagY + 21)
        : Math.max(marginTop + 10, tpAxisTagY - 21);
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

  return (
    <div className="space-y-1.5">
      {/* Header Row: Hidden on mobile during live mission (unified top strip shows symbol + price), single crisp bar on lg+ */}
      <div
        className={`relative z-[4] ${
          compactMobile ? "hidden lg:flex lg:pb-1" : "flex pb-1.5"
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

      {/* Live Plain-English Concept & Character Lesson Callout Bar (strict crystal cut, zero amber) */}
      <div
        key={`callout-${calloutKey}`}
        className={`relative z-[4] arena-feed-pop sb-crystal-cut px-2.5 py-1.5 lg:px-3 flex items-center justify-between gap-2 text-[11.5px] sm:text-xs transition-colors duration-300 ${
          flashEvent === "LIQUIDATION" ||
          flashEvent === "STOP_LOSS" ||
          flashEvent === "TAKE_PROFIT_RECKLESS" ||
          (!showConceptCallout &&
            (latestCharEvent?.type === "LIQUIDATED" || latestCharEvent?.type === "PANIC_SELL")) ||
          (showConceptCallout &&
            (latestConceptEvent?.tone === "rose" || latestConceptEvent?.tone === "amber"))
            ? "sb-crystal-cut--crimson text-rose-100"
            : flashEvent === "TAKE_PROFIT" ||
              (showConceptCallout && latestConceptEvent?.tone === "emerald")
            ? "sb-crystal-cut--emerald text-emerald-50"
            : !showConceptCallout &&
              (latestCharEvent?.type === "TAKE_PROFIT" || latestCharEvent?.type === "HOLD")
            ? "sb-crystal-cut--cyan text-cyan-50"
            : "sb-crystal-cut--sapphire text-slate-100"
        }`}
        data-testid="chart-lesson-callout"
      >
        {flashEvent === "STOP_LOSS" ? (
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="sb-crystal-gem-pill font-mono text-[9.5px] font-extrabold uppercase tracking-wider px-2 py-0.5 shrink-0 bg-rose-500/25 text-rose-200 border border-rose-400/70">
              STOP HIT
            </span>
            <span className="font-semibold text-white leading-tight line-clamp-2 sm:truncate">
              Safety net closed your trade early — account saved from deeper loss.
            </span>
          </div>
        ) : flashEvent === "TAKE_PROFIT" ? (
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="sb-crystal-gem-pill font-mono text-[9.5px] font-extrabold uppercase tracking-wider px-2 py-0.5 shrink-0 bg-emerald-500/25 text-emerald-200 border border-emerald-400/70">
              GOAL HIT
            </span>
            <span className="font-semibold text-white leading-tight line-clamp-2 sm:truncate">
              Take Profit filled on plan — green burst locked your gain!
            </span>
          </div>
        ) : flashEvent === "TAKE_PROFIT_RECKLESS" ? (
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="sb-crystal-gem-pill font-mono text-[9.5px] font-extrabold uppercase tracking-wider px-2 py-0.5 shrink-0 bg-rose-500/25 text-rose-200 border border-rose-400/75">
              LUCKY TP · CAP ACTIVE
            </span>
            <span className="font-semibold text-rose-50 leading-tight line-clamp-2 sm:truncate">
              Lucky TP hit without a safety net or oversized bet — Discipline Cap active.
            </span>
          </div>
        ) : showConceptCallout && latestConceptEvent ? (
          <>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="sb-crystal-gem-pill font-mono text-[9.5px] font-extrabold uppercase tracking-wider px-2 py-0.5 shrink-0 bg-cyan-500/20 text-[#00f5d4] border border-[#00f5d4]/55">
                {latestConceptEvent.conceptName}
              </span>
              <span className="font-semibold text-white leading-tight line-clamp-2 sm:truncate">
                {latestConceptEvent.lesson}
              </span>
            </div>
            <span className="font-mono text-[10.5px] tabular-nums text-slate-300 shrink-0 hidden sm:inline">
              {latestConceptEvent.timeLabel} · ${latestConceptEvent.price.toFixed(2)}
            </span>
          </>
        ) : latestCharEvent ? (
          <>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span
                className="sb-crystal-gem-pill font-mono text-[9.5px] font-extrabold uppercase tracking-wider px-2 py-0.5 shrink-0"
                style={{
                  backgroundColor: `${latestCharCrystalColor}26`,
                  color: latestCharCrystalColor,
                  border: `1px solid ${latestCharCrystalColor}66`,
                }}
              >
                {latestCharEvent.characterName}
              </span>
              <span className="font-semibold text-white leading-tight line-clamp-2 sm:truncate">
                {latestCharEvent.lesson}
              </span>
            </div>
            <span className="font-mono text-[10.5px] tabular-nums text-slate-300 shrink-0 hidden sm:inline">
              {latestCharEvent.timeLabel} · ${latestCharEvent.price.toFixed(2)}
            </span>
          </>
        ) : (
          <div className="flex items-center gap-1.5 text-slate-200 min-w-0">
            <span className="font-mono text-[9.5px] font-bold uppercase tracking-wider text-[#00f5d4] shrink-0">
              {scenario.conceptName}
            </span>
            <span className="leading-tight line-clamp-2 sm:truncate">{scenario.conceptPlainSummary}</span>
          </div>
        )}
      </div>

      {/* HERO Crystal SVG Chart Surface (282-296px phone, 344-348px desktop, live 28s follow camera + bold TP/SL bands) */}
      <div
        className={`sb-crystal-cut sb-crystal-cut--diamond relative w-full overflow-hidden transition-colors duration-300 ${regimeVis.frameClass} ${flashClass}`}
        data-testid="arena-chart-surface"
        data-zoom-mode={zoomMode}
      >
        {/* Mobile Live Compact Zoom Toggle Overlay (1 tap between Live 28s Zoom and Full 90s without costing vertical height) */}
        {compactMobile && onToggleZoomMode && (
          <button
            type="button"
            onClick={onToggleZoomMode}
            data-testid="mobile-chart-zoom-toggle"
            aria-pressed={!isFollowZoom}
            className={`lg:hidden absolute top-1.5 left-1.5 z-[4] sb-hologlass-btn ${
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

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className={`block w-full ${
            compactTuneOpen ? "h-[168px]" : "h-[282px]"
          } sm:h-[296px] lg:h-[344px] xl:h-[344px]`}
          role="img"
          aria-label={`Simulated Solo Ops price chart for ${scenario.symbol} with live character markers`}
        >
          <defs>
            <linearGradient id="sbArenaPriceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={regimeVis.fillTop} stopOpacity="0.28" />
              <stop offset="68%" stopColor="#2563eb" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#030711" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="sbArenaTpBandGrad" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="#10b981"
                stopOpacity={isShortPosition ? (position ? "0.32" : "0.18") : position ? "0.14" : "0.08"}
              />
              <stop
                offset="100%"
                stopColor="#10b981"
                stopOpacity={isShortPosition ? (position ? "0.12" : "0.06") : position ? "0.32" : "0.18"}
              />
            </linearGradient>
            <linearGradient id="sbArenaSlBandGrad" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="#f43f5e"
                stopOpacity={isShortPosition ? (position ? "0.14" : "0.08") : position ? "0.32" : "0.19"}
              />
              <stop
                offset="100%"
                stopColor="#f43f5e"
                stopOpacity={isShortPosition ? (position ? "0.32" : "0.19") : position ? "0.12" : "0.07"}
              />
            </linearGradient>
          </defs>

          {/* Horizontal Price Grid (right-axis numbers suppressed when covered by TP/SL axis tags) */}
          {gridLevels.map((lvl, idx) => {
            const overlapsAxisTag =
              (tpAxisTagY !== null && Math.abs(lvl.y - tpAxisTagY) < 13) ||
              (slAxisTagY !== null && Math.abs(lvl.y - slAxisTagY) < 13);
            return (
              <g key={idx}>
                <line
                  x1={marginLeft}
                  x2={width - marginRight}
                  y1={lvl.y}
                  y2={lvl.y}
                  stroke="rgba(148, 163, 184, 0.13)"
                  strokeWidth="1"
                />
                {!overlapsAxisTag && (
                  <text
                    x={width - marginRight + 6}
                    y={lvl.y + 4}
                    fill="#9ec0d6"
                    fontSize={isMobileViewport ? "11" : "12"}
                    fontFamily="monospace"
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
                stroke="rgba(148, 163, 184, 0.09)"
                strokeDasharray="2 4"
              />
              <text
                x={toX(t)}
                y={height - 6}
                textAnchor={idx === 0 ? "start" : idx === timeTicks.length - 1 ? "end" : "middle"}
                fill="#89a8c0"
                fontSize={isMobileViewport ? "10.5" : "11.5"}
                fontFamily="monospace"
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
                strokeWidth={isEntryAnchored ? "2.6" : "2"}
                strokeDasharray={isEntryAnchored ? "7 4" : "5 4"}
                strokeOpacity={isEntryAnchored ? "1" : "0.85"}
              />
              <rect
                x={tpPillX}
                y={tpPillY}
                width={tpPillW}
                height={17}
                rx={4}
                fill="rgba(4, 38, 30, 0.96)"
                stroke="#10b981"
                strokeWidth="1.15"
              />
              <text
                x={tpPillX + 6}
                y={tpPillY + 12}
                fill="#d1fae5"
                fontSize={isMobileViewport ? "9.5" : "10"}
                fontFamily="monospace"
                fontWeight="800"
              >
                {tpPillLabel}
              </text>
              <rect
                x={width - marginRight + 2}
                y={tpAxisTagY - 9.5}
                width={marginRight - 4}
                height={19}
                rx={3}
                fill="#042c24"
                stroke="#10b981"
                strokeWidth="1.1"
              />
              <text
                x={width - marginRight + 5}
                y={tpAxisTagY + 3.5}
                fill="#a7f3d0"
                fontSize={isMobileViewport ? "9" : "9.5"}
                fontFamily="monospace"
                fontWeight="bold"
              >
                TP {activeTargetPrice.toFixed(1)}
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
                strokeWidth={isEntryAnchored ? "2.6" : "2"}
                strokeDasharray={isEntryAnchored ? "7 4" : "5 4"}
                strokeOpacity={isEntryAnchored ? "1" : "0.85"}
              />
              <rect
                x={slPillX}
                y={slPillY}
                width={slPillW}
                height={17}
                rx={4}
                fill="rgba(45, 7, 18, 0.96)"
                stroke="#f43f5e"
                strokeWidth="1.15"
              />
              <text
                x={slPillX + 6}
                y={slPillY + 12}
                fill="#ffe4e6"
                fontSize={isMobileViewport ? "9.5" : "10"}
                fontFamily="monospace"
                fontWeight="800"
              >
                {slPillLabel}
              </text>
              <rect
                x={width - marginRight + 2}
                y={slAxisTagY - 9.5}
                width={marginRight - 4}
                height={19}
                rx={3}
                fill="#2b0a14"
                stroke="#f43f5e"
                strokeWidth="1.1"
              />
              <text
                x={width - marginRight + 5}
                y={slAxisTagY + 3.5}
                fill="#fda4af"
                fontSize={isMobileViewport ? "9" : "9.5"}
                fontFamily="monospace"
                fontWeight="bold"
              >
                SL {activeStopPrice.toFixed(1)}
              </text>
            </g>
          ) : (
            <g data-testid="chart-no-safety-net">
              <rect
                x={Math.max(marginLeft + 8, width - marginRight - (isMobileViewport ? 194 : 240))}
                y={marginTop + plotH - 22}
                width={isMobileViewport ? 186 : 232}
                height={18}
                rx={4}
                fill="rgba(45, 7, 18, 0.94)"
                stroke="#f43f5e"
                strokeWidth="1.1"
              />
              <text
                x={Math.max(marginLeft + 15, width - marginRight - (isMobileViewport ? 187 : 233))}
                y={marginTop + plotH - 10}
                fill="#ffe4e6"
                fontSize={isMobileViewport ? "9" : "10"}
                fontFamily="monospace"
                fontWeight="bold"
              >
                ⚠ NO SAFETY NET · STOP LOSS OFF
              </text>
            </g>
          )}

          {/* Shaded crystal area under elapsed price */}
          {areaPath && <path d={areaPath} fill="url(#sbArenaPriceFill)" />}

          {/* Bold Chunky Candlesticks for active window */}
          {activeBars.map((b) => {
            const cx = toX(b.tick);
            const isUp = b.close >= b.open;
            const yHigh = toY(b.high);
            const yLow = toY(b.low);
            const yOpen = toY(b.open);
            const yClose = toY(b.close);
            const bodyTop = Math.min(yOpen, yClose);
            const bodyH = Math.max(2.6, Math.abs(yClose - yOpen));
            const color = isUp ? "#00f5d4" : "#f43f5e";
            return (
              <g key={b.tick} opacity={b.tick === safeTick ? 1 : 0.85}>
                <line
                  x1={cx}
                  x2={cx}
                  y1={yHigh}
                  y2={yLow}
                  stroke={color}
                  strokeWidth={isFollowZoom ? "1.9" : "1.3"}
                />
                <rect
                  x={cx - candleWidth / 2}
                  y={bodyTop}
                  width={candleWidth}
                  height={bodyH}
                  fill={color}
                  rx="1.2"
                />
              </g>
            );
          })}

          {/* EMA Sapphire Line */}
          {activeBars.length > 1 && (
            <polyline
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.6"
              strokeOpacity="0.72"
              points={emaLinePoints}
            />
          )}

          {/* Crisp Price Line colored by volatility regime */}
          {activeBars.length > 1 && (
            <polyline
              fill="none"
              stroke={regimeVis.lineColor}
              strokeWidth={isFollowZoom ? "2.8" : "2.2"}
              points={priceLinePoints}
            />
          )}

          {/* Locked Entry Reference Rail (persists during open trade AND post-exit / debrief) */}
          {lockedEntryPrice !== null && entryRailY !== null && (
            <g data-testid="chart-entry-rail">
              <line
                x1={marginLeft}
                x2={width - marginRight}
                y1={entryRailY}
                y2={entryRailY}
                stroke="#ffffff"
                strokeWidth="1.5"
                strokeDasharray="4 3"
                strokeOpacity={position ? "0.95" : "0.75"}
              />
              <rect
                x={entryPillX}
                y={entryPillY}
                width={entryPillW}
                height={17}
                rx={3}
                fill="rgba(7, 14, 27, 0.96)"
                stroke="rgba(255,255,255,0.65)"
                strokeWidth="0.95"
              />
              <text
                x={entryPillX + 6}
                y={entryPillY + 11.5}
                fill="#ffffff"
                fontSize="9.5"
                fontFamily="monospace"
                fontWeight="bold"
              >
                {entryPillLabel}
              </text>
            </g>
          )}

          {/* Collision-Resolved Character Event Pins & Racing Badges with Leader Lines */}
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
                  strokeWidth="1.4"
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
                    r="5"
                    fill={c.accentColor}
                    stroke="#030711"
                    strokeWidth="1.5"
                    className="arena-racer-node"
                  />
                )}

                <rect
                  x={c.boxX}
                  y={c.boxY}
                  width={c.boxW}
                  height={c.boxH}
                  rx={4}
                  fill={c.bgFill}
                  stroke={c.accentColor}
                  strokeWidth="1.5"
                />
                <text
                  x={boxCenterX}
                  y={c.boxY + (isMobileViewport ? 14 : 16)}
                  textAnchor="middle"
                  fill={c.textFill}
                  fontSize={pillFontSize}
                  fontFamily="monospace"
                  fontWeight="bold"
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

          {/* Live Current Tick Beacon */}
          <circle
            key={`beacon-${safeTick}`}
            cx={toX(currentBar.tick)}
            cy={toY(currentBar.close)}
            r="9.5"
            fill={`${regimeVis.lineColor}44`}
            className={isRunning ? "arena-tick-pulse" : ""}
          />
          <circle
            cx={toX(currentBar.tick)}
            cy={toY(currentBar.close)}
            r="4.6"
            fill="#ffffff"
            stroke={regimeVis.lineColor}
            strokeWidth="2.2"
          />
        </svg>
      </div>

      {/* Clean Legend Footer (strict cyan/crimson palette — zero amber; full bot names unclipped) */}
      <div
        className={`relative z-[4] ${
          compactMobile ? "hidden lg:flex" : "flex"
        } flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400`}
      >
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          <span className="inline-flex items-center gap-1.5 text-[#00f5d4] whitespace-nowrap">
            <span className="inline-block h-2 w-2 rounded-full bg-[#00f5d4]" />
            Aegis
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-300 whitespace-nowrap">
            <span className="inline-block h-2 w-2 rounded-full bg-[#38bdf8]" />
            Diamond Hands
          </span>
          <span className="inline-flex items-center gap-1.5 text-cyan-200 whitespace-nowrap">
            <span className="inline-block h-2 w-2 rounded-full bg-[#67e8f9]" />
            Paper Hands
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-400 whitespace-nowrap">
            <span className="inline-block h-2 w-2 rounded-full bg-[#f43f5e]" />
            FOMO
          </span>
        </div>
        <span className="text-[10.5px] text-slate-400">
          SIMULATION · Paper Money Only · Not Live Data
        </span>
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
