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
}

const EXPLOSION_SHARDS: ReadonlyArray<{ sx: string; sy: string; color: string }> = [
  { sx: "28px", sy: "0px", color: "#fb7185" },
  { sx: "20px", sy: "-20px", color: "#fda4af" },
  { sx: "0px", sy: "-28px", color: "#f43f5e" },
  { sx: "-20px", sy: "-20px", color: "#fbbf24" },
  { sx: "-28px", sy: "0px", color: "#fb7185" },
  { sx: "-20px", sy: "20px", color: "#fda4af" },
  { sx: "0px", sy: "28px", color: "#f43f5e" },
  { sx: "20px", sy: "20px", color: "#fbbf24" },
];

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
        lineColor: "#f59e0b",
        fillTop: "#f59e0b",
        labelClass: "text-amber-300",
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
}) => {
  const safeTick = Math.max(0, Math.min(tick, scenario.bars.length - 1));
  const visibleCount = Math.max(18, Math.min(safeTick + 1, scenario.bars.length));
  const visibleBars = scenario.bars.slice(0, visibleCount);
  const currentBar = scenario.bars[safeTick];
  const prevBar = scenario.bars[Math.max(0, safeTick - 1)];
  const sessionDeltaPct =
    ((currentBar.close - scenario.basePrice) / scenario.basePrice) * 100;
  const barDeltaPct =
    prevBar.close > 0 ? ((currentBar.close - prevBar.close) / prevBar.close) * 100 : 0;

  const regimeVis = getRegimeVisuals(currentBar.regime);

  // Compute chart price bounds including any active SL/TP rails
  let minPrice = Infinity;
  let maxPrice = -Infinity;
  for (const b of visibleBars) {
    if (b.low < minPrice) minPrice = b.low;
    if (b.high > maxPrice) maxPrice = b.high;
  }

  const activeStopPrice =
    position?.stopPrice ??
    (previewStopLossPct !== null
      ? Number((currentBar.close * (1 - previewStopLossPct / 100)).toFixed(2))
      : null);
  const activeTargetPrice =
    position?.takeProfitPrice ??
    (previewTakeProfitPct !== null
      ? Number((currentBar.close * (1 + previewTakeProfitPct / 100)).toFixed(2))
      : null);

  if (position) {
    minPrice = Math.min(minPrice, position.entryPrice);
    maxPrice = Math.max(maxPrice, position.entryPrice);
    if (position.stopPrice !== null) {
      minPrice = Math.min(minPrice, position.stopPrice);
      maxPrice = Math.max(maxPrice, position.stopPrice);
    }
    if (position.takeProfitPrice !== null) {
      minPrice = Math.min(minPrice, position.takeProfitPrice);
      maxPrice = Math.max(maxPrice, position.takeProfitPrice);
    }
  } else {
    if (activeStopPrice !== null) minPrice = Math.min(minPrice, activeStopPrice);
    if (activeTargetPrice !== null) maxPrice = Math.max(maxPrice, activeTargetPrice);
  }

  const rawRange = Math.max(maxPrice - minPrice, currentBar.close * 0.016);
  const padY = rawRange * 0.16;
  const yMin = minPrice - padY;
  const yMax = maxPrice + padY;

  const width = 760;
  const height = 310;
  const marginLeft = 14;
  const marginRight = 76;
  const marginTop = 26;
  const marginBottom = 26;
  const plotW = width - marginLeft - marginRight;
  const plotH = height - marginTop - marginBottom;

  const totalSlots = Math.max(scenario.bars.length - 1, 1);
  const toX = (t: number) => marginLeft + (t / totalSlots) * plotW;
  const toY = (price: number) =>
    marginTop + ((yMax - price) / Math.max(yMax - yMin, 0.01)) * plotH;

  const activeBars = scenario.bars.slice(0, safeTick + 1);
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

  const gridLevels = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const price = yMax - ratio * (yMax - yMin);
    return { y: marginTop + ratio * plotH, price };
  });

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

  const latestTrade = trades.length > 0 ? trades[trades.length - 1] : null;
  const characterById = new Map(characters.map((c) => [c.id, c]));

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

  const chartCallouts: ChartCallout[] = [];
  const pinEvents = triggeredEvents.filter(
    (ev) =>
      ev.type === "LIQUIDATED" ||
      ev.type === "PANIC_SELL" ||
      ev.type === "TAKE_PROFIT" ||
      (ev.characterId === "char-aegis" && ev.type === "ENTRY")
  );

  for (const ev of pinEvents) {
    const ex = toX(ev.tick);
    const ey = toY(ev.price);
    const isLiq = ev.type === "LIQUIDATED";
    const station = characterById.get(ev.characterId);
    const eqTag = station ? ` ${formatCompactEquity(station.simulatedEquity)}` : "";
    const label = isLiq
      ? `${ev.shortLabel}${eqTag} LIQ!`
      : `${ev.shortLabel}${eqTag} ${ev.badge}`;
    const boxW = Math.max(112, Math.min(196, Math.ceil(label.length * 8.9 + 20)));
    const boxH = 24;
    const desiredY = isLiq ? ey - 44 : ey + 18;
    chartCallouts.push({
      id: ev.id,
      kind: "event",
      anchorX: ex,
      anchorY: ey,
      boxX: Math.min(Math.max(marginLeft + 4, ex - boxW / 2), width - marginRight - boxW - 4),
      boxY: Math.min(Math.max(marginTop + 4, desiredY), marginTop + plotH - boxH - 4),
      boxW,
      boxH,
      label,
      accentColor: ev.accentColor,
      bgFill: isLiq ? "#4c0519" : "#071426",
      textFill: isLiq ? "#ffe4e6" : ev.accentColor,
      isLiq,
    });
  }

  const racingOffsets: Record<string, { dx: number; dy: number }> = {
    "char-aegis": { dx: 18, dy: -42 },
    "char-diamond": { dx: 18, dy: 16 },
    "char-paper": { dx: -140, dy: 18 },
    "char-fomo": { dx: -140, dy: -42 },
  };

  for (const ch of characters) {
    if (
      ch.isLiquidated ||
      ch.status === "PANIC_OUT" ||
      ch.status === "PROFIT_TAKEN"
    ) {
      continue;
    }
    const cx = toX(ch.markerTick);
    const cy = toY(ch.markerPrice);
    const off = racingOffsets[ch.id] ?? { dx: 16, dy: -28 };
    const label = `${ch.shortLabel} ${formatCompactEquity(ch.simulatedEquity)}`;
    const boxW = Math.max(108, Math.min(156, Math.ceil(label.length * 8.8 + 18)));
    const boxH = 24;
    const boxX = Math.min(
      Math.max(marginLeft + 4, cx + off.dx),
      width - marginRight - boxW - 4
    );
    const boxY = Math.min(
      Math.max(marginTop + 4, cy + off.dy),
      marginTop + plotH - boxH - 4
    );
    chartCallouts.push({
      id: `race-${ch.id}`,
      kind: "racing",
      anchorX: cx,
      anchorY: cy,
      boxX,
      boxY,
      boxW,
      boxH,
      label,
      accentColor: ch.accentColor,
      bgFill: "rgba(4, 10, 20, 0.94)",
      textFill: ch.accentColor,
      isLiq: false,
    });
  }

  // Player racing beacon tag with live equity
  if (typeof humanEquity === "number" && safeTick > 0) {
    const ux = toX(currentBar.tick);
    const uy = toY(currentBar.close);
    const label = `YOU ${formatCompactEquity(humanEquity)}`;
    const boxW = Math.max(102, Math.ceil(label.length * 8.8 + 18));
    const boxH = 24;
    const boxX = Math.min(
      Math.max(marginLeft + 4, ux + 14),
      width - marginRight - boxW - 4
    );
    const boxY = Math.min(
      Math.max(marginTop + 4, uy - 12),
      marginTop + plotH - boxH - 4
    );
    chartCallouts.push({
      id: "race-human-you",
      kind: "racing",
      anchorX: ux,
      anchorY: uy,
      boxX,
      boxY,
      boxW,
      boxH,
      label,
      accentColor: "#ffffff",
      bgFill: "rgba(6, 28, 38, 0.96)",
      textFill: "#ffffff",
      isLiq: false,
    });
  }

  // Deterministic collision resolution pass (keeps pills crisp & non-overlapping with leader lines)
  const minY = marginTop + 4;
  const maxY = marginTop + plotH - 26;
  const minX = marginLeft + 4;
  const maxRightX = width - marginRight - 4;
  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < chartCallouts.length; i++) {
      for (let j = i + 1; j < chartCallouts.length; j++) {
        const a = chartCallouts[i];
        const b = chartCallouts[j];
        const overlapX =
          a.boxX < b.boxX + b.boxW + 6 && a.boxX + a.boxW + 6 > b.boxX;
        const overlapY =
          a.boxY < b.boxY + b.boxH + 5 && a.boxY + a.boxH + 5 > b.boxY;
        if (!overlapX || !overlapY) continue;

        const pushDownY = a.boxY + a.boxH + 6;
        const pushUpY = a.boxY - b.boxH - 6;
        if (pushDownY <= maxY) {
          b.boxY = pushDownY;
        } else if (pushUpY >= minY) {
          b.boxY = pushUpY;
        } else {
          const shiftRight = a.boxX + a.boxW + 8;
          const shiftLeft = a.boxX - b.boxW - 8;
          if (shiftRight + b.boxW <= maxRightX) {
            b.boxX = shiftRight;
          } else if (shiftLeft >= minX) {
            b.boxX = shiftLeft;
          }
        }
      }
    }
  }

  const flashClass =
    flashEvent === "STOP_LOSS"
      ? "arena-flash-sl"
      : flashEvent === "TAKE_PROFIT"
      ? "arena-flash-tp"
      : flashEvent === "TAKE_PROFIT_RECKLESS"
      ? "border-amber-400/90 shadow-[0_0_24px_-6px_rgba(245,158,11,0.65)]"
      : isFinalTenSeconds
      ? "arena-heartbeat-frame"
      : "";

  const calloutKey =
    flashEvent ??
    (showConceptCallout
      ? latestConceptEvent?.id
      : latestCharEvent?.id) ??
    "intro";

  return (
    <div className="space-y-1.5">
      {/* Header Row: Hidden on mobile during live mission (shown in unified mobile Equity+Price bar), always shown on lg+ & READY */}
      <div
        className={`${
          compactMobile ? "hidden lg:flex lg:pb-1.5" : "flex pb-2"
        } flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-cyan-400/15`}
      >
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[11px] font-mono font-bold uppercase tracking-[0.16em] text-[#00f5d4]">
            SIMULATION · {scenario.symbol}
          </span>
          <span
            key={`price-${safeTick}`}
            className={`${
              compactMobile ? "text-xl xl:text-2xl" : "text-2xl sm:text-3xl"
            } font-mono font-bold tabular-nums text-white tracking-tight inline-block ${
              isRunning ? "arena-tick-pulse" : ""
            }`}
          >
            ${currentBar.close.toFixed(2)}
          </span>
          <span
            className={`text-sm font-mono font-semibold tabular-nums ${
              sessionDeltaPct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
            }`}
          >
            {sessionDeltaPct >= 0 ? "+" : ""}
            {sessionDeltaPct.toFixed(2)}%
          </span>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            Tick {barDeltaPct >= 0 ? "+" : ""}
            {barDeltaPct.toFixed(2)}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-slate-300">
          <span className="px-2 py-0.5 rounded border border-cyan-400/35 bg-[#061826] text-[10.5px] font-bold uppercase tracking-wider text-[#00f5d4]">
            {scenario.conceptName}
          </span>
          <span className={`font-bold ${regimeVis.labelClass}`}>{regimeVis.tag}</span>
          <span className="text-slate-600">·</span>
          <span className="tabular-nums">{currentBar.timeLabel} / T+01:30</span>
        </div>
      </div>

      {/* Live Concept & Character Lesson Callout Bar (Pops on real simulation events, names concept in plain English) */}
      <div
        key={`callout-${calloutKey}`}
        className={`arena-feed-pop rounded-lg border px-2.5 py-1.5 lg:px-3 ${
          compactMobile ? "lg:py-1.5" : "lg:py-2"
        } flex items-center justify-between gap-2 text-[11.5px] sm:text-sm transition-colors duration-300 ${
          flashEvent === "LIQUIDATION" ||
          flashEvent === "STOP_LOSS" ||
          (!showConceptCallout && latestCharEvent?.type === "LIQUIDATED")
            ? "border-rose-500/80 bg-[#2a0912] text-rose-100"
            : flashEvent === "TAKE_PROFIT"
            ? "border-emerald-400/85 bg-[#042c24] text-emerald-50"
            : flashEvent === "TAKE_PROFIT_RECKLESS"
            ? "border-amber-400/85 bg-[#291906] text-amber-50"
            : showConceptCallout && latestConceptEvent?.tone === "rose"
            ? "border-rose-500/75 bg-[#290913] text-rose-100"
            : showConceptCallout && latestConceptEvent?.tone === "emerald"
            ? "border-emerald-400/65 bg-[#052620] text-emerald-50"
            : showConceptCallout && latestConceptEvent?.tone === "amber"
            ? "border-amber-400/65 bg-[#241707] text-amber-100"
            : !showConceptCallout && latestCharEvent?.type === "PANIC_SELL"
            ? "border-amber-400/60 bg-[#241707] text-amber-100"
            : !showConceptCallout &&
              (latestCharEvent?.type === "TAKE_PROFIT" || latestCharEvent?.type === "HOLD")
            ? "border-[#00f5d4]/50 bg-[#052026] text-cyan-50"
            : "border-sky-400/35 bg-[#061224] text-slate-100"
        }`}
        data-testid="chart-lesson-callout"
      >
        {flashEvent === "STOP_LOSS" ? (
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 bg-rose-500/30 text-rose-200 border border-rose-500/70">
              STOP HIT
            </span>
            <span
              className={`font-semibold text-white leading-snug ${
                compactMobile ? "truncate" : "truncate sm:whitespace-normal"
              }`}
            >
              Protective stop triggered — account saved from deeper loss.
            </span>
          </div>
        ) : flashEvent === "TAKE_PROFIT" ? (
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 bg-emerald-500/30 text-emerald-200 border border-emerald-400/70">
              TAKE PROFIT
            </span>
            <span
              className={`font-semibold text-white leading-snug ${
                compactMobile ? "truncate" : "truncate sm:whitespace-normal"
              }`}
            >
              Target filled on plan — green burst locked your gain!
            </span>
          </div>
        ) : flashEvent === "TAKE_PROFIT_RECKLESS" ? (
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 bg-amber-500/30 text-amber-200 border border-amber-400/75">
              LUCKY TP · CAP ACTIVE
            </span>
            <span
              className={`font-semibold text-amber-50 leading-snug ${
                compactMobile ? "truncate" : "truncate sm:whitespace-normal"
              }`}
            >
              Lucky TP hit without a stop or oversized bet — Discipline Cap active.
            </span>
          </div>
        ) : showConceptCallout && latestConceptEvent ? (
          <>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 bg-cyan-500/20 text-[#00f5d4] border border-[#00f5d4]/55">
                {latestConceptEvent.conceptName}
              </span>
              <span
                className={`font-semibold text-white leading-snug ${
                  compactMobile ? "truncate" : "truncate sm:whitespace-normal"
                }`}
              >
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
                className="font-mono text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0"
                style={{
                  backgroundColor: `${latestCharEvent.accentColor}26`,
                  color: latestCharEvent.accentColor,
                  border: `1px solid ${latestCharEvent.accentColor}66`,
                }}
              >
                {latestCharEvent.characterName}
              </span>
              <span
                className={`font-semibold text-white leading-snug ${
                  compactMobile ? "truncate" : "truncate sm:whitespace-normal"
                }`}
              >
                {latestCharEvent.lesson}
              </span>
            </div>
            <span className="font-mono text-[10.5px] tabular-nums text-slate-300 shrink-0 hidden sm:inline">
              {latestCharEvent.timeLabel} · ${latestCharEvent.price.toFixed(2)}
            </span>
          </>
        ) : (
          <div className="flex items-center gap-2 text-slate-200 min-w-0">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#00f5d4] shrink-0">
              {scenario.conceptName}
            </span>
            <span className={compactMobile ? "truncate" : "truncate sm:whitespace-normal"}>
              {scenario.conceptPlainSummary}
            </span>
          </div>
        )}
      </div>

      {/* Crystal SVG Chart Surface with Volatility Atmosphere & Event Flashes */}
      <div
        className={`relative w-full overflow-hidden rounded-lg border bg-[#030711]/95 transition-colors duration-300 ${regimeVis.frameClass} ${flashClass}`}
        data-testid="arena-chart-surface"
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className={`block w-full ${
            compactMobile
              ? "h-[148px] sm:h-[195px] lg:h-[158px] xl:h-[164px]"
              : "h-[215px] sm:h-[235px] lg:h-[230px] xl:h-[245px]"
          }`}
          role="img"
          aria-label={`Simulated Solo Ops price chart for ${scenario.symbol} with live character markers`}
        >
          <defs>
            <linearGradient id="sbArenaPriceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={regimeVis.fillTop} stopOpacity="0.24" />
              <stop offset="68%" stopColor="#2563eb" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#030711" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Horizontal Price Grid */}
          {gridLevels.map((lvl, idx) => (
            <g key={idx}>
              <line
                x1={marginLeft}
                x2={width - marginRight}
                y1={lvl.y}
                y2={lvl.y}
                stroke="rgba(148, 163, 184, 0.12)"
                strokeWidth="1"
              />
              <text
                x={width - marginRight + 8}
                y={lvl.y + 4}
                fill="#9ec0d6"
                fontSize="12"
                fontFamily="monospace"
              >
                {lvl.price.toFixed(2)}
              </text>
            </g>
          ))}

          {/* Time axis markers */}
          {[0, 30, 60, 90].map((t) => (
            <g key={t}>
              <line
                x1={toX(t)}
                x2={toX(t)}
                y1={marginTop}
                y2={marginTop + plotH}
                stroke="rgba(148, 163, 184, 0.08)"
                strokeDasharray="2 4"
              />
              <text
                x={toX(t)}
                y={height - 7}
                textAnchor={t === 0 ? "start" : t === 90 ? "end" : "middle"}
                fill="#89a8c0"
                fontSize="11.5"
                fontFamily="monospace"
              >
                {t === 0 ? "00s" : `${t}s`}
              </text>
            </g>
          ))}

          {/* Shaded crystal area under elapsed price */}
          {areaPath && <path d={areaPath} fill="url(#sbArenaPriceFill)" />}

          {/* Candlesticks for elapsed bars */}
          {activeBars.map((b) => {
            const cx = toX(b.tick);
            const isUp = b.close >= b.open;
            const yHigh = toY(b.high);
            const yLow = toY(b.low);
            const yOpen = toY(b.open);
            const yClose = toY(b.close);
            const bodyTop = Math.min(yOpen, yClose);
            const bodyH = Math.max(1.8, Math.abs(yClose - yOpen));
            const color = isUp ? "#00f5d4" : "#f43f5e";
            return (
              <g key={b.tick} opacity={b.tick === safeTick ? 1 : 0.72}>
                <line
                  x1={cx}
                  x2={cx}
                  y1={yHigh}
                  y2={yLow}
                  stroke={color}
                  strokeWidth="1.2"
                />
                <rect
                  x={cx - 2.3}
                  y={bodyTop}
                  width={4.6}
                  height={bodyH}
                  fill={color}
                  rx="0.6"
                />
              </g>
            );
          })}

          {/* EMA Sapphire Line */}
          {activeBars.length > 1 && (
            <polyline
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.5"
              strokeOpacity="0.78"
              points={emaLinePoints}
            />
          )}

          {/* Crisp Price Line colored by volatility regime */}
          {activeBars.length > 1 && (
            <polyline
              fill="none"
              stroke={regimeVis.lineColor}
              strokeWidth="2.2"
              points={priceLinePoints}
            />
          )}

          {/* Armed / Active Take Profit Rail */}
          {activeTargetPrice !== null && (
            <g>
              <line
                x1={marginLeft}
                x2={width - marginRight}
                y1={toY(activeTargetPrice)}
                y2={toY(activeTargetPrice)}
                stroke="#00f5d4"
                strokeWidth={position ? "1.6" : "1.1"}
                strokeDasharray={position ? "6 4" : "3 5"}
                strokeOpacity={position ? "0.95" : "0.5"}
              />
              <rect
                x={width - marginRight + 3}
                y={toY(activeTargetPrice) - 9}
                width={70}
                height={18}
                rx={3}
                fill="#042622"
                stroke="#00f5d4"
                strokeWidth="0.8"
              />
              <text
                x={width - marginRight + 7}
                y={toY(activeTargetPrice) + 3.5}
                fill="#00f5d4"
                fontSize="9.5"
                fontFamily="monospace"
                fontWeight="bold"
              >
                TP {activeTargetPrice.toFixed(1)}
              </text>
            </g>
          )}

          {/* Armed / Active Stop Loss Rail */}
          {activeStopPrice !== null && (
            <g>
              <line
                x1={marginLeft}
                x2={width - marginRight}
                y1={toY(activeStopPrice)}
                y2={toY(activeStopPrice)}
                stroke="#f43f5e"
                strokeWidth={position ? "1.6" : "1.1"}
                strokeDasharray={position ? "6 4" : "3 5"}
                strokeOpacity={position ? "0.95" : "0.55"}
              />
              <rect
                x={width - marginRight + 3}
                y={toY(activeStopPrice) - 9}
                width={70}
                height={18}
                rx={3}
                fill="#2b0a14"
                stroke="#f43f5e"
                strokeWidth="0.8"
              />
              <text
                x={width - marginRight + 7}
                y={toY(activeStopPrice) + 3.5}
                fill="#fda4af"
                fontSize="9.5"
                fontFamily="monospace"
                fontWeight="bold"
              >
                SL {activeStopPrice.toFixed(1)}
              </text>
            </g>
          )}

          {/* Open Position Entry Rail */}
          {position && (
            <g>
              <line
                x1={marginLeft}
                x2={width - marginRight}
                y1={toY(position.entryPrice)}
                y2={toY(position.entryPrice)}
                stroke="#ffffff"
                strokeWidth="1.4"
                strokeDasharray="4 3"
              />
              <rect
                x={marginLeft + 6}
                y={toY(position.entryPrice) - 18}
                width={132}
                height={16}
                rx={2}
                fill="rgba(7, 14, 27, 0.92)"
                stroke="rgba(255,255,255,0.5)"
                strokeWidth="0.8"
              />
              <text
                x={marginLeft + 11}
                y={toY(position.entryPrice) - 7}
                fill="#ffffff"
                fontSize="9.5"
                fontFamily="monospace"
                fontWeight="bold"
              >
                YOU {position.side} ${position.entryPrice.toFixed(2)}
              </text>
            </g>
          )}

          {/* Collision-Resolved Character Event Pins & Racing Badges with Leader Lines */}
          {chartCallouts.map((c) => {
            const boxCenterX = c.boxX + c.boxW / 2;
            const boxEdgeY = c.boxY > c.anchorY ? c.boxY : c.boxY + c.boxH;
            return (
              <g key={c.id}>
                {/* Leader line from exact chart coordinate to collision-free pill */}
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

                {/* Anchor Marker on Price Line */}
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

                {/* Crisp High-Contrast Name + Equity Pill Label (readable at 390px phone & 1440px Tesla) */}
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
                  y={c.boxY + 16}
                  textAnchor="middle"
                  fill={c.textFill}
                  fontSize="12.5"
                  fontFamily="monospace"
                  fontWeight="bold"
                >
                  {c.label}
                </text>
              </g>
            );
          })}

          {/* Closed Human Trade Markers + Event-Driven SL / TP Chart Shock Rings */}
          {trades.map((tr) => {
            const isLatest = latestTrade?.id === tr.id;
            const exitX = toX(tr.exitTick);
            const exitY = toY(tr.exitPrice);
            return (
              <g key={tr.id}>
                <circle
                  cx={toX(tr.entryTick)}
                  cy={toY(tr.entryPrice)}
                  r="4"
                  fill={tr.side === "LONG" ? "#00f5d4" : "#f43f5e"}
                  stroke="#030711"
                  strokeWidth="1.2"
                />
                {isLatest && flashEvent === "TAKE_PROFIT" && tr.exitReason === "TAKE_PROFIT" && (
                  <circle
                    cx={exitX}
                    cy={exitY}
                    r="12"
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
                      r="12"
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth="2.8"
                      className="arena-tp-ring"
                    />
                  )}
                {isLatest && flashEvent === "STOP_LOSS" && tr.exitReason === "STOP_LOSS" && (
                  <circle
                    cx={exitX}
                    cy={exitY}
                    r="12"
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="2.6"
                    className="arena-explosion-ring"
                  />
                )}
                <circle
                  cx={exitX}
                  cy={exitY}
                  r="4.2"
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
            r="7.5"
            fill={`${regimeVis.lineColor}38`}
            className={isRunning ? "arena-tick-pulse" : ""}
          />
          <circle
            cx={toX(currentBar.tick)}
            cy={toY(currentBar.close)}
            r="3.8"
            fill="#ffffff"
            stroke={regimeVis.lineColor}
            strokeWidth="2"
          />
        </svg>
      </div>

      {/* Clean Legend Footer (hidden on mobile during live mission so Top-3 + Sticky Deck fit one 390px screen) */}
      <div
        className={`${
          compactMobile ? "hidden lg:flex" : "flex"
        } flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400`}
      >
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          <span className="inline-flex items-center gap-1.5 text-[#00f5d4]">
            <span className="inline-block h-2 w-2 rounded-full bg-[#00f5d4]" />
            Aegis
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-300">
            <span className="inline-block h-2 w-2 rounded-full bg-[#38bdf8]" />
            Diamond Hands
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <span className="inline-block h-2 w-2 rounded-full bg-[#f59e0b]" />
            Paper Hands
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-400">
            <span className="inline-block h-2 w-2 rounded-full bg-[#f43f5e]" />
            FOMO
          </span>
        </div>
        <span className="text-slate-500">
          SIMULATION · Synthetic Series · Not Live Data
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
