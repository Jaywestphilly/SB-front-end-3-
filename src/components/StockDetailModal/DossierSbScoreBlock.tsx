import React, { useMemo } from "react";
import { StockTicker } from "../../types";
import { computeDeterministicSignal, getSBScoreColor } from "../../utils/signalCalculator";
import { formatEtDateTime } from "../../utils/timeUtils";

export interface SbScoreApiComponent {
  name: string;
  score: number;
  weight?: number;
  detail?: string;
}

export interface SbScoreApiResponse {
  ticker?: string;
  sbScore?: number;
  signalLabel?: string;
  summary?: string;
  components?: SbScoreApiComponent[];
  quantMetrics?: {
    rsi14?: number;
    sma20?: number;
    sma50?: number;
    volumeVsAvg20Ratio?: number;
    volatility?: number;
  };
  calculatedAt?: string;
}

interface DossierSbScoreBlockProps {
  stock: StockTicker;
  sbScoreData: SbScoreApiResponse | null;
  rsiFallback?: { rsi: number; status: "Oversold" | "Neutral" | "Overbought" } | null;
  computedMarketCap?: string | null;
  edgarRevenue?: string | null;
  isQuotePending: boolean;
  dossierUnavailable?: boolean;
}

interface FactorBarItem {
  label: "Momentum" | "Trend" | "RSI" | "Volume" | "Volatility";
  percent: number | null;
  valueLabel: string;
  detail: string;
}

function isRealMetricValue(val?: string | number | null): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === "number") return Number.isFinite(val) && val > 0;
  const trimmed = val.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return (
    lower !== "n/a" &&
    lower !== "na" &&
    lower !== "pending" &&
    lower !== "—" &&
    lower !== "-" &&
    lower !== "null" &&
    lower !== "undefined"
  );
}

export const DossierSbScoreBlock: React.FC<DossierSbScoreBlockProps> = ({
  stock,
  sbScoreData,
  rsiFallback,
  computedMarketCap,
  edgarRevenue,
  isQuotePending,
  dossierUnavailable = false,
}) => {
  const deterministic = useMemo(() => computeDeterministicSignal(stock), [stock]);

  const totalScore: number | null = useMemo(() => {
    if (isQuotePending || dossierUnavailable) return null;
    if (
      typeof sbScoreData?.sbScore === "number" &&
      Number.isFinite(sbScoreData.sbScore)
    ) {
      return Math.max(0, Math.min(100, Math.round(sbScoreData.sbScore)));
    }
    if (
      typeof stock.sbScore === "number" &&
      Number.isFinite(stock.sbScore) &&
      stock.sbScore >= 0
    ) {
      return Math.max(0, Math.min(100, Math.round(stock.sbScore)));
    }
    return deterministic.score;
  }, [isQuotePending, dossierUnavailable, sbScoreData?.sbScore, stock.sbScore, deterministic.score]);

  const sbStyle = getSBScoreColor(totalScore);

  const asOfEt = useMemo(() => {
    const rawTs = sbScoreData?.calculatedAt || stock.lastUpdatedIso;
    return formatEtDateTime(rawTs);
  }, [sbScoreData?.calculatedAt, stock.lastUpdatedIso]);

  // 5-Factor breakdown: Momentum, Trend, RSI, Volume, Volatility — never invent defaults
  const factors: FactorBarItem[] = useMemo(() => {
    const apiByName = new Map<string, SbScoreApiComponent>();
    if (Array.isArray(sbScoreData?.components)) {
      for (const comp of sbScoreData.components) {
        if (comp?.name) {
          apiByName.set(comp.name.toLowerCase(), comp);
        }
      }
    }

    const momApi = apiByName.get("momentum");
    const trendApi = apiByName.get("trend");
    const volApi = apiByName.get("volume");
    const volatApi = apiByName.get("volatility");

    const momPct =
      typeof momApi?.score === "number" && Number.isFinite(momApi.score)
        ? Math.max(0, Math.min(100, Math.round(momApi.score)))
        : deterministic.momentum.available
          ? Math.round((deterministic.momentum.points / deterministic.momentum.maxPoints) * 100)
          : null;

    const trendPct =
      typeof trendApi?.score === "number" && Number.isFinite(trendApi.score)
        ? Math.max(0, Math.min(100, Math.round(trendApi.score)))
        : deterministic.trend.available
          ? Math.round((deterministic.trend.points / deterministic.trend.maxPoints) * 100)
          : null;

    const rawRsi: number | null =
      typeof sbScoreData?.quantMetrics?.rsi14 === "number" &&
      Number.isFinite(sbScoreData.quantMetrics.rsi14)
        ? sbScoreData.quantMetrics.rsi14
        : typeof stock.quantMetrics?.rsi14 === "number" &&
            Number.isFinite(stock.quantMetrics.rsi14)
          ? stock.quantMetrics.rsi14
          : typeof stock.rsi === "number" && Number.isFinite(stock.rsi)
            ? stock.rsi
            : rsiFallback && typeof rsiFallback.rsi === "number" && Number.isFinite(rsiFallback.rsi)
              ? rsiFallback.rsi
              : null;

    const rsiClamped = rawRsi !== null ? Math.max(0, Math.min(100, rawRsi)) : null;
    const rsiStatus =
      rsiClamped === null
        ? "Unavailable"
        : rsiClamped >= 70
          ? "Overbought"
          : rsiClamped <= 30
            ? "Oversold"
            : "Neutral";

    const volPct =
      typeof volApi?.score === "number" && Number.isFinite(volApi.score)
        ? Math.max(0, Math.min(100, Math.round(volApi.score)))
        : deterministic.volume.available
          ? Math.round((deterministic.volume.points / deterministic.volume.maxPoints) * 100)
          : null;

    const volatPct =
      typeof volatApi?.score === "number" && Number.isFinite(volatApi.score)
        ? Math.max(0, Math.min(100, Math.round(volatApi.score)))
        : deterministic.volatility.available
          ? Math.round((deterministic.volatility.points / deterministic.volatility.maxPoints) * 100)
          : null;

    return [
      {
        label: "Momentum",
        percent: momPct,
        valueLabel: momPct !== null ? `${momPct}/100` : "Unavailable",
        detail: momApi?.detail || deterministic.momentum.detail,
      },
      {
        label: "Trend",
        percent: trendPct,
        valueLabel: trendPct !== null ? `${trendPct}/100` : "Unavailable",
        detail: trendApi?.detail || deterministic.trend.detail,
      },
      {
        label: "RSI",
        percent: rsiClamped !== null ? Math.round(rsiClamped) : null,
        valueLabel: rsiClamped !== null ? `${rsiClamped.toFixed(1)}` : "Unavailable",
        detail: rsiClamped !== null ? `RSI(14) · ${rsiStatus}` : "RSI(14) unavailable",
      },
      {
        label: "Volume",
        percent: volPct,
        valueLabel: volPct !== null ? `${volPct}/100` : "Unavailable",
        detail: volApi?.detail || deterministic.volume.detail,
      },
      {
        label: "Volatility",
        percent: volatPct,
        valueLabel: volatPct !== null ? `${volatPct}/100` : "Unavailable",
        detail: volatApi?.detail || deterministic.volatility.detail,
      },
    ];
  }, [sbScoreData, deterministic, stock.quantMetrics, stock.rsi, rsiFallback]);

  // Real key metrics & analyst consensus strip — hide any field that is missing or unsupported
  const keyMetrics = useMemo(() => {
    const items: Array<{ label: string; value: string }> = [];

    if (isRealMetricValue(computedMarketCap)) {
      items.push({ label: "Market Cap", value: String(computedMarketCap) });
    }
    if (stock.low52 > 0 && stock.high52 > 0 && stock.high52 > stock.low52) {
      items.push({
        label: "52W Range",
        value: `$${stock.low52.toFixed(2)} – $${stock.high52.toFixed(2)}`,
      });
    }
    if (isRealMetricValue(stock.volume)) {
      items.push({ label: "Volume", value: stock.volume });
    }
    if (isRealMetricValue(edgarRevenue)) {
      items.push({ label: "SEC Revenue", value: String(edgarRevenue) });
    }
    if (isRealMetricValue(stock.peRatio)) {
      items.push({ label: "P/E", value: String(stock.peRatio) });
    }
    if (isRealMetricValue(stock.dividendYield)) {
      items.push({ label: "Dividend Yield", value: String(stock.dividendYield) });
    }
    if (isRealMetricValue(stock.rating)) {
      items.push({ label: "Consensus", value: String(stock.rating) });
    }
    if (typeof stock.targetPrice === "number" && Number.isFinite(stock.targetPrice) && stock.targetPrice > 0) {
      items.push({
        label: "Price Target",
        value: `$${stock.targetPrice.toFixed(2)}`,
      });
    }

    return items;
  }, [
    computedMarketCap,
    stock.low52,
    stock.high52,
    stock.volume,
    stock.peRatio,
    stock.dividendYield,
    stock.rating,
    stock.targetPrice,
    edgarRevenue,
  ]);

  const showScore = !isQuotePending && !dossierUnavailable && totalScore !== null;

  return (
    <section
      aria-labelledby="dossier-sb-score-heading"
      className="sb-terminal-card sb-accent-teal border border-[#00f5d4]/25 bg-[#04141d]/70 p-5 space-y-5"
    >
      <div className="flex items-start justify-between gap-4 flex-wrap border-b border-[#00f5d4]/15 pb-4">
        <div className="space-y-1">
          <h3
            id="dossier-sb-score-heading"
            className="text-sm font-display font-bold uppercase tracking-wider text-[#e6fbff]"
          >
            SB Score
          </h3>
          {asOfEt && showScore && (
            <p className="text-[11px] font-mono text-slate-400">
              As of {asOfEt}
            </p>
          )}
        </div>

        {showScore ? (
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-black font-mono tabular-nums-strict text-white">
              {totalScore}
              <span className="text-sm font-normal text-slate-400">/100</span>
            </span>
            <span
              className={`px-2 py-0.5 text-[11px] font-mono font-bold uppercase border ${sbStyle.badgeClass}`}
            >
              {sbScoreData?.signalLabel || sbStyle.tier}
            </span>
          </div>
        ) : (
          <span
            data-testid="sb-score-unavailable"
            className="text-xs font-mono text-amber-300"
          >
            {dossierUnavailable
              ? "Unavailable — ticker not found"
              : "SB Score unavailable until live market data loads"}
          </span>
        )}
      </div>

      {/* 5-Factor Breakdown Bars: Momentum, Trend, RSI, Volume, Volatility */}
      {showScore && (
        <div className="space-y-3">
          {factors.map((factor) => {
            const pct = factor.percent;
            const barColor =
              pct === null
                ? "bg-slate-700"
                : factor.label === "RSI"
                  ? pct >= 70
                    ? "bg-amber-400"
                    : pct <= 30
                      ? "bg-cyan-400"
                      : "bg-[#00ff9d]"
                  : pct >= 65
                    ? "bg-[#00ff9d]"
                    : pct >= 40
                      ? "bg-[#00f5d4]"
                      : "bg-amber-400";

            return (
              <div key={factor.label} className="space-y-1">
                <div className="flex items-center justify-between gap-3 text-xs font-mono">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-slate-100 w-24 shrink-0">
                      {factor.label}
                    </span>
                    <span className="text-slate-400 font-sans truncate">
                      {factor.detail}
                    </span>
                  </div>
                  <span className={`font-bold tabular-nums-strict shrink-0 ${pct !== null ? "text-cyan-200" : "text-slate-500"}`}>
                    {factor.valueLabel}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#020810] border border-[#00f5d4]/15 overflow-hidden">
                  <div
                    className={`h-full ${barColor} transition-all duration-300`}
                    style={{ width: pct !== null ? `${Math.max(2, Math.min(100, pct))}%` : "0%" }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Compact Key Metrics & Analyst Consensus Strip (real values only, never N/A) */}
      {keyMetrics.length > 0 && (
        <div
          aria-label="Key metrics"
          className="pt-3 border-t border-[#00f5d4]/15 flex flex-wrap gap-x-6 gap-y-2.5"
        >
          {keyMetrics.map((metric) => (
            <div key={metric.label} className="flex flex-col">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                {metric.label}
              </span>
              <span className="text-xs font-mono font-bold text-slate-100 tabular-nums-strict">
                {metric.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
