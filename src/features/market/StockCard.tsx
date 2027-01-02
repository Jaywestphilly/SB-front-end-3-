import React, { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence, PanInfo } from "motion/react";
import { StockTicker, PricePoint, ActiveSortBadge } from "../../types";
import { INITIAL_STOCKS } from "../../data/stocks";
import { getTickerSentiment } from "../../utils/sentiment";
import { formatChartTimestamp, formatYAxisTick, calculateCleanYAxisTicks } from "../../utils/chartFormatters";
import {
  Pin,
  Share2,
  Zap,
  Trash2,
  ChevronDown,
  ChevronUp,
  BarChart2,
  Maximize2,
  Star,
  Newspaper,
  ExternalLink,
  Loader2,
  DollarSign,
  Briefcase,
} from "lucide-react";
import { TrendSentimentVisualizer } from "../../components/TrendSentimentVisualizer";
import { LaserSparkline } from "../../components/ui/LaserSparkline";
import { CrystalFacetsOverlay } from "../../components/ui/CrystalSlab";
import { computeDeterministicSignal, getStockDataFreshness, getSBScoreColor } from "../../utils/signalCalculator";
import { triggerHaptic } from "../../utils/haptics";
import { useUserStore } from "../../stores/userStore";
import { useMarketStore } from "../../stores/marketStore";
import {
  getDataAgeText,
  formatQuoteDelayedLabel,
  getQuoteSessionInfo,
  hasValidMarketCap,
} from "../../utils/timeUtils";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

interface StockCardProps {
  stock: StockTicker;
  index?: number;
  onSelect: (stock: StockTicker) => void;
  onTogglePin: (symbol: string) => void;
  onShare: (stock: StockTicker) => void;
  onAiAnalyze: (stock: StockTicker) => void;
  onOpenNewsFeed?: () => void;
  onOpenBrokerages?: (stock: StockTicker) => void;
  onRemove?: (symbol: string) => void;
  isSyncing?: boolean;
  activeSortBadge?: ActiveSortBadge | null;
}

// Custom Chart Tooltip for Stock Card Area Chart
const CustomCandleTooltip = ({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: PricePoint & { open?: number; close?: number; high?: number; low?: number } }>;
}) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const isUp = (data.close ?? data.price) >= (data.open ?? data.price);
    const displayPrice = data.close ?? data.price;
    return (
      <div className="bg-[#072038]/68 border border-cyan-400/50 rounded-xl p-2.5 text-xs font-mono shadow-xl backdrop-blur-md z-50 text-white space-y-1">
        <div className="flex items-center justify-between gap-3 text-[10px] text-cyan-400 border-b border-cyan-900/60 pb-1 font-bold">
          <span>{data.time}</span>
          <span
            className={
              isUp
                ? "text-emerald-400 font-extrabold"
                : "text-red-400 font-extrabold"
            }
          >
            {isUp ? "▲ UP" : "▼ DOWN"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px]">
          <span className="text-neutral-400">
            Price:{" "}
            <strong className="text-white">${typeof displayPrice === 'number' ? displayPrice.toFixed(2) : displayPrice}</strong>
          </span>
          {data.volume && (
            <span className="text-neutral-400">
              Vol:{" "}
              <strong className="text-cyan-200">{data.volume.toLocaleString()}</strong>
            </span>
          )}
          {data.high && (
            <span className="text-neutral-400">
              High:{" "}
              <strong className="text-emerald-300">
                ${data.high.toFixed(2)}
              </strong>
            </span>
          )}
          {data.low && (
            <span className="text-neutral-400">
              Low:{" "}
              <strong className="text-red-300">${data.low.toFixed(2)}</strong>
            </span>
          )}
        </div>
      </div>
    );
  }
  return null;
};

// Generate Heikin-Ashi (平均足) Japanese Candlestick data points for smooth, clean, uniform trend visualization
const generateHeikinAshiCandlesticks = (
  stock: StockTicker,
  targetBars: number = 14
) => {
  const points = stock.history?.["1D"] || [];
  const rawBars: { open: number; close: number; high: number; low: number; time: string }[] = [];

  if (!points || points.length === 0) {
    const spark =
      stock.sparkline && stock.sparkline.length >= 2
        ? stock.sparkline
        : [];
    if (spark.length < 2) return [];
    const step = Math.max(1, Math.floor(spark.length / targetBars));
    for (let i = 0; i < spark.length; i += step) {
      const p = spark[i];
      const prev = i > 0 ? spark[i - step] ?? p : p;
      const open = prev;
      const close = p;
      rawBars.push({
        open,
        close,
        high: Math.max(open, close),
        low: Math.min(open, close),
        time: `T${i + 1}`,
      });
      if (rawBars.length >= targetBars) break;
    }
  } else {
    const chunkSize = Math.max(1, Math.floor(points.length / targetBars));
    for (let i = 0; i < points.length; i += chunkSize) {
      const chunk = points.slice(i, i + chunkSize);
      if (chunk.length === 0) continue;
      const open = chunk[0].price;
      const close = chunk[chunk.length - 1].price;
      const prices = chunk.map((p) => p.price);
      const maxP = Math.max(...prices);
      const minP = Math.min(...prices);
      const spread = Math.max(0.05, open * 0.002);
      rawBars.push({
        open,
        close,
        high: Math.max(maxP, open, close) + spread,
        low: Math.min(minP, open, close) - spread,
        time: chunk[chunk.length - 1].time || `T-${i + 1}`,
      });
      if (rawBars.length >= targetBars) break;
    }
  }

  // Convert Standard OHLC into Heikin-Ashi formulas:
  // HA-Close = (Open + High + Low + Close) / 4
  // HA-Open = (Prev HA-Open + Prev HA-Close) / 2
  const haCandles: {
    open: number;
    close: number;
    high: number;
    low: number;
    isUp: boolean;
    time: string;
  }[] = [];

  let prevHaOpen = rawBars.length > 0 ? (rawBars[0].open + rawBars[0].close) / 2 : 100;
  let prevHaClose = rawBars.length > 0 ? (rawBars[0].open + rawBars[0].high + rawBars[0].low + rawBars[0].close) / 4 : 100;

  for (let i = 0; i < rawBars.length; i++) {
    const raw = rawBars[i];
    const haClose = (raw.open + raw.high + raw.low + raw.close) / 4;
    const haOpen = i === 0 ? (raw.open + raw.close) / 2 : (prevHaOpen + prevHaClose) / 2;
    const isUp = haClose >= haOpen;

    // Authentic Japanese Heikin-Ashi wick logic:
    // Pure uptrend has flat base (no lower shadow), pure downtrend has flat top (no upper shadow)
    let haHigh = Math.max(raw.high, haOpen, haClose);
    let haLow = Math.min(raw.low, haOpen, haClose);

    if (isUp) {
      // In a strong uptrend, Heikin-Ashi candle has no lower shadow (flat bottom at haOpen)
      haLow = haOpen;
    } else {
      // In a strong downtrend, Heikin-Ashi candle has no upper shadow (flat top at haOpen)
      haHigh = haOpen;
    }

    haCandles.push({
      open: haOpen,
      close: haClose,
      high: haHigh,
      low: haLow,
      isUp,
      time: raw.time,
    });

    prevHaOpen = haOpen;
    prevHaClose = haClose;
  }

  return haCandles;
};

// Generate OHLC Candlestick data points for inline chart (24 equal buckets)
const generateCandlestickData = (
  stock: StockTicker,
  timeframe: "1D" | "1W" = "1D",
) => {
  const points = stock.history?.[timeframe] || [];
  let rawPrices: number[] = [];

  if (points && points.length >= 2) {
    rawPrices = points.map((p) => p.price);
  } else if (stock.sparkline && stock.sparkline.length >= 2) {
    rawPrices = stock.sparkline;
  } else {
    return [];
  }

  // Ensure we have at least 24 points via linear interpolation if raw dataset is shorter
  if (rawPrices.length < 24) {
    const interpolated: number[] = [];
    const len = rawPrices.length;
    for (let i = 0; i < 24; i++) {
      const pos = (i / 23) * (len - 1);
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const p1 = rawPrices[idx];
      const p2 = rawPrices[Math.min(len - 1, idx + 1)];
      interpolated.push(p1 + (p2 - p1) * frac);
    }
    rawPrices = interpolated;
  }

  // Aggregate intraday data into 24 equal buckets: open of first, max high, min low, close of last
  const totalPoints = rawPrices.length;
  const candles: {
    time: string;
    open: number;
    close: number;
    high: number;
    low: number;
    volume: number;
    isUp: boolean;
  }[] = [];

  for (let i = 0; i < 24; i++) {
    const startIdx = Math.floor((i * totalPoints) / 24);
    const endIdx = Math.floor(((i + 1) * totalPoints) / 24);
    const chunk = rawPrices.slice(startIdx, Math.max(startIdx + 1, endIdx));

    const open = chunk[0];
    const close = chunk[chunk.length - 1];
    let high = Math.max(...chunk);
    let low = Math.min(...chunk);

    if (high === low) {
      const spread = Math.max(0.01, open * 0.001);
      high = open + spread;
      low = open - spread;
    }

    candles.push({
      time: `T-${24 - i}`,
      open,
      close,
      high,
      low,
      volume: 0,
      isUp: close >= open,
    });
  }

  return candles;
};

interface StockHeadline {
  id: string;
  title: string;
  source: string;
  time: string;
  sentiment: "bullish" | "bearish" | "neutral";
  url?: string;
}

const fetchHeadlines = async (
  stock: StockTicker,
): Promise<StockHeadline[]> => {
  await new Promise((resolve) => setTimeout(resolve, 200));

  if (stock.headlines && stock.headlines.length > 0) {
    return stock.headlines.map((item, idx) => ({
      id: `hl-live-${idx}`,
      title: item.title,
      source: item.source || "SB Terminal",
      time: item.time || "Today",
      sentiment: (item.sentiment?.toLowerCase() === "positive" || item.sentiment?.toLowerCase() === "bullish" ? "bullish" : item.sentiment?.toLowerCase() === "negative" || item.sentiment?.toLowerCase() === "bearish" ? "bearish" : "neutral"),
      url: item.url,
    }));
  }

  if (stock.news && stock.news.length > 0) {
    return stock.news.slice(0, 3).map((item, idx) => ({
      id: `news-${idx}`,
      title: item.title,
      source: item.source || "SB Terminal",
      time: item.time || "Today",
      sentiment: (item.sentiment?.toLowerCase() === "positive" || item.sentiment?.toLowerCase() === "bullish" ? "bullish" : item.sentiment?.toLowerCase() === "negative" || item.sentiment?.toLowerCase() === "bearish" ? "bearish" : "neutral"),
      url: item.url,
    }));
  }

  const sentiment = getTickerSentiment(stock.symbol, stock);
  if (sentiment.headlines && sentiment.headlines.length > 0) {
    return sentiment.headlines.slice(0, 3).map((h) => ({
      id: h.id,
      title: h.title,
      source: h.source,
      time: h.timeAgo,
      sentiment: h.sentiment.toLowerCase() as "bullish" | "bearish" | "neutral",
      url: h.url,
    }));
  }

  return [];
};

// Volatility helper (real series only — never synthesizes ±2% bands)
const getStockVolatility = (stk: StockTicker): number => {
  const weekPrices = stk.history?.["1W"]?.map((p) => p.price).filter((p) => Number.isFinite(p) && p > 0);
  const sparkPrices = stk.sparkline?.filter((p) => Number.isFinite(p) && p > 0);
  const prices =
    weekPrices && weekPrices.length >= 2
      ? weekPrices
      : sparkPrices && sparkPrices.length >= 2
        ? sparkPrices
        : [];

  if (prices.length < 2) return 0;
  const min7d = Math.min(...prices);
  const max7d = Math.max(...prices);
  return min7d > 0 ? ((max7d - min7d) / min7d) * 100 : 0;
};

// Calculate sector averages statically using INITIAL_STOCKS
const SECTOR_VOLATILITY_AVERAGES = (() => {
  const sectors: Record<string, { total: number; count: number }> = {};
  if (typeof INITIAL_STOCKS !== "undefined" && Array.isArray(INITIAL_STOCKS)) {
    INITIAL_STOCKS.forEach((stk) => {
      const vol = getStockVolatility(stk);
      const cat = stk.category;
      if (!sectors[cat]) {
        sectors[cat] = { total: 0, count: 0 };
      }
      sectors[cat].total += vol;
      sectors[cat].count += 1;
    });
  }

  const averages: Record<string, number> = {};
  Object.keys(sectors).forEach((cat) => {
    averages[cat] = sectors[cat].total / (sectors[cat].count || 1);
  });
  return averages;
})();

export const StockCard: React.FC<StockCardProps> = React.memo(({
  stock,
  index = 0,
  onSelect,
  onTogglePin,
  onShare,
  onAiAnalyze,
  onOpenNewsFeed,
  onOpenBrokerages,
  onRemove,
  isSyncing,
  activeSortBadge = null,
}) => {
  const { marketDataUpdatedAt, marketDataIsStale, watchlistDataDensity } = useMarketStore();
  const [dragOffset, setDragOffset] = useState(0);
  const [isShaking, setIsShaking] = useState(false);
  const [hoveredCandleIdx, setHoveredCandleIdx] = useState<number | null>(null);
  const [priceFlashState, setPriceFlashState] = useState<"up" | "down" | null>(
    null,
  );
  const prevPriceRef = useRef<number>(stock?.price || 0);
  const { starredTickers, toggleStarredTicker } = useUserStore();
  const isStarred = starredTickers.includes(stock.symbol);

  // Detect live-only pending quote (never fabricate price or sparkline data)
  const isQuotePending = Boolean(stock.quotePending) || !stock.price || stock.price <= 0;

  // Glanceable metrics calculations (real values only — never fabricate 0.99/1.01, 0.72/1.28, or RSI 54)
  const oneDayPrices = !isQuotePending
    ? (stock.history?.["1D"]?.map((p) => p.price).filter((p) => p > 0) || [])
    : [];
  const cardDayLow =
    !isQuotePending && oneDayPrices.length >= 2
      ? Math.min(...oneDayPrices, stock.price)
      : null;
  const cardDayHigh =
    !isQuotePending && oneDayPrices.length >= 2
      ? Math.max(...oneDayPrices, stock.price)
      : null;
  const cardDayRangeSpan =
    cardDayLow !== null && cardDayHigh !== null ? Math.max(0.01, cardDayHigh - cardDayLow) : 0;
  const cardDayPosPct =
    cardDayLow !== null && cardDayHigh !== null && cardDayRangeSpan > 0
      ? Math.min(100, Math.max(0, ((stock.price - cardDayLow) / cardDayRangeSpan) * 100))
      : 0;
  const cardLow52 =
    !isQuotePending && typeof stock.low52 === "number" && stock.low52 > 0
      ? stock.low52
      : null;
  const cardHigh52 =
    !isQuotePending && typeof stock.high52 === "number" && stock.high52 > 0
      ? stock.high52
      : null;
  const cardRsi =
    !isQuotePending &&
    typeof stock.quantMetrics?.rsi14 === "number" &&
    Number.isFinite(stock.quantMetrics.rsi14)
      ? Number(stock.quantMetrics.rsi14.toFixed(1))
      : !isQuotePending && typeof stock.rsi === "number" && Number.isFinite(stock.rsi)
        ? Number(stock.rsi.toFixed(1))
        : null;

  const [saveSuccessToast, setSaveSuccessToast] = useState<string | null>(null);

  const handleQuickSaveToPortfolio = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic("success");
    try {
      const rawPositions = localStorage.getItem("stockbloc_portfolio_positions");
      let currentPositions: Array<{
        id: string;
        symbol: string;
        shares: number;
        avgCost: number;
        targetPrice?: number;
        notes?: string;
      }> = rawPositions ? JSON.parse(rawPositions) : [];

      const targetSym = stock.symbol.toUpperCase();
      const existingIdx = currentPositions.findIndex((p) => p.symbol.toUpperCase() === targetSym);

      if (existingIdx >= 0) {
        currentPositions[existingIdx] = {
          ...currentPositions[existingIdx],
          shares: currentPositions[existingIdx].shares + 1,
          notes: `Added 1 share from Watchlist (${new Date().toLocaleDateString()})`,
        };
      } else {
        currentPositions.push({
          id: `pos_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          symbol: targetSym,
          shares: 1,
          avgCost: stock.price,
          notes: `Saved from Watchlist (${new Date().toLocaleDateString()})`,
        });
      }

      localStorage.setItem("stockbloc_portfolio_positions", JSON.stringify(currentPositions));
      window.dispatchEvent(new Event("stockbloc_portfolio_updated"));

      setSaveSuccessToast(`Saved ${stock.symbol} to My Bloc Portfolio!`);
      setTimeout(() => setSaveSuccessToast(null), 2000);
    } catch (err) {
      console.error("Failed to save position", err);
    }
  };

  const ROBINHOOD_REFERRAL_URL = "https://join.robinhood.com/jumannc3";

  const handleQuickTradeRobinhood = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic("success");
    window.open(ROBINHOOD_REFERRAL_URL, "_blank");
  };

  const isPositive = (stock.changePercent ?? 0) >= 0;
  const isHighVolatility = Math.abs(stock.changePercent ?? 0) >= 3;

  const isGold =
    stock.theme === "gold" ||
    stock.theme === "golden" ||
    stock.cardColor === "gold" ||
    stock.cardColor === "golden" ||
    stock.color === "gold" ||
    stock.color === "golden" ||
    stock.symbol.toUpperCase() === "GLD" ||
    stock.symbol.toUpperCase() === "GOLD" ||
    stock.symbol.toUpperCase() === "XAU-USD" ||
    (typeof stock.name === "string" && stock.name.toLowerCase().includes("gold trust"));

  const isSilver =
    stock.theme === "silver" ||
    stock.cardColor === "silver" ||
    stock.color === "silver" ||
    stock.symbol.toUpperCase() === "SLV" ||
    stock.symbol.toUpperCase() === "SILVER" ||
    stock.symbol.toUpperCase() === "XAG-USD" ||
    (typeof stock.name === "string" && stock.name.toLowerCase().includes("silver trust"));

  const isCopper =
    stock.theme === "copper" ||
    stock.cardColor === "copper" ||
    stock.color === "copper" ||
    stock.symbol.toUpperCase() === "CPER" ||
    stock.symbol.toUpperCase() === "COPPER" ||
    stock.symbol.toUpperCase() === "HG=F" ||
    (typeof stock.name === "string" && stock.name.toLowerCase().includes("copper fund"));

  const isPurple =
    stock.theme === "purple" ||
    stock.cardColor === "purple" ||
    stock.color === "purple" ||
    stock.symbol.toUpperCase() === "DOT" ||
    stock.symbol.toUpperCase() === "DOT-USD" ||
    (typeof stock.name === "string" && stock.name.toLowerCase().includes("polkadot"));

  const isOrange =
    stock.theme === "orange" ||
    stock.theme === "bitcoin" ||
    stock.cardColor === "orange" ||
    stock.cardColor === "bitcoin" ||
    stock.color === "orange" ||
    stock.color === "bitcoin" ||
    stock.symbol.toUpperCase() === "BTC" ||
    stock.symbol.toUpperCase() === "BTC-USD" ||
    stock.symbol.toUpperCase() === "WBTC" ||
    stock.symbol.toUpperCase() === "IBIT" ||
    (typeof stock.name === "string" && (stock.name.toLowerCase().includes("bitcoin") || stock.name.toLowerCase().includes("btc")));

  // Unified dark smoked crystal card theme (strict palette: cyan/teal/emerald positive, crimson red true negative only)
  const cardTheme = useMemo(() => {
    const isLiveUpFlash = priceFlashState === "up";
    const isLiveDownFlash = priceFlashState === "down";

    if (isQuotePending) {
      const baseRgb = "56, 189, 248";
      const glowRgb = "0, 245, 212";
      return {
        isPositive: true,
        isCustom: false,
        baseRgb,
        glowRgb,
        background: `linear-gradient(145deg, rgba(8, 32, 52, 0.72) 0%, rgba(3, 14, 26, 0.78) 100%)`,
        borderColor: "rgba(56, 189, 248, 0.48)",
        boxShadow: `0 12px 32px -8px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(0, 245, 212, 0.34), inset 0 -1px 0 rgba(0, 0, 0, 0.72)`,
        cornerColor: "#38bdf8",
      };
    }

    if (isPositive) {
      const baseRgb = "0, 245, 212";
      const glowRgb = "0, 255, 157";
      const deepRgb = "6, 78, 89";

      return {
        isPositive: true,
        isCustom: false,
        baseRgb,
        glowRgb,
        background: `linear-gradient(145deg, rgba(8, 34, 52, 0.70) 0%, rgba(3, 15, 28, 0.78) 100%), radial-gradient(120% 120% at 24% -12%, rgba(${baseRgb}, 0.16) 0%, rgba(${deepRgb}, 0.22) 46%, rgba(3, 12, 22, 0.74) 100%)`,
        borderColor: isLiveUpFlash
          ? "rgba(0, 255, 157, 0.95)"
          : stock.isPinned
            ? "rgba(0, 245, 212, 0.82)"
            : "rgba(0, 245, 212, 0.42)",
        boxShadow: stock.isPinned
          ? `0 16px 44px -6px rgba(0, 0, 0, 0.84), inset 0 1px 1.5px 0 rgba(0, 245, 212, 0.44), inset 0 -1px 1px 0 rgba(0, 0, 0, 0.78), 0 0 24px -4px rgba(${glowRgb}, 0.32)`
          : isLiveUpFlash
            ? `0 16px 44px -6px rgba(0, 0, 0, 0.84), inset 0 1px 2px 0 rgba(0, 255, 157, 0.54), 0 0 30px -2px rgba(${glowRgb}, 0.48)`
            : `0 12px 32px -6px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(0, 245, 212, 0.30), inset 0 -1px 0 rgba(0, 0, 0, 0.72), 0 0 18px -6px rgba(${baseRgb}, 0.20)`,
        cornerColor: stock.isPinned ? "#00ff9d" : "#00f5d4",
      };
    } else {
      const baseRgb = "244, 63, 94";
      const glowRgb = "251, 113, 133";
      const deepRgb = "127, 29, 29";

      return {
        isPositive: false,
        isCustom: false,
        baseRgb,
        glowRgb,
        background: `linear-gradient(145deg, rgba(22, 16, 30, 0.72) 0%, rgba(6, 12, 22, 0.78) 100%), radial-gradient(120% 120% at 24% -12%, rgba(${baseRgb}, 0.14) 0%, rgba(${deepRgb}, 0.18) 48%, rgba(4, 10, 20, 0.75) 100%)`,
        borderColor: isLiveDownFlash
          ? "rgba(251, 113, 133, 0.95)"
          : stock.isPinned
            ? "rgba(244, 63, 94, 0.82)"
            : "rgba(244, 63, 94, 0.38)",
        boxShadow: stock.isPinned
          ? `0 16px 44px -6px rgba(0, 0, 0, 0.9), inset 0 1px 1.5px 0 rgba(251, 113, 133, 0.42), inset 0 -1px 1px 0 rgba(0, 0, 0, 0.95), 0 0 24px -4px rgba(${baseRgb}, 0.32)`
          : isLiveDownFlash
            ? `0 16px 44px -6px rgba(0, 0, 0, 0.9), inset 0 1px 2px 0 rgba(251, 113, 133, 0.52), 0 0 30px -2px rgba(${baseRgb}, 0.44)`
            : `0 12px 32px -6px rgba(0, 0, 0, 0.88), inset 0 1px 0 rgba(244, 63, 94, 0.26), inset 0 -1px 0 rgba(0, 0, 0, 0.92), 0 0 18px -6px rgba(${baseRgb}, 0.16)`,
        cornerColor: "#fb7185",
      };
    }
  }, [isPositive, isQuotePending, stock.isPinned, priceFlashState]);

  // Real relative volume only — never synthesize 1.0x when average volume is unavailable
  const volatilityOverlay = useMemo(() => {
    const ratio =
      typeof stock.volumeVsAvgRatio === "number" &&
      Number.isFinite(stock.volumeVsAvgRatio) &&
      stock.volumeVsAvgRatio > 0
        ? stock.volumeVsAvgRatio
        : stock.volumeNum &&
            stock.avgVolumeNum &&
            stock.volumeNum > 0 &&
            stock.avgVolumeNum > 0
          ? stock.volumeNum / stock.avgVolumeNum
          : null;

    if (ratio === null) {
      return {
        relVolText: null as string | null,
        relVolColor: "text-slate-500",
        relVolValue: null as number | null,
      };
    }

    let text = `${ratio.toFixed(1)}x`;
    let textColor = "text-cyan-400/80";
    if (ratio >= 1.5) {
      text = `${ratio.toFixed(1)}x (High)`;
      textColor = "text-sky-300";
    } else if (ratio >= 1.15) {
      text = `${ratio.toFixed(1)}x (Elevated)`;
      textColor = "text-cyan-300";
    } else if (ratio <= 0.75) {
      text = `${ratio.toFixed(1)}x (Light)`;
      textColor = "text-emerald-400";
    } else {
      text = `${ratio.toFixed(1)}x`;
    }

    return {
      relVolText: text,
      relVolColor: textColor,
      relVolValue: ratio,
    };
  }, [stock]);

  // Trigger subtle green/red background flash animation and haptic/shake on live price updates during sync
  useEffect(() => {
    if (prevPriceRef.current !== stock.price) {
      const isUp = stock.price > prevPriceRef.current;
      const priceDiffPercent =
        Math.abs((stock.price - prevPriceRef.current) / (prevPriceRef.current || 1)) *
        100;

      setPriceFlashState(isUp ? "up" : "down");
      const flashTimer = setTimeout(() => {
        setPriceFlashState(null);
      }, 1200);

      if (priceDiffPercent >= 3 || isHighVolatility) {
        setIsShaking(true);
        triggerHaptic("warning");
        const shakeTimer = setTimeout(() => setIsShaking(false), 800);
        prevPriceRef.current = stock.price;
        return () => {
          clearTimeout(shakeTimer);
          clearTimeout(flashTimer);
        };
      }

      prevPriceRef.current = stock.price;
      return () => clearTimeout(flashTimer);
    }
  }, [stock.price, stock.changePercent, isHighVolatility]);

  // Volumetric Laser Sparkline (pure SVG; real price core + 2 faint decorative refraction filaments)
  const renderSparkline = (variant: "inline" | "portrait" = "inline") => {
    const dayHistoryPrices = !isQuotePending
      ? stock.history?.["1D"]?.map((p) => p.price).filter((p) => typeof p === "number" && p > 0)
      : [];
    const liveSpark = !isQuotePending
      ? (stock.sparkline || []).filter((p) => typeof p === "number" && p > 0)
      : [];
    const rawData =
      dayHistoryPrices && dayHistoryPrices.length >= 2
        ? dayHistoryPrices
        : liveSpark.length >= 2
          ? liveSpark
          : [];

    return (
      <LaserSparkline
        symbol={stock.symbol}
        prices={rawData}
        previousClose={stock.previousClose}
        isPositive={stock.changePercent >= 0}
        isQuotePending={isQuotePending}
        lastUpdatedIso={stock.lastUpdatedIso}
        variant={variant}
        onClick={(e) => {
          e.stopPropagation();
          triggerHaptic("selection");
          onSelect(stock);
        }}
      />
    );
  };

  // Reset any horizontal swipe offset immediately when the user scrolls vertically
  useEffect(() => {
    if (dragOffset === 0) return;
    const resetOnScroll = () => setDragOffset(0);
    window.addEventListener("scroll", resetOnScroll, { passive: true });
    return () => window.removeEventListener("scroll", resetOnScroll);
  }, [dragOffset]);

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    const isIntentionalHorizontal =
      Math.abs(info.offset.x) > Math.abs(info.offset.y) * 1.8;

    if (!isIntentionalHorizontal) {
      setDragOffset(0);
      return;
    }

    if (info.offset.x < -175 && onRemove) {
      if (stock.isPinned) {
        setIsShaking(true);
        triggerHaptic("warning");
        setTimeout(() => setIsShaking(false), 500);
        setDragOffset(0);
        return;
      }
      // Full swipe-to-delete threshold reached
      triggerHaptic("warning");
      onRemove(stock.symbol);
    } else if (info.offset.x < -88) {
      // Reveal action buttons including red Remove button
      setDragOffset(onRemove ? -210 : -130);
      triggerHaptic("medium");
    } else if (info.offset.x > 72) {
      triggerHaptic("selection");
      onTogglePin(stock.symbol);
      setDragOffset(0);
    } else {
      setDragOffset(0);
    }
  };

  // Determine performance category for crystal glow (strictly bullish/surge/bearish — zero orange/gold/copper/purple)
  const getPerformanceHoloClass = (changePct: number, category?: string) => {
    if (changePct >= 3.0 || category === "tsunami") {
      return "holo-card-surge";
    }
    if (changePct >= 0) {
      return "holo-card-bullish";
    }
    return "holo-card-bearish";
  };

  const holoGlowClass = getPerformanceHoloClass(
    stock.changePercent,
    stock.category,
  );
  const isGoldIdentity = stock.symbol.trim().toUpperCase() === "GLD";

  return (
    <div className="sb-crystal-card-depth w-full min-w-0 h-full flex">
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{
        duration: 0.22,
        delay: Math.min(index * 0.015, 0.12),
        ease: [0.16, 1, 0.3, 1],
      }}
      className="StockCard sb-crystal-card-shell relative w-full max-w-full min-w-0 h-full overflow-hidden select-none group/card-wrapper"
    >
      {/* Hidden Swipe Actions Background - Only visible during swipe to prevent bleed-through */}
      <div 
        className="absolute inset-y-0 right-0 flex items-center gap-1.5 pr-2 z-0 transition-opacity duration-150"
        style={{
          opacity: Math.max(0, Math.min(1, (Math.abs(dragOffset) - 15) / 35)),
          pointerEvents: Math.abs(dragOffset) > 20 ? "auto" : "none",
        }}
      >
        <button
          onClick={handleQuickSaveToPortfolio}
          className="w-9 h-9 bg-[#08243a]/58 border border-[#00ff9d]/45 text-[#00ff9d] flex items-center justify-center hover:bg-emerald-950/65 active:scale-95 transition-all cursor-pointer shadow-md shadow-emerald-500/20"
          title="Save 1 Share to Portfolio Tracker"
        >
          <Briefcase className="w-4 h-4 text-[#00ff9d]" />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic("selection");
            onShare(stock);
            setDragOffset(0);
          }}
          className="w-9 h-9 bg-[#08243a]/58 border border-[#00f5d4]/35 text-cyan-200 flex items-center justify-center hover:bg-cyan-950/60 active:scale-95 transition-all"
          title="Share Card"
        >
          <Share2 className="w-4 h-4 text-[#00f5d4]" />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic("selection");
            onTogglePin(stock.symbol);
            setDragOffset(0);
          }}
          className={`w-9 h-9 border flex items-center justify-center active:scale-95 transition-all ${
            stock.isPinned
              ? "bg-cyan-500/25 text-[#00f5d4] border-cyan-400/50"
              : "bg-[#08243a]/58 text-slate-200 border-[#00f5d4]/30"
          }`}
          title="Pin Stock"
        >
          <Pin className="w-4 h-4" />
        </button>
        {onRemove && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (stock.isPinned) {
                setIsShaking(true);
                triggerHaptic("warning");
                setTimeout(() => setIsShaking(false), 500);
                return;
              }
              triggerHaptic("warning");
              onRemove(stock.symbol);
              setDragOffset(0);
            }}
            className="h-9 px-3 bg-rose-700 hover:bg-rose-600 text-white font-extrabold text-xs border border-rose-400/45 flex items-center gap-1.5 active:scale-95 transition-all shadow-lg cursor-pointer"
            title="Remove from Watchlist"
          >
            <Trash2 className="w-3.5 h-3.5 text-white" />
            <span>Remove</span>
          </button>
        )}
      </div>

      {/* Main Draggable Frosted Obsidian Crystal Pod */}
      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: onRemove ? -220 : -130, right: 0 }}
        dragElastic={0.08}
        onDragEnd={handleDragEnd}
        whileHover={{
          scale: 1.005,
          y: -1.5,
          transition: { type: "spring", stiffness: 460, damping: 24 },
        }}
        whileTap={{
          scale: 0.99,
          transition: { type: "spring", stiffness: 550, damping: 18 },
        }}
        animate={{ x: dragOffset }}
        transition={{ type: "spring", stiffness: 400, damping: 28 }}
        onClick={() => {
          triggerHaptic("light");
          if (stock.isPinned) {
            setIsShaking(true);
            setTimeout(() => setIsShaking(false), 500);
          }
          if (dragOffset !== 0) {
            setDragOffset(0);
          } else {
            onSelect(stock);
          }
        }}
        data-testid={`stock-card-crystal-${stock.symbol}`}
        className={`xeno-watchlist-pod sb-crystal-card sb-x-card touch-pan-y ${
          isQuotePending
            ? "sb-crystal-card--pending"
            : isPositive
              ? "sb-crystal-card--positive"
              : "sb-crystal-card--bearish"
        } ${isGoldIdentity ? "sb-crystal-card--gold-id" : ""} relative z-10 w-full h-full px-4 sm:px-5 lg:px-4 xl:px-5 py-3.5 sm:py-3.5 StockCard-pad transition-all duration-200 cursor-pointer overflow-hidden ${holoGlowClass} ${
          stock.isPinned ? "ring-1 ring-[#00f5d4]/65" : ""
        } ${
          isShaking ? "ring-2 ring-cyan-300 bg-cyan-950/20 animate-shake-card" : ""
        } ${
          priceFlashState === "up"
            ? "price-flash-up"
            : priceFlashState === "down"
              ? "price-flash-down"
              : ""
        } ${isSyncing ? "glitch-border-refresh terminal-refresh-flash" : ""}`}
        style={{
          background: cardTheme.background,
          borderColor: cardTheme.borderColor,
          boxShadow: cardTheme.boxShadow,
        }}
      >
        {/* Carved 3D Mineral-Crystal Frame + Precision SVG Prism Bevel & Specular Ridge */}
        <CrystalFacetsOverlay variant="card" />

        {/* Subtle bottom caustic reflection pool inside lower crystal slab edge */}
        <div
          aria-hidden="true"
          className="sb-crystal-card-caustic pointer-events-none absolute inset-x-4 bottom-0 h-7 z-[1]"
        />

        {/* Subtle Live Price Update Background Flash Animation Overlay */}
        <AnimatePresence>
          {priceFlashState && !isQuotePending && (
            <motion.div
              key={`price-flash-bg-${priceFlashState}-${stock.price}`}
              initial={{ opacity: 0.85 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
              className={`absolute inset-0 pointer-events-none z-0 rounded-[inherit] ${
                priceFlashState === "up"
                  ? "bg-gradient-to-r from-[#00f5d4]/30 via-[#00ff9d]/20 to-cyan-500/30 price-flash-bg-green"
                  : "bg-gradient-to-r from-rose-500/30 via-rose-600/20 to-rose-700/30 price-flash-bg-red"
              }`}
            />
          )}
        </AnimatePresence>

        {saveSuccessToast && (
          <div className="absolute inset-x-0 top-0 z-30 bg-[#06323a]/68 border-b border-[#00ff9d]/70 text-[#00ff9d] text-xs font-mono font-bold py-1 px-3 flex items-center justify-between shadow-lg">
            <div className="flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-[#00ff9d] animate-bounce" />
              <span>{saveSuccessToast}</span>
            </div>
            <span className="text-[10px] text-[#00f5d4] font-bold uppercase">[ MY BLOC ]</span>
          </div>
        )}

        <div className="relative z-10 flex items-center justify-between w-full gap-2 sm:gap-2.5 min-h-[68px] sm:min-h-[82px]">
          {/* Region 1: Left Ticker Shard (Ticker, Live Beacon, SB Score Gem & Company Subtitle) */}
          <div className="flex flex-col flex-1 min-w-0 sm:flex-initial sm:w-[35%] lg:w-[37%] pr-1 sm:pr-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerHaptic("selection");
                    toggleStarredTicker(stock.symbol);
                  }}
                  className={`flex items-center justify-center shrink-0 transition-all hover:scale-110 active:scale-95 ${
                    isStarred
                      ? "text-[#00f5d4] drop-shadow-[0_0_8px_rgba(0,245,212,0.85)]"
                      : "text-[#B8D6F4] hover:text-[#00f5d4]"
                  }`}
                  title={isStarred ? "Remove from My Bloc" : "Add to My Bloc"}
                >
                  <Star className={`w-3.5 h-3.5 ${isStarred ? "fill-[#00f5d4]" : ""}`} />
                </button>

                {/* Pulsing Live-Node Telemetry Beacon */}
                <span
                  className="relative flex h-2 w-2 shrink-0"
                  title={
                    isQuotePending
                      ? formatQuoteDelayedLabel(stock.lastUpdatedIso)
                      : "Live Quote Telemetry Node Connected"
                  }
                >
                  {!isQuotePending && (
                    <span
                      className={`xeno-beacon-ring absolute inline-flex h-full w-full rounded-full ${
                        isPositive ? "bg-[#00f5d4]" : "bg-rose-400"
                      }`}
                    />
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      isQuotePending
                        ? "bg-sky-400 shadow-[0_0_8px_#38bdf8]"
                        : isPositive
                          ? "bg-[#00ff9d] shadow-[0_0_8px_#00f5d4]"
                          : "bg-rose-400 shadow-[0_0_8px_#fb7185]"
                    }`}
                  />
                </span>

                <span
                  className={`font-display font-extrabold text-[18px] min-[380px]:text-[19px] sm:text-[18.5px] xl:text-[20px] tracking-[0.05em] leading-tight whitespace-nowrap ${
                    isSyncing
                      ? "glitch-text-refresh text-[#7dd3fc]"
                      : isGoldIdentity
                        ? "sb-glow-gold"
                        : "sb-glow-ticker"
                  }`}
                >
                  ${stock.symbol}
                </span>
              </div>

              {!isQuotePending ? (
                (() => {
                  const signal = computeDeterministicSignal(stock);
                  if (signal.unavailable || signal.score === null) {
                    return null;
                  }
                  const sbStyle = getSBScoreColor(signal.score);
                  return (
                    <div
                      className={`sb-crystal-gem-pill sb-x-chip inline-flex items-center gap-1 px-2 border tabular-telemetry ${sbStyle.badgeClass}`}
                      title={`SB Score: ${signal.score}/100 (${sbStyle.tier} - ${sbStyle.tierDescription}) • 1D: ${signal.momentum.detail} • 52W: ${signal.relativeStrength.detail}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${sbStyle.dotClass}`} />
                      <span className={`text-[9.5px] font-martian font-black tracking-tight ${sbStyle.textClass}`}>
                        SB {signal.score}
                      </span>
                    </div>
                  );
                })()
              ) : (
                <span className="sb-crystal-gem-pill sb-x-chip inline-flex items-center gap-1 px-2 border border-sky-400/55 bg-sky-900/45 text-[#DCEBFF] text-[9px] font-mono font-bold tracking-wider uppercase">
                  IPO LIVE
                </span>
              )}

              {stock.symbol.toUpperCase() === "SPCX" && (
                <span className="sb-crystal-gem-pill sb-x-chip px-2 bg-emerald-900/45 text-emerald-200 border border-emerald-400/50 text-[9px] font-alien-hud flex items-center gap-1">
                  <Star className="w-2.5 h-2.5 fill-emerald-300 text-emerald-300" />
                  TOP CONVICTION
                </span>
              )}
              {isHighVolatility && !isQuotePending && (
                <span
                  title="High Volatility (>3% movement)"
                  className="sb-crystal-gem-pill sb-x-chip text-[9px] text-cyan-100 font-black bg-cyan-900/45 px-1.5 border border-cyan-400/55 flex items-center justify-center"
                >
                  <Zap className="w-2.5 h-2.5 text-[#00f5d4] fill-current" />
                </span>
              )}
            </div>
            <span className="text-[11.5px] font-semibold font-sans truncate mt-1 text-[#C6DFF6] drop-shadow-[0_1px_2px_rgba(1,6,14,0.92)]">
              {stock.name}
              {isQuotePending && stock.symbol.toUpperCase() === "ANT"
                ? " · Nasdaq"
                : ""}
            </span>
          </div>

          {/* Region 2: Center Volumetric Laser Sparkline Pane — shown on >=640px (tablet/desktop) */}
          <div className="hidden sm:flex flex-1 min-w-[96px] items-center justify-center px-2 lg:px-2.5 overflow-visible">
            <div className="sb-crystal-waveguide-well w-full flex items-center justify-center px-2 py-0.5">
              {renderSparkline("inline")}
            </div>
          </div>

          {/* Region 3: Right Price Shard (Live Price, Carved 1D Gemstone Pill, Quote Session) */}
          <div className="flex flex-col items-end justify-center shrink-0 pl-1 sm:pl-1.5 tabular-nums-strict whitespace-nowrap sm:w-[32%] lg:w-[33%]">
            {isQuotePending ? (
              <>
                <span className="font-mono font-bold text-[12.5px] min-[380px]:text-[13.5px] tracking-wide text-[#BAE6FD] leading-tight whitespace-nowrap">
                  Quote delayed
                </span>
                <div className="shrink-0 px-2 py-0.5 mt-1 font-mono text-[10px] bg-[#08263d]/50 text-[#DCEBFF] border border-sky-400/35 whitespace-nowrap">
                  {stock.lastUpdatedIso
                    ? formatQuoteDelayedLabel(stock.lastUpdatedIso).replace(/^Quote delayed\s*·\s*/i, "")
                    : "No recent quote"}
                </div>
              </>
            ) : (
              <>
                <span
                  className={`sb-glow-price font-extrabold text-[21px] min-[380px]:text-[22px] sm:text-[21.5px] xl:text-[23px] tracking-[0.01em] leading-tight whitespace-nowrap ${
                    isSyncing ? "glitch-text-refresh text-[#67e8f9]" : "text-white"
                  }`}
                >
                  $
                  {stock.price >= 1000
                    ? stock.price.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    : stock.price.toFixed(2)}
                </span>
                <div
                  className={`sb-crystal-gem-pill sb-x-chip shrink-0 px-2.5 mt-1 font-mono tabular-nums-strict font-extrabold text-[11px] tracking-tight transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                    isPositive
                      ? "bg-[#063a2e]/58 sb-glow-emerald shadow-[0_0_12px_rgba(16,185,129,0.34)]"
                      : "bg-[#4c1024]/60 sb-glow-crimson shadow-[0_0_12px_rgba(244,63,94,0.36)]"
                  } ${isSyncing ? "glitch-text-refresh" : ""}`}
                >
                  <span className="text-[9px] font-bold text-current/80 mr-0.5">1D</span>
                  <span>
                    {isPositive ? "+" : ""}
                    {stock.changePercent.toFixed(2)}%
                  </span>
                </div>
                {(() => {
                  const sessionInfo = getQuoteSessionInfo(
                    stock.lastUpdatedIso || useMarketStore.getState().marketDataUpdatedAt,
                    { symbol: stock.symbol }
                  );
                  return (
                    <span
                      data-testid="stock-card-quote-session"
                      className="text-[9.5px] font-mono sb-ink-secondary mt-1 text-right leading-tight whitespace-nowrap"
                    >
                      {sessionInfo.isTodayEt ? "Live" : "Last Close"} · {sessionInfo.asOfEt}
                    </span>
                  );
                })()}
                {stock.volume && stock.volume !== "N/A" && stock.volume !== "—" && (
                  <span
                    className={`${
                      watchlistDataDensity === "detailed" ? "hidden sm:inline" : "inline"
                    } text-[10px] font-mono font-bold text-[#7dd3fc] mt-0.5 drop-shadow-[0_1px_3px_rgba(2,6,14,0.9)]`}
                  >
                    VOL {stock.volume}
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* Active Matrix Sort Crystal Chip: displays real sorted metric, value, rank, freshness & source (no cutoff) */}
        {activeSortBadge && (
          <div
            data-testid="stock-card-active-sort-chip"
            data-sort-field={activeSortBadge.field}
            data-sort-available={activeSortBadge.available ? "true" : "false"}
            className={`sb-sort-metric-chip relative z-10 mt-2 px-2.5 py-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] font-mono leading-snug ${
              activeSortBadge.available
                ? "sb-sort-metric-chip--live"
                : "sb-sort-metric-chip--unavailable"
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
              {activeSortBadge.available && activeSortBadge.rank !== null ? (
                <span
                  data-testid="stock-card-sort-rank"
                  className="font-black text-[#00f5d4] tabular-nums shrink-0"
                >
                  #{activeSortBadge.rank}
                </span>
              ) : (
                <span
                  data-testid="stock-card-sort-rank"
                  className="font-bold text-[#94A3B8] uppercase tracking-wider shrink-0"
                >
                  UNRANKED
                </span>
              )}
              <span className="text-[#93C5FD] uppercase font-bold tracking-[0.06em] shrink-0">
                {activeSortBadge.label}
              </span>
              <span
                data-testid="stock-card-sort-value"
                className={`font-black tabular-nums ${
                  activeSortBadge.available ? "text-white" : "text-[#94A3B8]"
                }`}
              >
                {activeSortBadge.available && activeSortBadge.value
                  ? activeSortBadge.value
                  : activeSortBadge.unavailableLabel || "Data unavailable"}
              </span>
              {activeSortBadge.available && activeSortBadge.detailLabel && (
                <span
                  data-testid="stock-card-sort-detail"
                  className="text-[9.5px] text-[#93C5FD]/90 tabular-nums"
                >
                  ({activeSortBadge.detailLabel})
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[9.5px] min-w-0">
              <span
                data-testid="stock-card-sort-freshness"
                className={
                  activeSortBadge.isStale
                    ? "text-[#fda4af] font-bold whitespace-nowrap"
                    : "text-[#67f8c3] font-bold whitespace-nowrap"
                }
              >
                {activeSortBadge.freshnessLabel}
              </span>
              <span aria-hidden="true" className="text-sky-300/40">
                ·
              </span>
              <span
                data-testid="stock-card-sort-source"
                className="text-[#BAE6FD]/85 whitespace-nowrap"
              >
                {activeSortBadge.sourceLabel}
              </span>
            </div>
          </div>
        )}

        {/* Portrait (<640px — covers 390, 412, 430, 440px phones) Lower Fractured Crystal Sparkline Pane */}
        <div
          data-testid="stock-card-portrait-sparkline-strip"
          className="sb-crystal-waveguide-well relative z-10 flex sm:hidden w-full items-center justify-center mt-2 px-1.5 py-0.5 overflow-visible"
        >
          {renderSparkline("portrait")}
        </div>

        {/* Glanceable Bottom Telemetry Strip */}
        {watchlistDataDensity === "detailed" && (
          <div
            data-testid="stock-card-bottom-telemetry"
            className="relative z-10 mt-2 pt-1.5 sm:mt-2.5 sm:pt-2 border-t border-sky-300/25 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10.5px] font-mono text-[#C4DEF6] drop-shadow-[0_1px_2px_rgba(1,6,14,0.94)] select-none tabular-telemetry"
          >
            {isQuotePending ? (
              <>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[8.5px] text-[#8BB4DC] uppercase font-bold tracking-wider">
                    STATUS
                  </span>
                  <span className="text-[#BAE6FD] font-bold">
                    Awaiting Live Quote Tick
                  </span>
                </div>
                {stock.symbol.toUpperCase() === "ANT" && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[8.5px] text-[#8BB4DC] uppercase font-bold tracking-wider">
                      DEBUT
                    </span>
                    <span className="text-[#DCEBFF] font-bold">
                      IPO $83 · Nov 19 Close $97.17 (+17%)
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[8.5px] text-[#8BB4DC] uppercase font-bold tracking-wider">
                    VOL
                  </span>
                  <span className="text-[#DCEBFF] font-bold">Pending</span>
                </div>
                <div className="hidden sm:flex items-center gap-1 shrink-0">
                  <span className="text-[8.5px] text-[#8BB4DC] uppercase font-bold tracking-wider">
                    RSI
                  </span>
                  <span className="text-[#9CB8D8] font-bold">—</span>
                </div>
              </>
            ) : (
              <>
                {/* 24H Range with Mini Progress Track — shown only when real intraday range exists */}
                {cardDayLow !== null && cardDayHigh !== null && (
                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    title={`Session Range: Low $${cardDayLow.toFixed(2)} - High $${cardDayHigh.toFixed(2)}`}
                  >
                    <span className="text-[8.5px] text-[#8BB4DC] font-sans uppercase font-bold tracking-wider">
                      24H
                    </span>
                    <span className="text-[#DCEBFF] font-bold">${cardDayLow.toFixed(1)}</span>
                    <div className="w-12 h-1.5 bg-[#061c30]/55 overflow-hidden relative mx-0.5 border border-sky-300/35">
                      <div
                        className="h-full bg-gradient-to-r from-[#38bdf8] via-[#00f5d4] to-[#10b981]"
                        style={{ width: `${cardDayPosPct}%` }}
                      />
                    </div>
                    <span className="text-[#DCEBFF] font-bold">${cardDayHigh.toFixed(1)}</span>
                  </div>
                )}

                {/* Volume & Real Relative Volume Multiplier */}
                {stock.volume && stock.volume !== "N/A" && stock.volume !== "—" && (
                  <div
                    className="flex items-center gap-1 shrink-0"
                    title={`Volume: ${stock.volume}${volatilityOverlay.relVolText ? ` (RelVol: ${volatilityOverlay.relVolText})` : ""}`}
                  >
                    <span className="text-[9px] text-[#93DCFF] font-sans uppercase font-extrabold tracking-wider">
                      VOL
                    </span>
                    <span className="text-[#72F5FF] font-extrabold drop-shadow-[0_1px_3px_rgba(1,6,14,0.96)]">{stock.volume}</span>
                    {volatilityOverlay.relVolText && (
                      <span className="text-[#DCF2FF] text-[9.5px] font-bold">
                        ({volatilityOverlay.relVolText})
                      </span>
                    )}
                  </div>
                )}

                {/* Market Cap — hidden whenever value is missing or placeholder */}
                {hasValidMarketCap(stock.marketCap) && (
                  <div
                    data-testid="stock-card-market-cap"
                    className="hidden min-[380px]:flex items-center gap-1 shrink-0"
                    title={`Market Cap: ${stock.marketCap}`}
                  >
                    <span className="text-[9px] text-[#9AC4E8] font-sans uppercase font-extrabold tracking-wider">
                      CAP
                    </span>
                    <span className="text-[#EFF8FF] font-extrabold">{stock.marketCap}</span>
                  </div>
                )}

                {/* P/E Ratio */}
                {stock.peRatio && stock.peRatio !== "N/A" && (
                  <div
                    className="hidden sm:flex items-center gap-1 shrink-0"
                    title={`P/E Ratio: ${stock.peRatio}`}
                  >
                    <span className="text-[9px] text-[#9AC4E8] font-sans uppercase font-extrabold tracking-wider">
                      P/E
                    </span>
                    <span className="text-[#DCF2FF] font-bold">{stock.peRatio}</span>
                  </div>
                )}

                {/* 52W Range — shown only when real 52-week bounds are available */}
                {cardLow52 !== null && cardHigh52 !== null && (
                  <div
                    className="hidden md:flex items-center gap-1 shrink-0"
                    title={`52-Week Range: $${cardLow52.toFixed(2)} - $${cardHigh52.toFixed(2)}`}
                  >
                    <span className="text-[9px] text-[#9AC4E8] font-sans uppercase font-extrabold tracking-wider">
                      52W
                    </span>
                    <span className="text-[#E6F4FF] font-semibold">
                      ${cardLow52.toFixed(0)} - ${cardHigh52.toFixed(0)}
                    </span>
                  </div>
                )}

                {/* Technical RSI */}
                {cardRsi !== null && (
                  <div
                    className="flex items-center gap-1 shrink-0"
                    title={`RSI (14): ${cardRsi}`}
                  >
                    <span className="text-[9px] text-[#9AC4E8] font-sans uppercase font-extrabold tracking-wider">
                      RSI
                    </span>
                    <span
                      className={`font-black ${
                        cardRsi >= 70
                          ? "text-[#fda4af]"
                          : cardRsi <= 30
                            ? "text-[#5ef6bd]"
                            : "text-[#E6F6FF]"
                      }`}
                    >
                      {cardRsi}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </motion.div>
    </motion.div>
    </div>
  );
});
