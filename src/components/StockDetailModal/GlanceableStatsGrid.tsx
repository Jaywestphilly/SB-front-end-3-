import React, { useState, useMemo } from "react";
import { StockTicker } from "../../types";
import { Activity, BarChart3, Sliders, Gauge } from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";
import { computeDeterministicSignal } from "../../utils/signalCalculator";
import { getQuoteSessionInfo } from "../../utils/timeUtils";
import { formatCompactVolume } from "../../utils/chartFormatters";

interface GlanceableStatsGridProps {
  stock: StockTicker;
}

export const GlanceableStatsGrid: React.FC<GlanceableStatsGridProps> = ({ stock }) => {
  const [activeTab, setActiveTab] = useState<"all" | "stats" | "technical">("all");
  const quoteSession = useMemo(
    () => getQuoteSessionInfo(stock.lastUpdatedIso, { symbol: stock.symbol }),
    [stock.lastUpdatedIso, stock.symbol]
  );

  const hasLivePrice = !stock.quotePending && typeof stock.price === "number" && stock.price > 0;

  const signal = useMemo(() => computeDeterministicSignal(stock), [stock]);

  // Real session points (never fabricate 0.992 / 1.008 or 0.72 / 1.28)
  const oneDayHistory = stock.history?.["1D"] || [];
  const dayPrices = oneDayHistory.map((p) => p.price).filter((p) => Number.isFinite(p) && p > 0);
  const hasRealDaySeries = hasLivePrice && dayPrices.length >= 2;

  const prevClose =
    typeof stock.previousClose === "number" && stock.previousClose > 0
      ? stock.previousClose
      : hasLivePrice && Number.isFinite(stock.change)
        ? stock.price - stock.change
        : null;

  const dayOpen = hasRealDaySeries ? oneDayHistory[0].open ?? oneDayHistory[0].price : null;
  const dayLow = hasRealDaySeries
    ? Math.min(...oneDayHistory.map((p) => p.low ?? p.price), stock.price)
    : null;
  const dayHigh = hasRealDaySeries
    ? Math.max(...oneDayHistory.map((p) => p.high ?? p.price), stock.price)
    : null;

  const low52 =
    hasLivePrice && typeof stock.low52 === "number" && stock.low52 > 0 ? stock.low52 : null;
  const high52 =
    hasLivePrice && typeof stock.high52 === "number" && stock.high52 > 0 ? stock.high52 : null;

  const dayPositionPct =
    hasLivePrice && dayLow !== null && dayHigh !== null && dayHigh > dayLow
      ? Math.min(100, Math.max(0, ((stock.price - dayLow) / (dayHigh - dayLow)) * 100))
      : null;

  const range52PositionPct =
    hasLivePrice && low52 !== null && high52 !== null && high52 > low52
      ? Math.min(100, Math.max(0, ((stock.price - low52) / (high52 - low52)) * 100))
      : null;

  const pctFrom52High =
    hasLivePrice && high52 !== null && high52 > 0 ? ((stock.price - high52) / high52) * 100 : null;

  // Real technical values only (no 54.2 RSI, no 0.96/0.91 SMA, no 0.018 ATR, no fake VWAP or order flow)
  const rsiVal =
    hasLivePrice && typeof stock.rsi === "number" && Number.isFinite(stock.rsi)
      ? stock.rsi
      : hasLivePrice && typeof stock.quantMetrics?.rsi14 === "number"
        ? stock.quantMetrics.rsi14
        : null;
  const rsiStatus =
    rsiVal === null
      ? "Unavailable"
      : rsiVal >= 70
        ? "Overbought"
        : rsiVal <= 30
          ? "Oversold"
          : "Neutral";

  const sma20 =
    hasLivePrice && typeof stock.quantMetrics?.sma20 === "number" && stock.quantMetrics.sma20 > 0
      ? stock.quantMetrics.sma20
      : null;
  const sma50 =
    hasLivePrice && typeof stock.quantMetrics?.sma50 === "number" && stock.quantMetrics.sma50 > 0
      ? stock.quantMetrics.sma50
      : null;
  const vol20d =
    hasLivePrice && typeof stock.quantMetrics?.volatility20d === "number"
      ? stock.quantMetrics.volatility20d
      : null;

  // Standard Floor Pivot only when real session High, Low, and Close exist
  const pivotPoint =
    hasLivePrice && dayHigh !== null && dayLow !== null
      ? (dayHigh + dayLow + stock.price) / 3
      : null;
  const resistance1 = pivotPoint !== null && dayLow !== null ? 2 * pivotPoint - dayLow : null;
  const support1 = pivotPoint !== null && dayHigh !== null ? 2 * pivotPoint - dayHigh : null;

  // Deterministic SB Score (null / unavailable for no-data tickers)
  const techScore = signal.unavailable ? null : signal.score;
  const techVerdict =
    techScore === null
      ? "UNAVAILABLE"
      : techScore >= 78
        ? "STRONG MOMENTUM"
        : techScore >= 60
          ? "BULLISH"
          : techScore >= 45
            ? "NEUTRAL"
            : techScore >= 30
              ? "CAUTIOUS"
              : "BEARISH";

  const verdictColor =
    techScore === null
      ? "text-slate-400 border-slate-600/40 bg-slate-900/60"
      : techScore >= 60
        ? "text-emerald-400 border-emerald-500/40 bg-emerald-500/10"
        : techScore < 45
          ? "text-rose-400 border-rose-500/40 bg-rose-500/10"
          : "text-amber-400 border-amber-500/40 bg-amber-500/10";

  // Volume & Avg Volume — strictly real or Unavailable (never 38.4M, 34.2M, or 1.18x)
  const volumeText =
    stock.volume && stock.volume !== "N/A" && stock.volume !== "—"
      ? stock.volume
      : typeof stock.volumeNum === "number" && stock.volumeNum > 0
        ? formatCompactVolume(stock.volumeNum)
        : "Unavailable";

  const avgVolText =
    typeof stock.avgVolumeNum === "number" && stock.avgVolumeNum > 0
      ? formatCompactVolume(stock.avgVolumeNum)
      : "Unavailable";

  const relVol =
    typeof stock.volumeVsAvgRatio === "number" &&
    Number.isFinite(stock.volumeVsAvgRatio) &&
    stock.volumeVsAvgRatio > 0
      ? stock.volumeVsAvgRatio
      : typeof stock.volumeNum === "number" &&
          typeof stock.avgVolumeNum === "number" &&
          stock.volumeNum > 0 &&
          stock.avgVolumeNum > 0
        ? stock.volumeNum / stock.avgVolumeNum
        : null;

  // Valuations — strictly real or Unavailable (never 31.2x, 0.52%, charCode Beta, or price*0.034 EPS)
  const peText = stock.peRatio && stock.peRatio !== "N/A" ? stock.peRatio : "Unavailable";
  const divYieldText =
    stock.dividendYield && stock.dividendYield !== "N/A" ? stock.dividendYield : "Unavailable";
  const parsedPe = stock.peRatio ? parseFloat(stock.peRatio) : NaN;
  const epsText =
    hasLivePrice && Number.isFinite(parsedPe) && parsedPe > 0
      ? `$${(stock.price / parsedPe).toFixed(2)}`
      : "Unavailable";

  return (
    <div className="w-full space-y-4 font-martian">
      {/* Header Bar with Mode Toggles */}
      <div className="sb-terminal-card flex flex-wrap items-center justify-between gap-3 p-3.5 bg-[#030e1a]/90 border border-cyan-500/40 shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
            <Gauge className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black text-white tracking-wide flex flex-wrap items-center gap-2">
              <span>GLANCEABLE MARKET INTELLIGENCE</span>
              <span className="text-[10px] font-mono px-2 py-0.5 bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 uppercase font-bold">
                Verified Feed Only
              </span>
            </h3>
            <p className="text-[10px] text-neutral-400 font-sans mt-0.5">
              Live session ranges, verified statistics, and computed technicals — missing fields marked unavailable
            </p>
          </div>
        </div>

        {/* View Segment Switcher */}
        <div className="flex items-center p-0.5 bg-black/70 border border-cyan-500/30">
          {(["all", "stats", "technical"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => {
                triggerHaptic("selection");
                setActiveTab(tab);
              }}
              className={`px-2.5 py-1 text-[10px] font-bold uppercase transition-all ${
                activeTab === tab
                  ? "bg-cyan-400 text-black font-black"
                  : "text-neutral-400 hover:text-cyan-200"
              }`}
            >
              {tab === "all" ? "All" : tab === "stats" ? "Key Stats" : "Technicals"}
            </button>
          ))}
        </div>
      </div>

      {/* 1. VISUAL RANGE BARS */}
      {(activeTab === "all" || activeTab === "stats") && (
        <div className="sb-terminal-card p-4 bg-gradient-to-br from-[#020b14] via-[#051425] to-[#020b14] border border-cyan-500/30 space-y-4 shadow-lg">
          <div className="flex items-center justify-between text-xs text-neutral-300 font-bold border-b border-white/5 pb-2.5">
            <span className="flex items-center gap-1.5 text-cyan-300">
              <Sliders className="w-3.5 h-3.5 text-cyan-400" />
              <span>VERIFIED PRICE CHANNELS</span>
            </span>
            <span className="text-[10px] text-neutral-400 font-mono">
              {quoteSession.asOfEt}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Session Range Slider */}
            <div className="p-3.5 bg-black/60 border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-neutral-400">{quoteSession.statsPrefix} Range</span>
                <span className="text-cyan-300 font-bold">
                  {dayPositionPct !== null ? `${dayPositionPct.toFixed(0)}% of Range` : "Unavailable"}
                </span>
              </div>

              {dayLow !== null && dayHigh !== null && dayPositionPct !== null ? (
                <>
                  <div className="relative w-full h-3 bg-neutral-900 border border-white/10 my-2 overflow-visible">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-600 via-teal-400 to-emerald-400"
                      style={{ width: `${dayPositionPct}%` }}
                    />
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-white border-2 border-cyan-400 pointer-events-none"
                      style={{ left: `${Math.min(98, Math.max(2, dayPositionPct))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono">
                    <div>
                      <span className="text-[9px] text-neutral-500 block">SESSION LOW</span>
                      <span className="text-white font-black">${dayLow.toFixed(2)}</span>
                    </div>
                    <div className="text-center">
                      <span className="text-[9px] text-cyan-400 block">LAST</span>
                      <span className="text-cyan-300 font-black">${stock.price.toFixed(2)}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] text-neutral-500 block">SESSION HIGH</span>
                      <span className="text-white font-black">${dayHigh.toFixed(2)}</span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-[11px] font-mono text-slate-400 py-3">
                  Intraday session range unavailable until live 1D bars load.
                </p>
              )}
            </div>

            {/* 52-Week Range Slider */}
            <div className="p-3.5 bg-black/60 border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-neutral-400">52-Week Corridor</span>
                <span className="text-amber-300 font-bold">
                  {pctFrom52High !== null
                    ? pctFrom52High >= 0
                      ? "At 52W High"
                      : `${pctFrom52High.toFixed(1)}% from High`
                    : "Unavailable"}
                </span>
              </div>

              {low52 !== null && high52 !== null && range52PositionPct !== null ? (
                <>
                  <div className="relative w-full h-3 bg-neutral-900 border border-white/10 my-2 overflow-visible">
                    <div
                      className="h-full bg-gradient-to-r from-amber-600 via-orange-400 to-amber-300"
                      style={{ width: `${range52PositionPct}%` }}
                    />
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-white border-2 border-amber-400 pointer-events-none"
                      style={{ left: `${Math.min(98, Math.max(2, range52PositionPct))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono">
                    <div>
                      <span className="text-[9px] text-neutral-500 block">52W LOW</span>
                      <span className="text-white font-black">${low52.toFixed(2)}</span>
                    </div>
                    <div className="text-center">
                      <span className="text-[9px] text-amber-400 block">CORRIDOR</span>
                      <span className="text-amber-300 font-black">{range52PositionPct.toFixed(0)}%</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] text-neutral-500 block">52W HIGH</span>
                      <span className="text-white font-black">${high52.toFixed(2)}</span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-[11px] font-mono text-slate-400 py-3">
                  52-week high/low bounds unavailable from quote provider.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. KEY STATISTICS MATRIX */}
      {(activeTab === "all" || activeTab === "stats") && (
        <div className="sb-terminal-card p-4 bg-[#030e1a]/95 border border-cyan-500/30 space-y-3 shadow-lg">
          <div className="flex items-center justify-between text-xs font-bold text-neutral-300 border-b border-white/5 pb-2">
            <span className="flex items-center gap-1.5 text-cyan-300">
              <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
              <span>KEY STATISTICS MATRIX</span>
            </span>
            <span className="text-[10px] text-neutral-400 font-mono">
              Sourced Market Telemetry
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs font-mono">
            <div className="p-3 bg-black/60 border border-white/10 flex flex-col justify-between">
              <span className="text-[10px] text-neutral-400 font-sans uppercase">{quoteSession.statsPrefix} Open</span>
              <span className="text-sm font-black text-white mt-1">
                {dayOpen !== null ? `$${dayOpen.toFixed(2)}` : "Unavailable"}
              </span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 flex flex-col justify-between">
              <span className="text-[10px] text-neutral-400 font-sans uppercase">Previous Close</span>
              <span className="text-sm font-black text-white mt-1">
                {prevClose !== null ? `$${prevClose.toFixed(2)}` : "Unavailable"}
              </span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 flex flex-col justify-between">
              <span className="text-[10px] text-neutral-400 font-sans uppercase">Session High</span>
              <span className="text-sm font-black text-emerald-400 mt-1">
                {dayHigh !== null ? `$${dayHigh.toFixed(2)}` : "Unavailable"}
              </span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 flex flex-col justify-between">
              <span className="text-[10px] text-neutral-400 font-sans uppercase">Session Low</span>
              <span className="text-sm font-black text-rose-400 mt-1">
                {dayLow !== null ? `$${dayLow.toFixed(2)}` : "Unavailable"}
              </span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 flex flex-col justify-between">
              <span className="text-[10px] text-neutral-400 font-sans uppercase">Volume</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-sm font-black text-cyan-300">{volumeText}</span>
                {relVol !== null && (
                  <span className="text-[10px] text-cyan-400 font-bold">({relVol.toFixed(1)}x)</span>
                )}
              </div>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 flex flex-col justify-between">
              <span className="text-[10px] text-neutral-400 font-sans uppercase">Avg Volume</span>
              <span className="text-sm font-black text-white mt-1">{avgVolText}</span>
            </div>

            {stock.marketCap && stock.marketCap !== "N/A" && (
              <div className="p-3 bg-black/60 border border-white/10 flex flex-col justify-between">
                <span className="text-[10px] text-neutral-400 font-sans uppercase">Market Cap</span>
                <span className="text-sm font-black text-white mt-1">{stock.marketCap}</span>
              </div>
            )}

            <div className="p-3 bg-black/60 border border-white/10 flex flex-col justify-between">
              <span className="text-[10px] text-neutral-400 font-sans uppercase">P/E Ratio</span>
              <span className="text-sm font-black text-amber-300 mt-1">{peText}</span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 flex flex-col justify-between">
              <span className="text-[10px] text-neutral-400 font-sans uppercase">Dividend Yield</span>
              <span className="text-sm font-black text-white mt-1">{divYieldText}</span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 flex flex-col justify-between">
              <span className="text-[10px] text-neutral-400 font-sans uppercase">Implied EPS</span>
              <span className="text-sm font-black text-emerald-300 mt-1">{epsText}</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. TECHNICAL SUMMARY (REAL COMPUTED METRICS ONLY) */}
      {(activeTab === "all" || activeTab === "technical") && (
        <div className="sb-terminal-card p-4 bg-gradient-to-br from-[#020d18] via-[#041527] to-[#020d18] border border-cyan-500/30 space-y-4 shadow-xl">
          <div className="flex items-center justify-between text-xs font-bold text-neutral-300 border-b border-white/5 pb-2.5">
            <span className="flex items-center gap-1.5 text-cyan-300">
              <Activity className="w-3.5 h-3.5 text-cyan-400" />
              <span>COMPUTED TECHNICAL LEVELS</span>
            </span>
            <span className="text-[10px] text-neutral-400 font-mono">
              Deterministic Quant Engine
            </span>
          </div>

          <div className="p-3.5 bg-black/60 border border-white/10 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-neutral-400">Stock Bloc Quantitative Composite</span>
              <span className={`px-2 py-0.5 border text-[10px] font-black ${verdictColor}`}>
                {techVerdict}
              </span>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-white font-mono">
                  {techScore !== null ? techScore : "—"}
                </span>
                <span className="text-xs text-neutral-500 font-mono">
                  {techScore !== null ? "/100 SB Score" : "Insufficient data"}
                </span>
              </div>
              <div className="text-right text-[10px] font-mono text-neutral-400">
                <div>{signal.momentum.detail}</div>
                <div>{signal.relativeStrength.detail}</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
            <div className="p-3 bg-black/60 border border-white/10 space-y-1">
              <div className="flex items-center justify-between text-[10px] text-neutral-400 font-sans uppercase">
                <span>RSI (14)</span>
                <span className="text-[10px] text-neutral-300 truncate max-w-[76px]">{rsiStatus}</span>
              </div>
              <span
                className={`text-sm font-black block ${
                  rsiVal === null
                    ? "text-slate-500"
                    : rsiVal >= 70
                      ? "text-rose-400"
                      : rsiVal <= 30
                        ? "text-emerald-400"
                        : "text-amber-300"
                }`}
              >
                {rsiVal !== null ? rsiVal.toFixed(1) : "Unavailable"}
              </span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 space-y-1">
              <span className="text-[10px] text-neutral-400 font-sans uppercase block">20-Period SMA</span>
              <span className="text-sm font-black text-amber-300 block">
                {sma20 !== null ? `$${sma20.toFixed(2)}` : "Unavailable"}
              </span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 space-y-1">
              <span className="text-[10px] text-neutral-400 font-sans uppercase block">50-Period SMA</span>
              <span className="text-sm font-black text-purple-300 block">
                {sma50 !== null ? `$${sma50.toFixed(2)}` : "Unavailable"}
              </span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 space-y-1">
              <span className="text-[10px] text-neutral-400 font-sans uppercase block">20D Ann. Volatility</span>
              <span className="text-sm font-black text-white block">
                {vol20d !== null ? `${vol20d.toFixed(1)}%` : "Unavailable"}
              </span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 space-y-1">
              <span className="text-[10px] text-neutral-400 font-sans uppercase block">Session Pivot (P)</span>
              <span className="text-sm font-black text-cyan-200 block">
                {pivotPoint !== null ? `$${pivotPoint.toFixed(2)}` : "Unavailable"}
              </span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 space-y-1">
              <span className="text-[10px] text-neutral-400 font-sans uppercase block">Resistance (R1)</span>
              <span className="text-sm font-black text-rose-400 block">
                {resistance1 !== null ? `$${resistance1.toFixed(2)}` : "Unavailable"}
              </span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 space-y-1">
              <span className="text-[10px] text-neutral-400 font-sans uppercase block">Support (S1)</span>
              <span className="text-sm font-black text-emerald-400 block">
                {support1 !== null ? `$${support1.toFixed(2)}` : "Unavailable"}
              </span>
            </div>

            <div className="p-3 bg-black/60 border border-white/10 space-y-1">
              <span className="text-[10px] text-neutral-400 font-sans uppercase block">L1 Bid / Ask</span>
              <span className="text-xs font-bold text-slate-500 block">
                Unavailable
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
