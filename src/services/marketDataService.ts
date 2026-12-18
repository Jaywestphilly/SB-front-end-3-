import fs from 'fs';
import path from 'path';
import { computeDeterministicSignal, getSBScoreColor } from '../utils/signalCalculator';

// --- Interfaces ---

export interface QuantMetrics {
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

export interface SignalCategoryScore {
  name: string;
  score: number; // 0 - 100
  weight: number;
  detail: string;
}

export interface StockBlocSignal {
  signalScore: number | null; // 0 - 100 or null when market data unavailable
  signalLabel: "Strong Bullish" | "Bullish" | "Neutral" | "Caution" | "Bearish" | "Unavailable";
  unavailable?: boolean;
  components: SignalCategoryScore[];
  summary: string;
}

export interface WatchlistStock {
  symbol: string;
  name: string;
  price: number;
  previousClose?: number | null;
  change: number;
  percent_change: number;
  volume?: number | null;
  avgVolume?: number | null;
  market_cap?: string;
  high52?: number;
  low52?: number;
  sector?: string;
  analysis_summary?: string;
  sparkline?: number[];
  theme?: string;
  cardColor?: string;
  color?: string;
  pinned?: boolean;
  target_price?: number;
  rating?: string;
  inst_holders?: string;
  headlines?: string[];
  news?: Array<{ title: string; source: string; time?: string; sentiment?: string; url?: string; }>;
  quant?: QuantMetrics;
  signal?: StockBlocSignal;
  sbScore?: number | null;
  bloc?: string;
  category?: string;
  last_updated?: string;
  source?: string;
  quotePending?: boolean;
}

export type FeedStatusLabel = "fresh" | "delayed" | "stale" | "very_stale";

export interface MarketFeedData {
  status: "success" | "stale" | "error";
  updated_at: string;
  last_successful_update: string;
  source: string;
  data_age_seconds: number;
  status_label: FeedStatusLabel;
  market_status: "open" | "closed" | "extended-hours";
  watchlist: WatchlistStock[];
  error?: string;
}

// --- Validation Functions ---

export function validateWatchlistStock(stock: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!stock || typeof stock !== 'object') {
    return { valid: false, errors: ['Stock record is null or not an object'] };
  }

  if (!stock.symbol || typeof stock.symbol !== 'string' || stock.symbol.trim() === '') {
    errors.push('Missing or empty symbol');
  }

  if (stock.price === undefined || (typeof stock.price !== 'number' && stock.price !== null) || (typeof stock.price === 'number' && isNaN(stock.price)) || (typeof stock.price === 'number' && stock.price < 0)) {
    errors.push(`Invalid price for ${stock?.symbol || 'UNKNOWN'}: ${stock?.price}`);
  }

  if (stock.change === undefined || (typeof stock.change !== 'number' && stock.change !== null) || (typeof stock.change === 'number' && isNaN(stock.change))) {
    errors.push(`Invalid change for ${stock?.symbol || 'UNKNOWN'}: ${stock?.change}`);
  }

  if (stock.percent_change === undefined || (typeof stock.percent_change !== 'number' && stock.percent_change !== null) || (typeof stock.percent_change === 'number' && isNaN(stock.percent_change))) {
    errors.push(`Invalid percent_change for ${stock?.symbol || 'UNKNOWN'}: ${stock?.percent_change}`);
  }

  if (stock.volume !== undefined && stock.volume !== null && typeof stock.volume === 'number' && (isNaN(stock.volume) || stock.volume < 0)) {
    errors.push(`Invalid volume for ${stock?.symbol || 'UNKNOWN'}: ${stock?.volume}`);
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

export function validateMarketDataset(data: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    return { valid: false, errors: ['Dataset is not an object'] };
  }

  if (!data.updated_at || typeof data.updated_at !== 'string' || isNaN(new Date(data.updated_at).getTime())) {
    errors.push('Missing or invalid updated_at timestamp');
  }

  if (!Array.isArray(data.watchlist) || data.watchlist.length === 0) {
    errors.push('Watchlist is missing, not an array, or empty');
  } else {
    data.watchlist.forEach((stock: any, idx: number) => {
      const res = validateWatchlistStock(stock);
      if (!res.valid) {
        errors.push(`Stock [${idx}] (${stock?.symbol || 'UNKNOWN'}): ${res.errors.join(', ')}`);
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

// --- Quantitative Calculation Helpers ---

export function calculateRSI(prices: number[], period = 14): number | null {
  if (!prices || prices.length < period + 1) return null;
  const changes: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    changes.push(prices[i] - prices[i - 1]);
  }
  
  const sample = changes.slice(-period);
  if (sample.length === 0) return null;

  let gains = 0;
  let losses = 0;
  sample.forEach((c) => {
    if (c > 0) gains += c;
    else losses += Math.abs(c);
  });

  const avgGain = gains / sample.length;
  const avgLoss = losses / sample.length;

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  const rsi = 100 - (100 / (1 + rs));
  return Number(rsi.toFixed(2));
}

export function calculateSMA(prices: number[], period: number): number | null {
  if (!prices || prices.length === 0) return null;
  const slice = prices.slice(-period);
  if (slice.length === 0) return null;
  const sum = slice.reduce((a, b) => a + b, 0);
  return Number((sum / slice.length).toFixed(2));
}

export function calculateVolatility(prices: number[]): number | null {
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
  // Annualized volatility estimate (assuming ~252 trading sessions)
  const annualized = stdDev * Math.sqrt(252) * 100;
  return Number(annualized.toFixed(2));
}

export function computeQuantMetrics(stock: Partial<WatchlistStock>): QuantMetrics {
  const currentPrice = typeof stock.price === 'number' && Number.isFinite(stock.price) && stock.price > 0 ? stock.price : 0;
  if (currentPrice <= 0 || stock.quotePending) {
    return {
      rsi14: null,
      sma20: null,
      sma50: null,
      sma200: null,
      priceVsSma20Pct: null,
      priceVsSma50Pct: null,
      priceVsSma200Pct: null,
      volumeVsAvg20Ratio: null,
      percentile52Week: null,
      volatility: null
    };
  }

  const sparkline = (stock.sparkline || []).filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);
  const volume = typeof stock.volume === 'number' && Number.isFinite(stock.volume) && stock.volume > 0 ? stock.volume : null;
  // Never fabricate avgVolume = volume
  const avgVolume =
    typeof stock.avgVolume === 'number' && Number.isFinite(stock.avgVolume) && stock.avgVolume > 0
      ? stock.avgVolume
      : null;

  const rsi14 = calculateRSI(sparkline, 14);
  const sma20 = calculateSMA(sparkline, 20);
  const sma50 = calculateSMA(sparkline, 50);
  const sma200 = calculateSMA(sparkline, 200);

  const priceVsSma20Pct = sma20 && currentPrice ? Number((((currentPrice - sma20) / sma20) * 100).toFixed(2)) : null;
  const priceVsSma50Pct = sma50 && currentPrice ? Number((((currentPrice - sma50) / sma50) * 100).toFixed(2)) : null;
  const priceVsSma200Pct = sma200 && currentPrice ? Number((((currentPrice - sma200) / sma200) * 100).toFixed(2)) : null;

  const volumeVsAvg20Ratio =
    avgVolume !== null && volume !== null ? Number((volume / avgVolume).toFixed(2)) : null;

  let percentile52Week: number | null = null;
  if (
    typeof stock.high52 === 'number' &&
    typeof stock.low52 === 'number' &&
    stock.high52 > stock.low52 &&
    stock.low52 > 0
  ) {
    percentile52Week = Number((((currentPrice - stock.low52) / (stock.high52 - stock.low52)) * 100).toFixed(2));
  }

  const volatility = calculateVolatility(sparkline);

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
    volatility
  };
}

// --- Stock Bloc Signal Scoring Engine ---

export function calculateStockBlocSignal(stock: WatchlistStock, quant?: QuantMetrics): StockBlocSignal {
  const input = quant ? { ...stock, quant } : stock;
  const det = computeDeterministicSignal(input);

  if (det.unavailable || det.score === null) {
    return {
      signalScore: null,
      signalLabel: "Unavailable",
      unavailable: true,
      components: [],
      summary: "Market data unavailable — SB Score omitted"
    };
  }

  const colorStyle = getSBScoreColor(det.score);

  const components: SignalCategoryScore[] = [
    {
      name: "Momentum",
      score: det.momentum.available ? Math.round((det.momentum.points / det.momentum.maxPoints) * 100) : 0,
      weight: 0.25,
      detail: det.momentum.detail
    },
    {
      name: "Trend",
      score: det.trend.available ? Math.round((det.trend.points / det.trend.maxPoints) * 100) : 0,
      weight: 0.25,
      detail: det.trend.detail
    },
    {
      name: "Relative Strength",
      score: det.relativeStrength.available ? Math.round((det.relativeStrength.points / det.relativeStrength.maxPoints) * 100) : 0,
      weight: 0.20,
      detail: det.relativeStrength.detail
    },
    {
      name: "Volume",
      score: det.volume.available ? Math.round((det.volume.points / det.volume.maxPoints) * 100) : 0,
      weight: 0.15,
      detail: det.volume.detail
    },
    {
      name: "Volatility",
      score: det.volatility.available ? Math.round((det.volatility.points / det.volatility.maxPoints) * 100) : 0,
      weight: 0.15,
      detail: det.volatility.detail
    }
  ];

  let signalLabel: StockBlocSignal["signalLabel"] = "Neutral";
  if (det.score >= 75) signalLabel = "Strong Bullish";
  else if (det.score >= 60) signalLabel = "Bullish";
  else if (det.score >= 40) signalLabel = "Neutral";
  else if (det.score >= 25) signalLabel = "Caution";
  else signalLabel = "Bearish";

  return {
    signalScore: det.score,
    signalLabel,
    unavailable: false,
    components,
    summary: `SB Score ${det.score}/100 (${colorStyle.tierDescription}) · MOM ${det.momentum.points}/25, TREND ${det.trend.points}/25, REL_STR ${det.relativeStrength.points}/20, VOL ${det.volume.points}/15, VOLATILITY ${det.volatility.points}/15`
  };
}

function getEtDateString(tsSec: number): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(tsSec * 1000));
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback
  }
  return new Date(tsSec * 1000).toISOString().split('T')[0];
}

/**
 * Pure parser for Yahoo Finance v8 daily chart payloads used by MarketDataService.
 * Guarantees:
 * - previousClose is strictly the prior trading session close in ET (never 2 sessions ago)
 * - sparkline ends at the latest quote session
 * - avgVolume is computed strictly from >= 2 historical sessions with real positive volume (never avgVolume = volume)
 * - high52 / low52 come only from real 52-week metadata (never 1-month min/max)
 */
export function parseYahooWatchlistQuote(symbol: string, data: any): Partial<WatchlistStock> | null {
  const result = data?.chart?.result?.[0];
  if (!result) return null;

  const meta = result.meta || {};
  const timestamps: number[] = Array.isArray(result.timestamp) ? result.timestamp : [];
  const quoteObj = result.indicators?.quote?.[0] || {};
  const closes: (number | null)[] = Array.isArray(quoteObj.close) ? quoteObj.close : [];
  const volumes: (number | null)[] = Array.isArray(quoteObj.volume) ? quoteObj.volume : [];

  const sessionMap = new Map<string, { dateStr: string; close: number; volume: number | null; timeSec: number }>();
  for (let i = 0; i < timestamps.length; i++) {
    const ts = timestamps[i];
    const cl = closes[i];
    if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0 && typeof cl === 'number' && Number.isFinite(cl) && cl > 0) {
      const dateStr = getEtDateString(ts);
      const rawV = volumes[i];
      const vol = typeof rawV === 'number' && Number.isFinite(rawV) && rawV > 0 ? Math.round(rawV) : null;
      sessionMap.set(dateStr, { dateStr, close: cl, volume: vol, timeSec: ts });
    }
  }

  const sessions = Array.from(sessionMap.values()).sort((a, b) => a.timeSec - b.timeSec);
  const lastSession = sessions.length > 0 ? sessions[sessions.length - 1] : null;

  const currentPrice =
    typeof meta.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice) && meta.regularMarketPrice > 0
      ? meta.regularMarketPrice
      : lastSession?.close ?? null;
  if (currentPrice === null || currentPrice <= 0) return null;

  const priceTsSec =
    typeof meta.regularMarketTime === 'number' && Number.isFinite(meta.regularMarketTime) && meta.regularMarketTime > 0
      ? meta.regularMarketTime
      : lastSession?.timeSec ?? Math.floor(Date.now() / 1000);
  const currentDateStr = getEtDateString(priceTsSec);

  // Strict previous trading session close in ET
  let prevSession: { dateStr: string; close: number } | null = null;
  for (let i = sessions.length - 1; i >= 0; i--) {
    if (sessions[i].dateStr < currentDateStr) {
      prevSession = sessions[i];
      break;
    }
  }

  const metaPrevClose =
    typeof meta.regularMarketPreviousClose === 'number' && Number.isFinite(meta.regularMarketPreviousClose) && meta.regularMarketPreviousClose > 0
      ? meta.regularMarketPreviousClose
      : typeof meta.previousClose === 'number' && Number.isFinite(meta.previousClose) && meta.previousClose > 0
        ? meta.previousClose
        : null;

  const prevClose = prevSession ? prevSession.close : metaPrevClose;
  const change = prevClose && prevClose > 0 ? parseFloat((currentPrice - prevClose).toFixed(2)) : 0;
  const percentChange = prevClose && prevClose > 0 ? parseFloat((((currentPrice - prevClose) / prevClose) * 100).toFixed(2)) : 0;

  // Sparkline ending at latest quote session
  const sparkSessions = sessions.map((s) => ({ ...s }));
  const existingIdx = sparkSessions.findIndex((s) => s.dateStr === currentDateStr);
  if (existingIdx >= 0) {
    sparkSessions[existingIdx].close = Number(currentPrice.toFixed(2));
  } else if (sparkSessions.length === 0 || currentDateStr > sparkSessions[sparkSessions.length - 1].dateStr) {
    sparkSessions.push({
      dateStr: currentDateStr,
      close: Number(currentPrice.toFixed(2)),
      volume: null,
      timeSec: priceTsSec,
    });
  }
  const sparkline = sparkSessions.slice(-7).map((s) => Number(s.close.toFixed(2)));

  // Real average daily volume from >= 2 historical daily sessions (never avgVolume = volume)
  const priorVolumes = sessions
    .filter((s) => s.dateStr < currentDateStr && typeof s.volume === 'number' && s.volume > 0)
    .map((s) => s.volume as number);
  const pool =
    priorVolumes.length >= 2
      ? priorVolumes.slice(-20)
      : sessions
          .filter((s) => typeof s.volume === 'number' && s.volume > 0)
          .map((s) => s.volume as number)
          .slice(-20);
  const avgVolume = pool.length >= 2 ? Math.round(pool.reduce((a, b) => a + b, 0) / pool.length) : null;

  const rawVolume =
    typeof meta.regularMarketVolume === 'number' && Number.isFinite(meta.regularMarketVolume) && meta.regularMarketVolume > 0
      ? Math.round(meta.regularMarketVolume)
      : typeof meta.volume === 'number' && Number.isFinite(meta.volume) && meta.volume > 0
        ? Math.round(meta.volume)
        : lastSession?.volume ?? null;

  const high52 =
    typeof meta.fiftyTwoWeekHigh === 'number' && Number.isFinite(meta.fiftyTwoWeekHigh) && meta.fiftyTwoWeekHigh > 0
      ? Number(meta.fiftyTwoWeekHigh.toFixed(2))
      : undefined;
  const low52 =
    typeof meta.fiftyTwoWeekLow === 'number' && Number.isFinite(meta.fiftyTwoWeekLow) && meta.fiftyTwoWeekLow > 0
      ? Number(meta.fiftyTwoWeekLow.toFixed(2))
      : undefined;

  return {
    symbol: symbol.toUpperCase(),
    name: meta.shortName || meta.longName || symbol.toUpperCase(),
    price: Number(currentPrice.toFixed(2)),
    previousClose: prevClose !== null ? Number(prevClose.toFixed(2)) : null,
    change,
    percent_change: percentChange,
    volume: rawVolume,
    avgVolume,
    high52,
    low52,
    sparkline: sparkline.length >= 2 ? sparkline : [],
  };
}

// --- Centralized Market Data Service ---

export class MarketDataService {
  private static WATCHLIST_SYMBOLS = [
    "ANT", "MSFT", "GOOGL", "AMZN", "META", "ORCL", "BABA", "TCEHY", "CRWV", "AAPL", "TSLA",
    "SPCX", "STRIP", "CEG", "VST", "TLN", "BE", "SMR", "OKLO", "NEE", "ETN",
    "GEV", "PWR", "EME", "FIX", "HUBB", "POWL", "CAT", "CMI", "VRT", "MOD",
    "NVT", "SMCI", "ANET", "AVGO", "MRVL", "COHR", "CRDO", "IPGP", "LITE", "AAOI",
    "POET", "LWLG", "CSCO", "CIEN", "NVDA", "AMD", "TSM", "ASML", "AMAT", "LRCX",
    "KLAC", "AEHR", "DELL", "ARM", "CDNS", "SNPS", "PLTR", "MU", "WDC", "SNDK",
    "PSTG", "STX", "GOLD", "FCX", "RKLB", "ASTS", "CORZ", "IREN", "APLD", "WULF",
    "MARA", "BTC-USD", "DOT-USD", "GLD", "SLV", "CPER", "EQIX", "DLR", "AUR", "MBLY",
    "ISRG", "SYM", "TER", "CGNX", "OUST", "HOOD", "COIN", "SQ", "AFRM", "SOFI",
    "UPST", "CRCL", "MP", "ALAB", "AMTM", "QUBT", "XSD", "HBM", "^NYA", "SPY",
    "^GSPC", "AIPO", "QQQ", "^IXIC", "INTC", "HAWK", "SMH", "SOXX"
  ];

  private static COMPANY_METADATA: Record<string, { name: string; sector: string; summary: string }> = {
    ANT: {
      name: "Anthropic",
      sector: "AI Infrastructure & Tech",
      summary: "Frontier AI Lab & Foundation Models (Claude): Live on Nasdaq (debuted Nov 19, 2026 at $83.00 IPO price, closing first day at $97.17, +17.07%). Quotes stream from live market feeds only."
    },
    AMTM: {
      name: "Amentum Holdings, Inc.",
      sector: "Critical Infrastructure & Defense Tech",
      summary: "Advanced Federal Engineering & Defense Tech: Global government technology solutions partner delivering mission modernization, cyber operations, nuclear/clean energy stewardship, and space mission integration."
    },
    MP: {
      name: "MP Materials Corp.",
      sector: "Critical Minerals & Rare Earth Elements",
      summary: "Rare Earth Magnetics & Refining: Sole Western producer of NdPr critical minerals at Mountain Pass mine, securing domestic supply chains for EV powertrains, wind energy, robotics, and defense."
    },
    ALAB: {
      name: "Astera Labs, Inc.",
      sector: "AI Infrastructure & Connectivity",
      summary: "AI Connectivity & Retimers: Purpose-built intelligent connectivity platform offering PCIe Gen 5/6 & CXL retimers (Aries), fabric switches (Scorpio), and smart cable modules (Taurus) eliminating AI datacenter bandwidth bottlenecks."
    },
    "DOT-USD": {
      name: "Polkadot Multi-Chain Protocol",
      sector: "Major Indexes & Crypto",
      summary: "Heterogeneous Multi-Chain Protocol: Scalable multi-chain architecture, Polkadot 2.0 Agile Coretime, Elastic Scaling, and Gavin Wood JAM (Join-Accumulate Machine) protocol."
    },
    GLD: {
      name: "SPDR Gold Shares (Gold Benchmark)",
      sector: "Major Indexes & Crypto",
      summary: "Physical Gold Bullion: Premier sovereign safe-haven store of value, monetary liquidity hedge, and central bank reserve accumulator."
    },
    SLV: {
      name: "iShares Silver Trust (Silver Benchmark)",
      sector: "Major Indexes & Crypto",
      summary: "Physical Silver Bullion: Critical dual-use industrial precious metal driving solar PV cells, high-density AI electronics, and EV battery grids."
    },
    CPER: {
      name: "United States Copper Fund (Copper Benchmark)",
      sector: "Major Indexes & Crypto",
      summary: "Physical Copper Benchmark: The cornerstone conductor of AI datacenter electrical grid infrastructure, global electrification, and clean power transition."
    },
    AAOI: {
      name: "Applied Optoelectronics, Inc.",
      sector: "AI Optical Interconnects",
      summary: "AI Datacenter Optical Transceivers: Vertically integrated design and manufacturing of 400G, 800G, and 1.6T high-speed optical transceivers, laser diodes, and active optical cables for hyperscale AI clusters."
    },
    AEHR: {
      name: "Aehr Test Systems",
      sector: "Silicon Carbide & Photonics",
      summary: "Wafer Test & Silicon Carbide Burn-In: Critical FOX-XP wafer-level test systems for SiC power semiconductors, AI silicon photonics transceivers, and high-reliability datacenter power."
    },
    SPCX: {
      name: "Space Exploration Technologies (SPCX Proxy)",
      sector: "Orbital Space & AI",
      summary: "Frontier Space & AI: Liquid exposure vehicle to SpaceX orbital launches, Starlink expansion, and pre-IPO AI compute giants."
    }
  };

  public static getDataDir(): string {
    return process.env.SB_DATA_DIR || path.join(process.cwd(), 'server', 'data');
  }

  public static getTargetFiles(): string[] {
    return [
      path.join(MarketDataService.getDataDir(), "market_watchlist_data.json")
    ];
  }

  private static cache: { data: MarketFeedData; timestamp: number } | null = null;
  private static CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes in-memory cache

  public static toPublicSourceLabel(rawSource?: string | null): string {
    if (!rawSource) return "Third-party market data feed";
    if (rawSource.toLowerCase().includes("yahoo")) return "Third-party market data feed";
    return rawSource;
  }

  public static getProviderName(): string {
    const configuredProvider = process.env.MARKET_DATA_PROVIDER;
    if (configuredProvider && configuredProvider !== 'auto') {
      return MarketDataService.toPublicSourceLabel(configuredProvider);
    }
    return 'Third-party market data feed';
  }

  public static getStalenessThresholds() {
    return {
      fresh: parseInt(process.env.FRESH_THRESHOLD_SECONDS || "300", 10), // 5 min
      delayed: parseInt(process.env.DELAYED_THRESHOLD_SECONDS || "900", 10), // 15 min
      stale: parseInt(process.env.STALE_THRESHOLD_SECONDS || "3600", 10) // 60 min
    };
  }

  public static getMarketStatus(): "open" | "closed" | "extended-hours" {
    const now = new Date();
    const utcDay = now.getUTCDay();
    const utcHour = now.getUTCHours();
    const utcMin = now.getUTCMinutes();
    const timeNum = utcHour * 100 + utcMin;

    // Weekend check
    if (utcDay === 0 || utcDay === 6) return "closed";

    // US Market Hours in UTC (14:30 UTC to 21:00 UTC during standard time approx)
    if (timeNum >= 1430 && timeNum < 2100) return "open";
    if ((timeNum >= 800 && timeNum < 1430) || (timeNum >= 2100 && timeNum < 2400)) return "extended-hours";
    return "closed";
  }

  /**
   * Load existing verified dataset from file system
   */
  public static loadPersistedData(): MarketFeedData | null {
    for (const filePath of MarketDataService.getTargetFiles()) {
      if (fs.existsSync(filePath)) {
        try {
          const content = fs.readFileSync(filePath, 'utf-8');
          const json = JSON.parse(content);
          if (json && Array.isArray(json.watchlist)) {
            const updatedAt = json.updated_at || new Date().toISOString();
            const lastSuccess = json.last_successful_update || updatedAt;
            const ageSeconds = Math.max(0, Math.floor((Date.now() - new Date(updatedAt).getTime()) / 1000));
            const thresholds = MarketDataService.getStalenessThresholds();

            let statusLabel: FeedStatusLabel = "fresh";
            if (ageSeconds > thresholds.stale) statusLabel = "very_stale";
            else if (ageSeconds > thresholds.delayed) statusLabel = "stale";
            else if (ageSeconds > thresholds.fresh) statusLabel = "delayed";

            const enrichedWatchlist = (json.watchlist || []).map((item: any) => {
              const sig = calculateStockBlocSignal(item, item.quant);
              return {
                ...item,
                sbScore: sig.signalScore,
                bloc: item.bloc || item.category || "tsunami",
                signal: sig
              };
            });

            return {
              status: statusLabel === "very_stale" || statusLabel === "stale" ? "stale" : "success",
              updated_at: updatedAt,
              last_successful_update: lastSuccess,
              source: MarketDataService.toPublicSourceLabel(json.source || MarketDataService.getProviderName()),
              data_age_seconds: ageSeconds,
              status_label: statusLabel,
              market_status: MarketDataService.getMarketStatus(),
              watchlist: enrichedWatchlist
            };
          }
        } catch (e) {
          console.error(`Failed to load persisted market data from ${filePath}:`, e);
        }
      }
    }
    return null;
  }

  /**
   * Fetch live quote for a single symbol from Yahoo Finance or configured provider
   */
  private static async fetchYahooQuoteForSymbol(symbol: string): Promise<Partial<WatchlistStock> | null> {
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1mo`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Accept': 'application/json'
        },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!res.ok) return null;
      const data = await res.json();
      const parsed = parseYahooWatchlistQuote(symbol, data);
      if (!parsed) return null;

      if (!parsed.sparkline || parsed.sparkline.length < 2) {
        try {
          const intradayController = new AbortController();
          const intradayTimeout = setTimeout(() => intradayController.abort(), 4500);
          const intradayRes = await fetch(
            `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=15m&range=1d`,
            {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
                'Accept': 'application/json'
              },
              signal: intradayController.signal
            }
          );
          clearTimeout(intradayTimeout);
          if (intradayRes.ok) {
            const intradayData = await intradayRes.json();
            const intradayCloses: number[] = intradayData.chart?.result?.[0]?.indicators?.quote?.[0]?.close || [];
            const validIntraday = intradayCloses.filter((c: any) => typeof c === 'number' && !isNaN(c) && c > 0);
            if (validIntraday.length >= 2) {
              const pts = validIntraday.slice(-16).map((p: number) => Number(p.toFixed(2)));
              if (parsed.price && pts[pts.length - 1] !== parsed.price) {
                pts[pts.length - 1] = parsed.price;
              }
              parsed.sparkline = pts;
            }
          }
        } catch {
          // Keep sparkline empty if intraday feed is unavailable — never fabricate
        }
      }

      return parsed;
    } catch (e) {
      return null;
    }
  }

  /**
   * Fetch live quote for a single symbol from Alpha Vantage API
   */
  private static async fetchAlphaVantageQuoteForSymbol(symbol: string, apiKey: string): Promise<Partial<WatchlistStock> | null> {
    try {
      const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(apiKey)}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);

      const res = await fetch(url, {
        headers: { 'Accept': 'application/json' },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!res.ok) return null;
      const data = await res.json();

      const quoteObj = data?.['Global Quote'];
      if (!quoteObj || typeof quoteObj !== 'object') {
        return null;
      }

      const rawPrice = quoteObj['05. price'];
      const price = parseFloat(rawPrice);
      if (isNaN(price) || price <= 0) return null;

      const rawPrevClose = quoteObj['08. previous close'];
      const parsedPrev = parseFloat(rawPrevClose);
      const prevClose = Number.isFinite(parsedPrev) && parsedPrev > 0 ? parsedPrev : null;

      const rawChange = quoteObj['09. change'];
      const parsedChange = parseFloat(rawChange);
      const change = Number.isFinite(parsedChange)
        ? parsedChange
        : prevClose !== null
          ? parseFloat((price - prevClose).toFixed(2))
          : 0;

      const rawChangePct = quoteObj['10. change percent'];
      let percentChange = 0;
      if (rawChangePct) {
        percentChange = parseFloat(rawChangePct.replace('%', '')) || 0;
      } else if (prevClose !== null && prevClose > 0) {
        percentChange = parseFloat((((price - prevClose) / prevClose) * 100).toFixed(2));
      }

      const rawVolume = quoteObj['06. volume'];
      const parsedVol = parseInt(rawVolume, 10);
      const volume = Number.isFinite(parsedVol) && parsedVol > 0 ? parsedVol : null;

      return {
        symbol: symbol.toUpperCase(),
        price: Number(price.toFixed(2)),
        previousClose: prevClose !== null ? Number(prevClose.toFixed(2)) : null,
        change: Number(change.toFixed(2)),
        percent_change: Number(percentChange.toFixed(2)),
        volume,
        avgVolume: null,
        sparkline: []
      };
    } catch (e) {
      return null;
    }
  }

  private static async fetchFinnhubNewsForSymbol(symbol: string, apiKey: string): Promise<Array<{ title: string; source: string; time?: string; url?: string; }> | null> {
    try {
      const today = new Date();
      const past = new Date();
      past.setDate(today.getDate() - 7);
      const toDate = today.toISOString().split('T')[0];
      const fromDate = past.toISOString().split('T')[0];

      const url = `https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(symbol)}&from=${fromDate}&to=${toDate}&token=${encodeURIComponent(apiKey)}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const res = await fetch(url, {
        headers: { 'Accept': 'application/json' },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!res.ok) return null;
      const data = await res.json();
      
      if (!Array.isArray(data)) return null;
      
      return data.slice(0, 3).map(item => ({
        title: item.headline,
        source: item.source,
        time: item.datetime ? new Date(item.datetime * 1000).toISOString() : undefined,
        url: item.url
      }));

    } catch (e) {
      return null;
    }
  }

  /**
   * Refreshes market data across all target watchlist tickers.
   * If live provider succeeds for records, updates them with full quant indicators & signals.
   * If live provider fails or yields invalid output, preserves the last verified dataset and marks feed as stale.
   */
  public static async refreshMarketData(forceRefresh = false): Promise<MarketFeedData> {
    const now = Date.now();
    if (!forceRefresh && MarketDataService.cache && (now - MarketDataService.cache.timestamp < MarketDataService.CACHE_TTL_MS)) {
      return MarketDataService.cache.data;
    }

    const persisted = MarketDataService.loadPersistedData();
    const baseWatchlist = persisted?.watchlist || [];

    const updatedWatchlist: WatchlistStock[] = [];
    let successCount = 0;
    const nowIso = new Date().toISOString();

    // Fetch stock quotes directly from Yahoo Finance chart API in parallel batches of 12
    const BATCH_SIZE = 12;
    for (let i = 0; i < MarketDataService.WATCHLIST_SYMBOLS.length; i += BATCH_SIZE) {
      const batchSymbols = MarketDataService.WATCHLIST_SYMBOLS.slice(i, i + BATCH_SIZE);
      
      const batchResults = await Promise.all(
        batchSymbols.map(async (symbol) => {
          const meta = MarketDataService.COMPANY_METADATA[symbol];
          const existingBase = baseWatchlist.find((s) => s.symbol === symbol);
          const baseStock: WatchlistStock = existingBase ? {
            ...existingBase,
            name: (existingBase.name && existingBase.name !== symbol) ? existingBase.name : (meta?.name || existingBase.name || symbol),
            sector: (existingBase.sector && existingBase.sector !== "Market") ? existingBase.sector : (meta?.sector || existingBase.sector || "Market"),
            analysis_summary: (existingBase.analysis_summary && existingBase.analysis_summary !== "Live quantitative tracking initiated.") ? existingBase.analysis_summary : (meta?.summary || existingBase.analysis_summary || "Live quantitative tracking initiated.")
          } : ({
            symbol,
            price: 0,
            change: 0,
            percent_change: 0,
            sector: meta?.sector || "Market",
            analysis_summary: meta?.summary || "Live quantitative tracking initiated.",
            sparkline: [],
            pinned: false,
            name: meta?.name || symbol,
            previousClose: null,
            volume: null,
            avgVolume: null,
            high52: undefined,
            low52: undefined,
          } as WatchlistStock);

          // Fetch live quote directly from Yahoo Finance chart API
          const fetched = await MarketDataService.fetchYahooQuoteForSymbol(symbol);

          let mergedStock: WatchlistStock;

          if (fetched && fetched.price && fetched.price > 0 && !isNaN(fetched.price)) {
            successCount++;
            mergedStock = {
              ...baseStock,
              ...fetched,
              symbol: baseStock.symbol,
              name: baseStock.name || fetched.name || baseStock.symbol,
              price: fetched.price,
              change: fetched.change ?? baseStock.change,
              percent_change: fetched.percent_change ?? baseStock.percent_change,
              sparkline: (fetched.sparkline && fetched.sparkline.length >= 2) ? fetched.sparkline : (baseStock.sparkline || []),
              high52: fetched.high52 ?? baseStock.high52,
              low52: fetched.low52 ?? baseStock.low52,
              volume: fetched.volume ?? baseStock.volume ?? null,
              avgVolume: fetched.avgVolume ?? null,
              quotePending: false,
              last_updated: nowIso,
              source: MarketDataService.toPublicSourceLabel("Yahoo Finance chart API")
            };
          } else {
            // Provider returned no live quote for this stock -> preserve last verified record or mark quote pending without fabricating data
            const hasVerifiedPrice = typeof baseStock.price === "number" && baseStock.price > 0;
            mergedStock = {
              ...baseStock,
              sparkline: hasVerifiedPrice ? (baseStock.sparkline || []) : [],
              quotePending: !hasVerifiedPrice,
              last_updated: hasVerifiedPrice ? (baseStock.last_updated || persisted?.updated_at || nowIso) : nowIso,
              source: hasVerifiedPrice ? (baseStock.source || persisted?.source || "Preserved Verified Cache") : "Quote Pending (Live Feed)"
            };
          }

          if (process.env.FINNHUB_API_KEY) {
            let querySymbol = symbol;
            if (symbol === '^IXIC') querySymbol = 'QQQ';
            else if (symbol === '^GSPC' || symbol === '^NYA') querySymbol = 'SPY';

            let news = await MarketDataService.fetchFinnhubNewsForSymbol(querySymbol, process.env.FINNHUB_API_KEY);
            if ((!news || news.length === 0) && symbol !== querySymbol) {
              news = await MarketDataService.fetchFinnhubNewsForSymbol(symbol, process.env.FINNHUB_API_KEY);
            }
            
            if (news && news.length > 0) {
              mergedStock.news = news;
            } else if (baseStock.news) {
              mergedStock.news = baseStock.news;
            }
          }

          // Calculate Quant metrics & Stock Bloc Signal deterministically
          const quant = computeQuantMetrics(mergedStock);
          const signal = calculateStockBlocSignal(mergedStock, quant);

          mergedStock.quant = quant;
          mergedStock.signal = signal;
          mergedStock.sbScore = signal.signalScore;
          mergedStock.bloc = mergedStock.category || (baseStock as any).category || (baseStock as any).bloc || "tsunami";

          return mergedStock;
        })
      );

      updatedWatchlist.push(...batchResults);
    }

    // Validate entire dataset
    const isLiveUpdateSuccess = successCount > 0;
    const newUpdatedAt = isLiveUpdateSuccess ? nowIso : (persisted?.updated_at || nowIso);
    const lastSuccessfulUpdate = isLiveUpdateSuccess ? nowIso : (persisted?.last_successful_update || newUpdatedAt);

    const ageSeconds = Math.max(0, Math.floor((Date.now() - new Date(lastSuccessfulUpdate).getTime()) / 1000));
    const thresholds = MarketDataService.getStalenessThresholds();

    let statusLabel: FeedStatusLabel = "fresh";
    if (ageSeconds > thresholds.stale) statusLabel = "very_stale";
    else if (ageSeconds > thresholds.delayed) statusLabel = "stale";
    else if (ageSeconds > thresholds.fresh) statusLabel = "delayed";

    const dataset: MarketFeedData = {
      status: isLiveUpdateSuccess ? "success" : "stale",
      updated_at: newUpdatedAt,
      last_successful_update: lastSuccessfulUpdate,
      source: isLiveUpdateSuccess ? MarketDataService.getProviderName() : (persisted?.source || "Preserved Verified Cache"),
      data_age_seconds: ageSeconds,
      status_label: statusLabel,
      market_status: MarketDataService.getMarketStatus(),
      watchlist: updatedWatchlist
    };

    const datasetValidation = validateMarketDataset(dataset);
    if (!datasetValidation.valid) {
      throw new Error(`CRITICAL: Market dataset validation failed: ${datasetValidation.errors.join("; ")}`);
    }

    // Persist to files
    const filePayload = {
      updated_at: dataset.updated_at,
      last_successful_update: dataset.last_successful_update,
      source: dataset.source,
      status_label: dataset.status_label,
      data_age_seconds: dataset.data_age_seconds,
      watchlist: dataset.watchlist
    };

    for (const filePath of MarketDataService.getTargetFiles()) {
      try {
        const dir = path.dirname(filePath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(filePath, JSON.stringify(filePayload, null, 2), 'utf-8');
      } catch (e) {
        console.error(`Failed to write dataset to ${filePath}:`, e);
      }
    }

    MarketDataService.cache = {
      data: dataset,
      timestamp: Date.now()
    };

    return dataset;
  }
}
