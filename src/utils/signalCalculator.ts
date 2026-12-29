import { StockTicker } from "../types";

export interface SignalComponent {
  name: string;
  points: number; // max points contributed (e.g. 18 out of 25)
  maxPoints: number; // weight maximum (e.g. 25, 25, 15, 20, 15)
  detail: string;
  available?: boolean;
}

export interface DeterministicSignal {
  score: number | null;
  unavailable?: boolean;
  label: "BULLISH" | "NEUTRAL" | "BEARISH" | "CAUTION" | "UNAVAILABLE";
  momentum: SignalComponent;
  trend: SignalComponent;
  volume: SignalComponent;
  relativeStrength: SignalComponent;
  volatility: SignalComponent;
}

export interface SBScoreColorStyle {
  color: "green" | "blue" | "yellow" | "red" | "slate";
  tier: "BULLISH" | "MOD BULL" | "NEUTRAL" | "BEARISH" | "UNAVAILABLE";
  tierDescription: string;
  badgeClass: string;
  badgeStyle: {
    backgroundColor: string;
    borderColor: string;
    color: string;
    boxShadow: string;
  };
  textClass: string;
  borderClass: string;
  bgClass: string;
  dotClass: string;
  glowClass: string;
  implication: {
    dayTrade: string;
    swingTrade: string;
    longTermHold: string;
    summary: string;
  };
}

/**
 * Returns color-coded style and trade setup implications for a 0-100 SB Score:
 * - Green: 75-100 (Bullish)
 * - Blue: 60-74 (Moderate Bullish)
 * - Yellow: 40-59 (Neutral / Consolidation)
 * - Red: <40 (Bearish / Caution)
 * - Slate: null/undefined (Unavailable — insufficient real market data)
 */
export function getSBScoreColor(score: number | null | undefined): SBScoreColorStyle {
  if (score === null || score === undefined || !Number.isFinite(score)) {
    return {
      color: "slate",
      tier: "UNAVAILABLE",
      tierDescription: "Insufficient Verified Market Data",
      badgeClass: "bg-slate-900/85 border-slate-600 text-slate-300",
      badgeStyle: {
        backgroundColor: "rgba(15, 23, 42, 0.9)",
        borderColor: "#475569",
        color: "#cbd5e1",
        boxShadow: "none",
      },
      textClass: "text-slate-300",
      borderClass: "border-slate-600/70",
      bgClass: "bg-slate-900/85",
      dotClass: "bg-slate-400",
      glowClass: "",
      implication: {
        dayTrade: "Unavailable until live price and historical session data are verified.",
        swingTrade: "Unavailable until live trend and range data are verified.",
        longTermHold: "Unavailable — no synthetic default score is generated for missing data.",
        summary: "SB Score unavailable because required real market metrics are missing."
      }
    };
  }

  if (score >= 75) {
    return {
      color: "green",
      tier: "BULLISH",
      tierDescription: "Strong Bullish / High Conviction",
      badgeClass: "bg-emerald-950/85 border-emerald-400 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.35)]",
      badgeStyle: {
        backgroundColor: "rgba(6, 44, 30, 0.9)",
        borderColor: "#10b981",
        color: "#6ee7b7",
        boxShadow: "0 0 10px rgba(16, 185, 129, 0.35)",
      },
      textClass: "text-emerald-300",
      borderClass: "border-emerald-400/70",
      bgClass: "bg-emerald-950/85",
      dotClass: "bg-emerald-400 shadow-[0_0_8px_#10b981]",
      glowClass: "glow-emerald",
      implication: {
        dayTrade: "High-probability momentum & breakout plays with volume confirmation.",
        swingTrade: "Optimal multi-day/multi-week trend following with moving averages stacked in favor.",
        longTermHold: "Excellent fundamental and technical accumulation window.",
        summary: "Asset exhibits synchronized bullish momentum, trend alignment, and healthy volume."
      }
    };
  } else if (score >= 60) {
    return {
      color: "blue",
      tier: "MOD BULL",
      tierDescription: "Moderate Bullish / Accumulation",
      badgeClass: "bg-blue-950/85 border-cyan-400 text-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.35)]",
      badgeStyle: {
        backgroundColor: "rgba(8, 30, 58, 0.9)",
        borderColor: "#06b6d4",
        color: "#67e8f9",
        boxShadow: "0 0 10px rgba(6, 182, 212, 0.35)",
      },
      textClass: "text-cyan-300",
      borderClass: "border-cyan-400/70",
      bgClass: "bg-blue-950/85",
      dotClass: "bg-cyan-400 shadow-[0_0_8px_#06b6d4]",
      glowClass: "glow-cyan",
      implication: {
        dayTrade: "Solid long-side dip buys and pullbacks to intraday support (VWAP/EMA).",
        swingTrade: "Quality swing trade with constructive accumulation underway.",
        longTermHold: "Good entry or DCA addition; macro posture is constructive.",
        summary: "Asset has strong structural support with moderate upward momentum."
      }
    };
  } else if (score >= 40) {
    return {
      color: "yellow",
      tier: "NEUTRAL",
      tierDescription: "Neutral / Consolidation",
      badgeClass: "bg-amber-950/90 border-amber-400/80 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.38)]",
      badgeStyle: {
        backgroundColor: "rgba(58, 34, 8, 0.92)",
        borderColor: "#f59e0b",
        color: "#fde68a",
        boxShadow: "0 0 12px rgba(245, 158, 11, 0.38)",
      },
      textClass: "text-amber-200",
      borderClass: "border-amber-400/80",
      bgClass: "bg-amber-950/90",
      dotClass: "bg-amber-400 shadow-[0_0_8px_#f59e0b]",
      glowClass: "glow-amber",
      implication: {
        dayTrade: "Range-bound; best for scalp trading between well-defined support and resistance levels.",
        swingTrade: "Wait for clear breakout above resistance or breakdown before committing capital.",
        longTermHold: "Hold existing core allocations; pause aggressive new accumulation.",
        summary: "Asset is in chop or consolidation with balanced bulls and bears."
      }
    };
  } else {
    return {
      color: "red",
      tier: "BEARISH",
      tierDescription: "Bearish / Weakness / Caution",
      badgeClass: "bg-red-950/85 border-red-400 text-red-300 shadow-[0_0_10px_rgba(239,68,68,0.35)]",
      badgeStyle: {
        backgroundColor: "rgba(50, 10, 10, 0.9)",
        borderColor: "#ef4444",
        color: "#fca5a5",
        boxShadow: "0 0 10px rgba(239, 68, 68, 0.35)",
      },
      textClass: "text-red-300",
      borderClass: "border-red-400/70",
      bgClass: "bg-red-950/85",
      dotClass: "bg-red-400 shadow-[0_0_8px_#ef4444]",
      glowClass: "glow-red",
      implication: {
        dayTrade: "Favor short setups or avoid; elevated risk of sudden sharp intraday flushes.",
        swingTrade: "High risk for long swings; look for breakdown targets or hedge existing exposure.",
        longTermHold: "Underperformance risk; monitor structural support or trim weak positions.",
        summary: "Technical breakdown below key moving averages, declining relative volume or distribution."
      }
    };
  }
}

export interface DerivedQuantMetrics {
  rsi14: number | null;
  sma20: number | null;
  sma50: number | null;
  sma200: number | null;
  priceVsSma20Pct: number | null;
  priceVsSma50Pct: number | null;
  priceVsSma200Pct: number | null;
  volumeVsAvg20Ratio: number | null;
  percentile52Week: number | null;
  volatility: number | null;
}

export function calculateCanonicalRSI(prices: number[], period = 14): number | null {
  if (!prices || prices.length < period + 1) return null;
  const changes: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    changes.push(prices[i] - prices[i - 1]);
  }
  const sample = changes.slice(-period);
  if (sample.length < period) return null;

  let gains = 0;
  let losses = 0;
  for (const c of sample) {
    if (c > 0) gains += c;
    else losses += Math.abs(c);
  }

  const avgGain = gains / sample.length;
  const avgLoss = losses / sample.length;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  const rsi = 100 - 100 / (1 + rs);
  return Number(rsi.toFixed(2));
}

export function calculateCanonicalSMA(prices: number[], period: number): number | null {
  if (!prices || prices.length === 0) return null;
  // Require enough real daily sessions so SMA50/SMA200 are never fabricated from a short 1M series.
  // Allow 15+ sessions for SMA20 to accommodate shorter 1-month trading calendars (e.g. Feb/holidays).
  const minRequired = period === 20 ? 15 : period;
  if (prices.length < minRequired) return null;
  const slice = prices.slice(-period);
  const sum = slice.reduce((a, b) => a + b, 0);
  return Number((sum / slice.length).toFixed(2));
}

export function calculateCanonicalVolatility(prices: number[]): number | null {
  if (!prices || prices.length < 3) return null;
  const returns: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    if (prices[i - 1] > 0) {
      returns.push((prices[i] - prices[i - 1]) / prices[i - 1]);
    }
  }
  if (returns.length < 2) return null;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) / (returns.length - 1);
  const stdDev = Math.sqrt(variance);
  const annualized = stdDev * Math.sqrt(252) * 100;
  return Number(annualized.toFixed(2));
}

/**
 * Single canonical quant-metrics derivation used by MarketDataService, API routes,
 * Verdict service, Watchlist cards, and Ticker Dossier so every surface receives identical inputs.
 * Never fabricates missing RSI, moving averages, volume ratios, 52W percentiles, or volatility.
 */
export function deriveQuantMetrics(stock: StockTicker | any): DerivedQuantMetrics {
  const empty: DerivedQuantMetrics = {
    rsi14: null,
    sma20: null,
    sma50: null,
    sma200: null,
    priceVsSma20Pct: null,
    priceVsSma50Pct: null,
    priceVsSma200Pct: null,
    volumeVsAvg20Ratio: null,
    percentile52Week: null,
    volatility: null,
  };
  if (!stock || typeof stock !== "object" || stock.quotePending) {
    return empty;
  }

  const currentPrice =
    typeof stock.price === "number" && Number.isFinite(stock.price) && stock.price > 0
      ? stock.price
      : 0;
  if (currentPrice <= 0) {
    return empty;
  }

  const sparkline: number[] = Array.isArray(stock.sparkline)
    ? stock.sparkline.filter((v: any) => typeof v === "number" && Number.isFinite(v) && v > 0)
    : [];

  const volume =
    typeof stock.volumeNum === "number" && Number.isFinite(stock.volumeNum) && stock.volumeNum > 0
      ? stock.volumeNum
      : typeof stock.volume === "number" && Number.isFinite(stock.volume) && stock.volume > 0
        ? stock.volume
        : null;

  const avgVolume =
    typeof stock.avgVolumeNum === "number" && Number.isFinite(stock.avgVolumeNum) && stock.avgVolumeNum > 0
      ? stock.avgVolumeNum
      : typeof stock.avgVolume === "number" && Number.isFinite(stock.avgVolume) && stock.avgVolume > 0
        ? stock.avgVolume
        : null;

  const rsi14 = calculateCanonicalRSI(sparkline, 14);
  const sma20 = calculateCanonicalSMA(sparkline, 20);
  const sma50 = calculateCanonicalSMA(sparkline, 50);
  const sma200 = calculateCanonicalSMA(sparkline, 200);

  const priceVsSma20Pct = sma20 ? Number((((currentPrice - sma20) / sma20) * 100).toFixed(2)) : null;
  const priceVsSma50Pct = sma50 ? Number((((currentPrice - sma50) / sma50) * 100).toFixed(2)) : null;
  const priceVsSma200Pct = sma200 ? Number((((currentPrice - sma200) / sma200) * 100).toFixed(2)) : null;

  const volumeVsAvg20Ratio =
    avgVolume !== null && volume !== null
      ? Number((volume / avgVolume).toFixed(2))
      : typeof stock.volumeVsAvgRatio === "number" && Number.isFinite(stock.volumeVsAvgRatio) && stock.volumeVsAvgRatio > 0
        ? Number(stock.volumeVsAvgRatio.toFixed(2))
        : null;

  let percentile52Week: number | null = null;
  if (
    typeof stock.high52 === "number" &&
    typeof stock.low52 === "number" &&
    Number.isFinite(stock.high52) &&
    Number.isFinite(stock.low52) &&
    stock.high52 > stock.low52 &&
    stock.low52 > 0
  ) {
    percentile52Week = Number((((currentPrice - stock.low52) / (stock.high52 - stock.low52)) * 100).toFixed(2));
  }

  const volatility = calculateCanonicalVolatility(sparkline);

  return {
    rsi14,
    sma20,
    sma50,
    sma200,
    priceVsSma20Pct,
    priceVsSma50Pct,
    priceVsSma200Pct,
    volumeVsAvg20Ratio,
    percentile52Week,
    volatility,
  };
}

function makeUnavailableSignal(): DeterministicSignal {
  return {
    score: null,
    unavailable: true,
    label: "UNAVAILABLE",
    momentum: { name: "Momentum", points: 0, maxPoints: 25, detail: "RSI(14) unavailable", available: false },
    trend: { name: "Trend", points: 0, maxPoints: 25, detail: "Moving averages unavailable", available: false },
    volume: { name: "Volume", points: 0, maxPoints: 15, detail: "Average volume unavailable", available: false },
    relativeStrength: { name: "Relative Strength", points: 0, maxPoints: 20, detail: "52-week range unavailable", available: false },
    volatility: { name: "Volatility", points: 0, maxPoints: 15, detail: "Volatility unavailable", available: false },
  };
}

/**
 * Deterministically computes the Stock Bloc Signal and component points breakdown from verified market metrics ONLY.
 * Formula weights: MOM 25, TREND 25, Rel Strength 20, VOL 15, Volatility 15, scaled 0–100 across available real components.
 * Always derives canonical quant metrics from raw inputs first so Watchlist, Single Quote, Dossier, Chart, and Verdict
 * produce the EXACT same integer SB Score for the same ticker and price.
 * Never fabricates missing RSI, moving averages, volume ratios, 52-week percentiles, or volatility defaults.
 * Returns score: null and label: "UNAVAILABLE" when a ticker has no verified price or no verifiable metrics.
 */
export function computeDeterministicSignal(stock: StockTicker | any): DeterministicSignal {
  if (!stock || typeof stock !== "object") {
    return makeUnavailableSignal();
  }

  const price = typeof stock.price === "number" && Number.isFinite(stock.price) && stock.price > 0 ? stock.price : null;
  if (price === null || stock.quotePending) {
    return makeUnavailableSignal();
  }

  const changePct =
    typeof stock.changePercent === "number" && Number.isFinite(stock.changePercent)
      ? stock.changePercent
      : typeof stock.percent_change === "number" && Number.isFinite(stock.percent_change)
        ? stock.percent_change
        : 0;

  // Canonical derivation from raw series/fields, falling back to explicit quant only when raw series wasn't supplied
  const derived = deriveQuantMetrics(stock);
  const explicitQuant = stock.quantMetrics || stock.quant || null;
  const hasRawSeries =
    Array.isArray(stock.sparkline) &&
    stock.sparkline.filter((v: any) => typeof v === "number" && Number.isFinite(v) && v > 0).length >= 3;

  const pickNum = (derivedVal: number | null, explicitVal: any, allowExplicitWhenRawSeries = false): number | null => {
    if (typeof derivedVal === "number" && Number.isFinite(derivedVal)) return derivedVal;
    if (!hasRawSeries || allowExplicitWhenRawSeries) {
      if (typeof explicitVal === "number" && Number.isFinite(explicitVal)) return explicitVal;
    }
    return null;
  };

  // 1. Momentum (Max 25 pts) — requires real RSI(14)
  const rsiRaw =
    derived.rsi14 !== null
      ? derived.rsi14
      : typeof stock.rsi === "number" && Number.isFinite(stock.rsi)
        ? stock.rsi
        : pickNum(null, explicitQuant?.rsi14);

  let momentumComp: SignalComponent;
  if (rsiRaw !== null) {
    let momentumPts = 12.5;
    if (rsiRaw >= 50 && rsiRaw <= 70) {
      momentumPts = 17.5 + ((rsiRaw - 50) / 20) * 7.5;
    } else if (rsiRaw > 70) {
      momentumPts = 20 - ((rsiRaw - 70) / 30) * 10;
    } else if (rsiRaw < 30) {
      momentumPts = 7.5;
    } else {
      momentumPts = 10 + ((rsiRaw - 30) / 20) * 5;
    }
    if (changePct > 0) momentumPts = Math.min(25, momentumPts + Math.min(3.75, changePct * 0.5));
    if (changePct < 0) momentumPts = Math.max(0, momentumPts - Math.min(3.75, Math.abs(changePct) * 0.5));

    momentumComp = {
      name: "Momentum",
      points: Math.round(momentumPts),
      maxPoints: 25,
      detail: `RSI(14): ${rsiRaw.toFixed(1)} with 1D change of ${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}%`,
      available: true,
    };
  } else {
    momentumComp = {
      name: "Momentum",
      points: 0,
      maxPoints: 25,
      detail: "RSI(14) unavailable",
      available: false,
    };
  }

  // 2. Trend (Max 25 pts) — requires real SMA(20+) or priceVsSma20Pct
  const sma20Raw = pickNum(derived.sma20, explicitQuant?.sma20);
  const sma20 = sma20Raw !== null && sma20Raw > 0 ? sma20Raw : null;
  const sma50Raw = pickNum(derived.sma50, explicitQuant?.sma50);
  const sma50 = sma50Raw !== null && sma50Raw > 0 ? sma50Raw : null;
  const sma200Raw = pickNum(derived.sma200, explicitQuant?.sma200);
  const sma200 = sma200Raw !== null && sma200Raw > 0 ? sma200Raw : null;
  const p20 = pickNum(derived.priceVsSma20Pct, explicitQuant?.priceVsSma20Pct);
  const p50 = pickNum(derived.priceVsSma50Pct, explicitQuant?.priceVsSma50Pct);

  let trendComp: SignalComponent;
  if (sma20 !== null) {
    const above20 = price >= sma20;
    const dist20Pct = ((price - sma20) / sma20) * 100;

    let trendPts = 6;
    let trendDetail = "Below 20D SMA";

    if (sma50 !== null && sma200 !== null) {
      const above50 = price >= sma50;
      const above200 = price >= sma200;
      if (above20 && above50 && above200) {
        trendPts = 22 + Math.min(3, Math.max(0, changePct * 0.2));
        trendDetail = "Above 20D / 50D / 200D";
      } else if (above20 && above50) {
        trendPts = 17;
        trendDetail = "Above 20D / 50D";
      } else if (above20) {
        trendPts = 13;
        trendDetail = "Above 20D SMA";
      } else {
        trendPts = 6;
        trendDetail = "Below 20D / 50D / 200D";
      }
    } else if (sma50 !== null) {
      const above50 = price >= sma50;
      if (above20 && above50) {
        trendPts = 20 + Math.min(3, Math.max(0, changePct * 0.2));
        trendDetail = "Above 20D / 50D";
      } else if (above20) {
        trendPts = 14;
        trendDetail = "Above 20D SMA";
      } else {
        trendPts = 7;
        trendDetail = "Below 20D / 50D";
      }
    } else {
      if (above20) {
        trendPts = 18 + Math.min(5, Math.max(0, dist20Pct * 0.5));
        trendDetail = `Above 20D SMA (${dist20Pct >= 0 ? "+" : ""}${dist20Pct.toFixed(1)}%)`;
      } else {
        trendPts = Math.max(4, 10 - Math.min(6, Math.abs(dist20Pct) * 0.5));
        trendDetail = `Below 20D SMA (${dist20Pct.toFixed(1)}%)`;
      }
    }

    trendComp = {
      name: "Trend",
      points: Math.round(trendPts),
      maxPoints: 25,
      detail: trendDetail,
      available: true,
    };
  } else if (p20 !== null) {
    const effectiveP50 = p50;
    let trendPts = 7;
    let trendDetail = "Below 20D SMA";
    if (effectiveP50 !== null) {
      if (p20 > 0 && effectiveP50 > 0) {
        trendPts = 20 + Math.min(3, Math.max(0, changePct * 0.2));
        trendDetail = "Above 20D / 50D Moving Averages";
      } else if (p20 > 0) {
        trendPts = 14;
        trendDetail = "Above 20D Moving Average";
      } else {
        trendDetail = "Below 20D / 50D Moving Averages";
      }
    } else if (p20 >= 0) {
      trendPts = 18 + Math.min(5, Math.max(0, p20 * 0.5));
      trendDetail = `Above 20D SMA (+${p20.toFixed(1)}%)`;
    } else {
      trendPts = Math.max(4, 10 - Math.min(6, Math.abs(p20) * 0.5));
      trendDetail = `Below 20D SMA (${p20.toFixed(1)}%)`;
    }
    trendComp = {
      name: "Trend",
      points: Math.round(trendPts),
      maxPoints: 25,
      detail: trendDetail,
      available: true,
    };
  } else {
    trendComp = {
      name: "Trend",
      points: 0,
      maxPoints: 25,
      detail: "Moving averages unavailable",
      available: false,
    };
  }

  // 3. Volume (Max 15 pts) — requires real relative volume (never defaults to 1.0)
  const volRatioRaw = pickNum(derived.volumeVsAvg20Ratio, explicitQuant?.volumeVsAvg20Ratio, true);
  const volRatio = volRatioRaw !== null && volRatioRaw > 0 ? volRatioRaw : null;

  let volumeComp: SignalComponent;
  if (volRatio !== null) {
    let volumePts = 7.5;
    if (volRatio > 1.2 && changePct > 0) volumePts = 13 + Math.min(2, (volRatio - 1.2) * 2);
    else if (volRatio >= 1.0) volumePts = 10;
    else if (volRatio < 0.7) volumePts = 5;

    volumeComp = {
      name: "Volume",
      points: Math.round(volumePts),
      maxPoints: 15,
      detail: `${volRatio.toFixed(2)}x average volume`,
      available: true,
    };
  } else {
    volumeComp = {
      name: "Volume",
      points: 0,
      maxPoints: 15,
      detail: "Average volume unavailable",
      available: false,
    };
  }

  // 4. Relative Strength / 52W Range (Max 20 pts) — requires real 52-week high/low or percentile52Week
  const percentileRaw = pickNum(derived.percentile52Week, explicitQuant?.percentile52Week, true);
  const percentile52 = percentileRaw !== null ? Math.round(percentileRaw) : null;

  let rsComp: SignalComponent;
  if (percentile52 !== null) {
    let rsPts = 10;
    if (percentile52 >= 70 && percentile52 <= 95) rsPts = 17 + ((percentile52 - 70) / 25) * 3;
    else if (percentile52 > 95) rsPts = 16;
    else if (percentile52 < 30) rsPts = 6;
    else rsPts = 8 + ((percentile52 - 30) / 40) * 6;

    rsComp = {
      name: "Relative Strength",
      points: Math.round(rsPts),
      maxPoints: 20,
      detail: `${percentile52}th percentile of 52-week corridor`,
      available: true,
    };
  } else {
    rsComp = {
      name: "Relative Strength",
      points: 0,
      maxPoints: 20,
      detail: "52-week range unavailable",
      available: false,
    };
  }

  // 5. Volatility (Max 15 pts) — single consistent annualized daily-return volatility scale
  const annualizedVolRaw = pickNum(derived.volatility, explicitQuant?.volatility);
  const annualizedVol = annualizedVolRaw !== null && annualizedVolRaw >= 0 ? annualizedVolRaw : null;

  let volComp: SignalComponent;
  if (annualizedVol !== null) {
    let volPts = 3;
    if (annualizedVol < 20) volPts = 14;
    else if (annualizedVol < 35) volPts = 11;
    else if (annualizedVol < 55) volPts = 8;
    else if (annualizedVol < 80) volPts = 5;

    volComp = {
      name: "Volatility",
      points: Math.round(volPts),
      maxPoints: 15,
      detail: `Annualized volatility ${annualizedVol.toFixed(1)}%`,
      available: true,
    };
  } else {
    volComp = {
      name: "Volatility",
      points: 0,
      maxPoints: 15,
      detail: "Volatility unavailable",
      available: false,
    };
  }

  const allComponents = [momentumComp, trendComp, volumeComp, rsComp, volComp];
  const availableComponents = allComponents.filter((c) => c.available);
  const availableMax = availableComponents.reduce((sum, c) => sum + c.maxPoints, 0);

  if (availableMax === 0) {
    return makeUnavailableSignal();
  }

  const availablePoints = availableComponents.reduce((sum, c) => sum + c.points, 0);
  const totalScore = Math.min(100, Math.max(0, Math.round((availablePoints / availableMax) * 100)));

  let label: DeterministicSignal["label"] = "NEUTRAL";
  if (totalScore >= 60) label = "BULLISH";
  else if (totalScore >= 40) label = "NEUTRAL";
  else if (totalScore >= 25) label = "CAUTION";
  else label = "BEARISH";

  return {
    score: totalScore,
    unavailable: false,
    label,
    momentum: momentumComp,
    trend: trendComp,
    volume: volumeComp,
    relativeStrength: rsComp,
    volatility: volComp,
  };
}

/**
 * Calculates freshness state from updated_at / last_updated ISO string
 */
export function getStockDataFreshness(lastUpdatedIso?: string | null): {
  status: "FRESH" | "DELAYED" | "STALE" | "UNAVAILABLE";
  label: string;
  badgeClass: string;
  ageText: string;
  minutesAgo: number;
} {
  if (!lastUpdatedIso) {
    return {
      status: "UNAVAILABLE",
      label: "UNAVAILABLE",
      badgeClass: "bg-neutral-800 text-neutral-400 border-neutral-700",
      ageText: "Unavailable",
      minutesAgo: 9999
    };
  }

  const date = new Date(lastUpdatedIso);
  if (isNaN(date.getTime())) {
    return {
      status: "UNAVAILABLE",
      label: "UNAVAILABLE",
      badgeClass: "bg-neutral-800 text-neutral-400 border-neutral-700",
      ageText: "Invalid timestamp",
      minutesAgo: 9999
    };
  }

  const now = Date.now();
  const ageMs = Math.max(0, now - date.getTime());
  const ageSec = Math.floor(ageMs / 1000);
  const minutesAgo = Math.floor(ageSec / 60);

  if (ageSec < 300) {
    const secText = ageSec < 60 ? `${ageSec} sec ago` : `${Math.floor(ageSec / 60)}m ${ageSec % 60}s ago`;
    return {
      status: "FRESH",
      label: "LIVE / FRESH",
      badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
      ageText: `Fresh · ${secText}`,
      minutesAgo
    };
  } else if (ageSec < 1800) {
    return {
      status: "DELAYED",
      label: "DELAYED",
      badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/40",
      ageText: `Delayed · ${minutesAgo} min ago`,
      minutesAgo
    };
  } else {
    return {
      status: "STALE",
      label: "STALE",
      badgeClass: "bg-blue-500/20 text-blue-300 border-blue-500/40",
      ageText: `Stale · ${minutesAgo > 60 ? Math.floor(minutesAgo / 60) + 'h ago' : minutesAgo + ' min ago'}`,
      minutesAgo
    };
  }
}

/**
 * Calculates current US Stock Market Open/Closed Status
 */
export function getMarketOpenStatus(): {
  isOpen: boolean;
  statusText: string;
  colorClass: string;
} {
  const now = new Date();
  const etString = now.toLocaleString("en-US", { timeZone: "America/New_York" });
  const etDate = new Date(etString);

  const day = etDate.getDay(); // 0 = Sun, 6 = Sat
  const hours = etDate.getHours();
  const minutes = etDate.getMinutes();
  const timeInMinutes = hours * 60 + minutes;

  const isWeekend = day === 0 || day === 6;

  const marketOpenMins = 9 * 60 + 30; // 9:30 AM ET
  const marketCloseMins = 16 * 60; // 4:00 PM ET
  const preMarketOpenMins = 4 * 60; // 4:00 AM ET
  const afterHoursCloseMins = 20 * 60; // 8:00 PM ET

  if (isWeekend) {
    return {
      isOpen: false,
      statusText: "MARKET CLOSED (Weekend)",
      colorClass: "bg-blue-500/20 text-blue-300 border-blue-500/40"
    };
  }

  if (timeInMinutes >= marketOpenMins && timeInMinutes < marketCloseMins) {
    return {
      isOpen: true,
      statusText: "MARKET OPEN (Live Session)",
      colorClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40 animate-pulse"
    };
  } else if (timeInMinutes >= preMarketOpenMins && timeInMinutes < marketOpenMins) {
    return {
      isOpen: false,
      statusText: "PRE-MARKET (Early Session)",
      colorClass: "bg-amber-500/20 text-amber-300 border-amber-500/40"
    };
  } else if (timeInMinutes >= marketCloseMins && timeInMinutes < afterHoursCloseMins) {
    return {
      isOpen: false,
      statusText: "AFTER-HOURS (Extended Session)",
      colorClass: "bg-purple-500/20 text-purple-300 border-purple-500/40"
    };
  } else {
    return {
      isOpen: false,
      statusText: "MARKET CLOSED",
      colorClass: "bg-blue-500/20 text-blue-300 border-blue-500/40"
    };
  }
}
