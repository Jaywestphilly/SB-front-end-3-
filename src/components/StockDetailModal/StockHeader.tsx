import React from "react";
import { StockTicker, TimeFrame, PricePoint } from "../../types";
import { formatQuoteDelayedLabel, getQuoteSessionInfo } from "../../utils/timeUtils";
import { useUserStore } from "../../stores/userStore";
import {
  X,
  Share2,
  TrendingUp,
  TrendingDown,
  Clock,
  Star,
} from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";
import { computeDeterministicSignal, getSBScoreColor } from "../../utils/signalCalculator";
import { formatChartTooltipDateEt } from "../../utils/chartFormatters";
import { CrystalFacetsOverlay } from "../ui/CrystalSlab";

function getCrystalScoreLozengeTone(score: number | null): {
  pillClass: string;
  dotClass: string;
  textClass: string;
} {
  if (score === null) {
    return {
      pillClass: "border-sky-300/45 bg-sky-500/15 text-sky-200",
      dotClass: "bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.8)]",
      textClass: "text-sky-100",
    };
  }
  if (score >= 75) {
    return {
      pillClass: "border-[#00ff9d]/55 bg-[#00ff9d]/16 text-[#c7ffe7]",
      dotClass: "bg-[#00ff9d] shadow-[0_0_8px_rgba(0,255,157,0.85)]",
      textClass: "text-[#00ff9d]",
    };
  }
  if (score >= 60) {
    return {
      pillClass: "border-[#00f5d4]/55 bg-[#00f5d4]/15 text-[#d9ffff]",
      dotClass: "bg-[#00f5d4] shadow-[0_0_8px_rgba(0,245,212,0.85)]",
      textClass: "text-[#00f5d4]",
    };
  }
  if (score >= 40) {
    return {
      pillClass: "border-sky-300/50 bg-sky-500/16 text-sky-100",
      dotClass: "bg-sky-300 shadow-[0_0_8px_rgba(56,189,248,0.8)]",
      textClass: "text-sky-200",
    };
  }
  return {
    pillClass: "border-rose-400/55 bg-rose-500/16 text-rose-200",
    dotClass: "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.85)]",
    textClass: "text-rose-300",
  };
}

export interface StockHeaderProps {
  stock: StockTicker;
  onClose: () => void;
  onShare: (stock: StockTicker) => void;
  timeframe: TimeFrame;
  hoverIndex: number | null;
  hoveredPoint: PricePoint | null;
  points: PricePoint[];
  stockBasePrice: number;
  sbScoreOverride?: number | null;
  chartLoading?: boolean;
  dossierUnavailable?: boolean;
}

export const StockHeader: React.FC<StockHeaderProps> = ({
  stock,
  onClose,
  onShare,
  timeframe,
  hoverIndex,
  hoveredPoint,
  points,
  stockBasePrice,
  sbScoreOverride,
  chartLoading = false,
  dossierUnavailable = false,
}) => {
  const { starredTickers, toggleStarredTicker } = useUserStore();
  const isStarred = starredTickers.includes(stock.symbol);

  const validPoints = points.filter(
    (p) => typeof p.price === "number" && Number.isFinite(p.price) && p.price > 0
  );
  const hasRangeSeries = validPoints.length >= 2;

  const isQuotePending =
    dossierUnavailable ||
    ((Boolean(stock.quotePending) || !stock.price || stock.price <= 0) &&
      !hasRangeSeries);
  const isHovered =
    hoverIndex !== null && !isQuotePending && Boolean(hoveredPoint && hoveredPoint.price > 0);

  const rangeStartPrice = hasRangeSeries ? validPoints[0].price : 0;
  const rangeEndPrice = hasRangeSeries ? validPoints[validPoints.length - 1].price : 0;

  const currentPrice = isHovered && hoveredPoint
    ? hoveredPoint.price
    : stock.price > 0
      ? stock.price
      : rangeEndPrice;

  const isMultiDayTimeframe = timeframe !== "1D";
  const hasActiveWindowDelta = !isMultiDayTimeframe || hasRangeSeries;

  const basePrice = isMultiDayTimeframe && hasRangeSeries
    ? rangeStartPrice
    : stockBasePrice || stock.price - stock.change;

  const activeEndPrice = isHovered
    ? currentPrice
    : isMultiDayTimeframe && hasRangeSeries
      ? rangeEndPrice
      : stock.price;

  const diff = isHovered || (isMultiDayTimeframe && hasRangeSeries)
    ? activeEndPrice - basePrice
    : stock.change;
  const diffPct = isHovered || (isMultiDayTimeframe && hasRangeSeries)
    ? basePrice > 0
      ? (diff / basePrice) * 100
      : 0
    : stock.changePercent;
  const isDiffPositive = diff >= 0;

  const quoteSession = getQuoteSessionInfo(stock.lastUpdatedIso, {
    symbol: stock.symbol,
  });

  const displayScore: number | null = isQuotePending
    ? null
    : typeof sbScoreOverride === "number" && Number.isFinite(sbScoreOverride)
      ? Math.max(0, Math.min(100, Math.round(sbScoreOverride)))
      : typeof stock.sbScore === "number" && Number.isFinite(stock.sbScore) && stock.sbScore >= 0
        ? Math.max(0, Math.min(100, Math.round(stock.sbScore)))
        : computeDeterministicSignal(stock).score;

  const sbStyle = getSBScoreColor(displayScore);
  const scoreTone = getCrystalScoreLozengeTone(displayScore);

  return (
    <>
      {/* Modal Top Header (Symbol, Name, Crystal Jewel Actions) */}
      <div className="flex items-center justify-between gap-3 p-3.5 sm:p-5 pb-3.5 border-b border-[#88eeff]/25 relative z-10 bg-gradient-to-b from-[#0a2640]/42 via-[#061c34]/36 to-[#041428]/32 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            aria-label={isStarred ? `Remove ${stock.symbol} from starred` : `Star ${stock.symbol}`}
            onClick={(e) => {
              e.stopPropagation();
              toggleStarredTicker(stock.symbol);
              triggerHaptic("light");
            }}
            className={`sb-crystal-slab ${
              isStarred ? "sb-crystal-slab--cyan" : "sb-crystal-slab--diamond"
            } group relative inline-flex items-center justify-center min-h-[48px] min-w-[48px] p-0 shrink-0 cursor-pointer`}
          >
            <CrystalFacetsOverlay variant="keycap" />
            <Star
              className={`relative z-10 w-5 h-5 transition-all duration-300 ${
                isStarred
                  ? "fill-[#00f5d4] text-[#00f5d4] drop-shadow-[0_0_8px_rgba(0,245,212,0.85)] scale-105"
                  : "text-cyan-100/80 group-hover:text-[#00f5d4]"
              }`}
            />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="relative flex h-2.5 w-2.5 shrink-0"
                title={
                  dossierUnavailable
                    ? "Ticker unavailable"
                    : isQuotePending
                      ? "Quote delayed"
                      : quoteSession.isTodayEt
                        ? "Live quote feed active"
                        : quoteSession.pricePrefix || "Prior close"
                }
              >
                <span
                  className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                    dossierUnavailable
                      ? "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.8)]"
                      : isQuotePending
                        ? "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]"
                        : "bg-[#00ff9d] shadow-[0_0_8px_rgba(0,255,157,0.85)]"
                  }`}
                />
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-none font-display drop-shadow-[0_2px_10px_rgba(0,245,212,0.22)]">
                {stock.symbol}
              </h2>
              {!isQuotePending && displayScore !== null ? (
                <div
                  className={`sb-crystal-gem-pill inline-flex items-center gap-1.5 px-2.5 py-0.5 border transition-all ${scoreTone.pillClass}`}
                  title={`Stock Bloc Rating: ${displayScore}/100 (${sbStyle.tier})`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${scoreTone.dotClass}`} />
                  <span className={`text-[10px] font-mono font-black tracking-tight ${scoreTone.textClass}`}>
                    SB {displayScore}
                  </span>
                </div>
              ) : dossierUnavailable ? (
                <div className="sb-crystal-gem-pill inline-flex items-center gap-1.5 px-2.5 py-0.5 border border-rose-400/50 bg-rose-500/15 text-rose-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                  <span className="text-[10px] font-mono font-bold tracking-wider">
                    Unavailable
                  </span>
                </div>
              ) : (
                <div className="sb-crystal-gem-pill inline-flex items-center gap-1.5 px-2.5 py-0.5 border border-sky-400/50 bg-sky-500/15 text-sky-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                  <span className="text-[10px] font-mono font-bold tracking-wider">
                    {isQuotePending ? "Quote delayed" : "Score unavailable"}
                  </span>
                </div>
              )}
            </div>
            <p className="text-xs sm:text-sm text-cyan-100/80 font-medium mt-1 truncate">
              {stock.name}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            aria-label={`Share ${stock.symbol}`}
            onClick={() => onShare(stock)}
            className="sb-crystal-slab sb-crystal-slab--cyan relative inline-flex items-center justify-center min-h-[48px] min-w-[48px] p-0 text-cyan-100 hover:text-white cursor-pointer"
          >
            <CrystalFacetsOverlay variant="keycap" />
            <Share2 className="relative z-10 w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <button
            type="button"
            aria-label="Close ticker dossier"
            onClick={onClose}
            className="sb-crystal-slab sb-crystal-slab--diamond relative inline-flex items-center justify-center min-h-[48px] min-w-[48px] p-0 text-cyan-100 hover:text-white cursor-pointer"
          >
            <CrystalFacetsOverlay variant="keycap" />
            <X className="relative z-10 w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </div>

      {/* Price & Quote Date Header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-3 px-4 sm:px-6 pt-4">
        <div>
          {dossierUnavailable ? (
            <>
              <div className="text-2xl sm:text-3xl font-bold tracking-tight font-mono text-rose-300">
                Ticker unavailable
              </div>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap text-xs font-mono text-slate-300">
                No verified live market quote or SEC filing identity was found for {stock.symbol}.
              </div>
            </>
          ) : isQuotePending ? (
            <>
              <div className="text-2xl sm:text-3xl font-bold tracking-tight font-mono text-sky-300">
                Quote delayed
              </div>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap text-xs font-mono text-cyan-200/80">
                <span className="text-slate-300">
                  {formatQuoteDelayedLabel(stock.lastUpdatedIso)}
                </span>
                {stock.symbol.toUpperCase() === "ANT" && (
                  <span className="text-slate-400">
                    · Nasdaq Debut Nov 19 · IPO $83.00 · First-Day Close $97.17 (+17.07%)
                  </span>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                {!isHovered && quoteSession.pricePrefix && (
                  <span className="text-sm sm:text-base font-mono font-bold text-cyan-300 tracking-tight">
                    {quoteSession.pricePrefix}
                  </span>
                )}
                <div className="text-3xl sm:text-4xl font-black tracking-tight font-mono tabular-nums-strict text-white">
                  $
                  {currentPrice.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
              </div>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                {hasActiveWindowDelta ? (
                  <span
                    data-testid="stock-header-delta"
                    className={`flex items-center font-bold text-sm font-mono tabular-nums-strict ${
                      isDiffPositive ? "text-[#00ff9d]" : "text-rose-400"
                    }`}
                  >
                    {isDiffPositive ? (
                      <TrendingUp className="w-4 h-4 mr-1" />
                    ) : (
                      <TrendingDown className="w-4 h-4 mr-1" />
                    )}
                    {isDiffPositive ? "+" : "-"}${Math.abs(diff).toFixed(2)} (
                    {isDiffPositive ? "+" : ""}
                    {diffPct.toFixed(2)}%)
                  </span>
                ) : (
                  <span
                    data-testid="stock-header-delta"
                    className="text-xs font-mono text-slate-400"
                  >
                    {chartLoading ? `Loading ${timeframe} change…` : `${timeframe} series unavailable`}
                  </span>
                )}
                <span
                  data-testid="stock-header-timeframe-label"
                  className="text-xs text-slate-300 font-mono"
                >
                  {isHovered
                    ? ""
                    : timeframe === "1D"
                      ? quoteSession.changePeriodLabel
                      : `Past ${timeframe}`}
                </span>
                {isHovered && hoveredPoint && (
                  <span className="sb-crystal-gem-pill text-xs text-[#c7ffff] font-mono bg-[#082840]/52 px-2.5 py-0.5 border border-[#00f5d4]/45">
                    {formatChartTooltipDateEt(hoveredPoint, timeframe)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 text-[11px] font-mono text-cyan-100/70">
                <Clock className="w-3 h-3 text-cyan-300/80 shrink-0" />
                <span>
                  {quoteSession.asOfEt
                    ? `As of ${quoteSession.asOfEt}`
                    : "Quote time unavailable"}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Sector / Category Tags */}
        {stock.tags && stock.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 sm:justify-end max-w-[300px]">
            {stock.tags.slice(0, 4).map((tag, idx) => (
              <span
                key={idx}
                className="sb-crystal-gem-pill text-[10px] font-mono font-semibold uppercase tracking-wider px-2.5 py-0.5 bg-[#08263e]/46 border border-[#88eeff]/35 text-cyan-100/95"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </>
  );
};
