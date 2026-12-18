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

  return (
    <>
      {/* Modal Top Header (Symbol, Name, Actions) */}
      <div className="flex items-center justify-between p-4 sm:p-6 pb-4 border-b border-[#00f5d4]/20 relative z-10 bg-[#020608]/95 backdrop-blur-xl">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            aria-label={isStarred ? `Remove ${stock.symbol} from starred` : `Star ${stock.symbol}`}
            onClick={(e) => {
              e.stopPropagation();
              toggleStarredTicker(stock.symbol);
              triggerHaptic("light");
            }}
            className="group p-1.5 -ml-1.5 rounded-full hover:bg-[#00f5d4]/10 transition-colors cursor-pointer"
          >
            <Star
              className={`w-5 h-5 transition-all duration-300 ${
                isStarred
                  ? "fill-amber-400 text-amber-400 scale-110"
                  : "text-slate-400 group-hover:text-[#00f5d4]"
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
                      ? "bg-rose-400"
                      : isQuotePending
                        ? "bg-amber-400"
                        : "bg-[#00ff9d]"
                  }`}
                />
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-none font-display">
                {stock.symbol}
              </h2>
              {!isQuotePending && displayScore !== null ? (
                <div
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 border transition-all ${sbStyle.badgeClass}`}
                  title={`Stock Bloc Rating: ${displayScore}/100 (${sbStyle.tier})`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${sbStyle.dotClass}`} />
                  <span className={`text-[10px] font-mono font-black tracking-tight ${sbStyle.textClass}`}>
                    SB {displayScore}
                  </span>
                </div>
              ) : dossierUnavailable ? (
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 border border-rose-400/45 bg-rose-500/12 text-rose-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                  <span className="text-[10px] font-mono font-bold tracking-wider">
                    Unavailable
                  </span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 border border-amber-400/45 bg-amber-500/12 text-amber-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span className="text-[10px] font-mono font-bold tracking-wider">
                    {isQuotePending ? "Quote delayed" : "Score unavailable"}
                  </span>
                </div>
              )}
            </div>
            <p className="text-xs sm:text-sm text-cyan-200/75 font-medium mt-1 truncate">
              {stock.name}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            aria-label={`Share ${stock.symbol}`}
            onClick={() => onShare(stock)}
            className="p-2 sm:p-2.5 bg-[#04141d]/90 border border-[#00f5d4]/25 text-cyan-200 hover:border-[#00f5d4]/60 hover:text-white transition-colors cursor-pointer"
          >
            <Share2 className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <button
            type="button"
            aria-label="Close ticker dossier"
            onClick={onClose}
            className="p-2 sm:p-2.5 bg-[#04141d]/90 border border-[#00f5d4]/25 text-cyan-200 hover:border-[#00f5d4]/60 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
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
              <div className="text-2xl sm:text-3xl font-bold tracking-tight font-mono text-amber-300">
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
                  <span className="text-sm sm:text-base font-mono font-bold text-amber-300 tracking-tight">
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
                  <span className="text-xs text-[#00f5d4] font-mono bg-[#04141d] px-2.5 py-0.5 border border-[#00f5d4]/40">
                    {formatChartTooltipDateEt(hoveredPoint, timeframe)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 text-[11px] font-mono text-slate-400">
                <Clock className="w-3 h-3 text-cyan-400/75 shrink-0" />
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
          <div className="flex flex-wrap gap-1.5 sm:justify-end max-w-[280px]">
            {stock.tags.slice(0, 4).map((tag, idx) => (
              <span
                key={idx}
                className="text-[10px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 bg-[#04141d]/90 border border-[#00f5d4]/25 text-cyan-200/90"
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
