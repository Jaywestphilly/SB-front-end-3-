export const VALID_CHART_RANGES = [
  '1D',
  '1W',
  '1M',
  '3M',
  '6M',
  'YTD',
  '1Y',
  '5Y',
  'ALL',
] as const;

export type StockChartRange = (typeof VALID_CHART_RANGES)[number];

export interface StockChartPoint {
  time: string;
  timestamp: number; // Unix ms
  dateEt: string; // YYYY-MM-DD in America/New_York
  fullDateEt: string; // e.g. "Dec 17, 2026" or "Dec 17, 2026, 3:55 PM ET"
  open: number;
  high: number;
  low: number;
  close: number;
  price: number;
  volume: number | null;
}

export interface StockChartSummary {
  startDateEt: string | null;
  endDateEt: string | null;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  previousClose: number | null;
  change: number | null;
  changePercent: number | null;
  volume: number | null;
  volumeLabel?: 'Latest Session Vol';
  high52: number | null;
  low52: number | null;
}

export interface StockChartPayload {
  symbol: string;
  range: StockChartRange;
  timezone: 'America/New_York';
  timezoneLabel: 'ET';
  interval: string;
  currency: string;
  points: StockChartPoint[];
  summary: StockChartSummary;
  dataAsOf: string | null;
  isStale: boolean;
  unavailable?: boolean;
  error?: string;
}

export function normalizeChartRange(raw?: string | null): StockChartRange {
  const upper = String(raw || '1D').trim().toUpperCase();
  if ((VALID_CHART_RANGES as readonly string[]).includes(upper)) {
    return upper as StockChartRange;
  }
  return '1D';
}

export function getYahooChartParams(range: StockChartRange): {
  interval: string;
  yahooRange: string;
  intraday: boolean;
} {
  switch (range) {
    case '1D':
      return { interval: '5m', yahooRange: '1d', intraday: true };
    case '1W':
      return { interval: '30m', yahooRange: '5d', intraday: true };
    case '1M':
      return { interval: '1d', yahooRange: '1mo', intraday: false };
    case '3M':
      return { interval: '1d', yahooRange: '3mo', intraday: false };
    case '6M':
      return { interval: '1d', yahooRange: '6mo', intraday: false };
    case 'YTD':
      return { interval: '1d', yahooRange: 'ytd', intraday: false };
    case '1Y':
      return { interval: '1d', yahooRange: '1y', intraday: false };
    case '5Y':
      return { interval: '1wk', yahooRange: '5y', intraday: false };
    case 'ALL':
      return { interval: '1mo', yahooRange: 'max', intraday: false };
  }
}

export function getEtIsoDateFromMs(tsMs: number): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(tsMs));
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback below
  }
  return new Date(tsMs).toISOString().split('T')[0];
}

export function formatEtDateWithYear(tsMs: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(tsMs));
  } catch {
    return new Date(tsMs).toISOString().split('T')[0];
  }
}

export function formatEtDateTimeWithYear(tsMs: number): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).formatToParts(new Date(tsMs));
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
    return `${get('month')} ${get('day')}, ${get('year')}, ${get('hour')}:${get('minute')} ${get('dayPeriod')} ET`;
  } catch {
    return new Date(tsMs).toISOString();
  }
}

function toValidPositive(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : null;
}

function toPositiveVolume(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? Math.round(val) : null;
}

/**
 * Normalizes a Yahoo Finance v8 chart response into honest ET-dated OHLCV points.
 * - Never fabricates placeholder volume (returns null if upstream omits volume).
 * - Never fabricates 52-week high/low (returns null if upstream omits them).
 * - Ensures daily/multi-day ranges (including 1M) always include the latest quote session
 *   when Yahoo's meta.regularMarketTime is newer than or matches the final bar in ET.
 */
export function normalizeYahooChartResponse(
  symbol: string,
  rawRange: string,
  yahooData: any,
  nowMs: number = Date.now()
): StockChartPayload | null {
  const symUpper = symbol.toUpperCase().trim();
  const range = normalizeChartRange(rawRange);
  const { interval, intraday } = getYahooChartParams(range);
  const result = yahooData?.chart?.result?.[0];
  if (!result) return null;

  const meta = result.meta || {};
  const timestamps: number[] = Array.isArray(result.timestamp) ? result.timestamp : [];
  const quoteObj = result.indicators?.quote?.[0] || {};
  const opens: (number | null)[] = Array.isArray(quoteObj.open) ? quoteObj.open : [];
  const highs: (number | null)[] = Array.isArray(quoteObj.high) ? quoteObj.high : [];
  const lows: (number | null)[] = Array.isArray(quoteObj.low) ? quoteObj.low : [];
  const closes: (number | null)[] = Array.isArray(quoteObj.close) ? quoteObj.close : [];
  const volumes: (number | null)[] = Array.isArray(quoteObj.volume) ? quoteObj.volume : [];

  const points: StockChartPoint[] = [];

  for (let i = 0; i < timestamps.length; i++) {
    const tsSec = timestamps[i];
    const c = toValidPositive(closes[i]);
    if (typeof tsSec !== 'number' || !Number.isFinite(tsSec) || tsSec <= 0 || c === null) {
      continue;
    }

    const tsMs = tsSec * 1000;
    const o = toValidPositive(opens[i]) ?? c;
    const hRaw = toValidPositive(highs[i]);
    const lRaw = toValidPositive(lows[i]);
    const h = hRaw !== null ? Math.max(hRaw, o, c) : Math.max(o, c);
    const l = lRaw !== null ? Math.min(lRaw, o, c) : Math.min(o, c);
    const v = toPositiveVolume(volumes[i]);

    const dateEt = getEtIsoDateFromMs(tsMs);
    const dateLabel = formatEtDateWithYear(tsMs);
    const fullDateEt = intraday ? formatEtDateTimeWithYear(tsMs) : dateLabel;

    points.push({
      time: fullDateEt,
      timestamp: tsMs,
      dateEt,
      fullDateEt,
      open: Number(o.toFixed(2)),
      high: Number(h.toFixed(2)),
      low: Number(l.toFixed(2)),
      close: Number(c.toFixed(2)),
      price: Number(c.toFixed(2)),
      volume: v,
    });
  }

  // Ensure daily and multi-day ranges (including 1M) always include the latest quote session
  const regPrice = toValidPositive(meta.regularMarketPrice);
  const regTimeSec =
    typeof meta.regularMarketTime === 'number' && Number.isFinite(meta.regularMarketTime) && meta.regularMarketTime > 0
      ? meta.regularMarketTime
      : null;

  if (!intraday && regPrice !== null && regTimeSec !== null && points.length > 0) {
    const regTsMs = regTimeSec * 1000;
    const regDateEt = getEtIsoDateFromMs(regTsMs);
    const lastPt = points[points.length - 1];
    const regHigh = toValidPositive(meta.regularMarketDayHigh);
    const regLow = toValidPositive(meta.regularMarketDayLow);
    const regOpen = toValidPositive(meta.regularMarketOpen);
    const regVol = toPositiveVolume(meta.regularMarketVolume);

    if (lastPt.dateEt === regDateEt) {
      // Update latest session bar with authoritative regularMarketPrice/OHLCV
      const updatedClose = Number(regPrice.toFixed(2));
      lastPt.close = updatedClose;
      lastPt.price = updatedClose;
      lastPt.timestamp = Math.max(lastPt.timestamp, regTsMs);
      if (regHigh !== null) lastPt.high = Number(Math.max(lastPt.high, regHigh, updatedClose).toFixed(2));
      else lastPt.high = Number(Math.max(lastPt.high, updatedClose).toFixed(2));
      if (regLow !== null) lastPt.low = Number(Math.min(lastPt.low, regLow, updatedClose).toFixed(2));
      else lastPt.low = Number(Math.min(lastPt.low, updatedClose).toFixed(2));
      if (regVol !== null && (lastPt.volume === null || regVol > lastPt.volume)) {
        lastPt.volume = regVol;
      }
    } else if (regDateEt > lastPt.dateEt) {
      // Append the latest trading session bar so 1M / 3M / 6M / YTD / 1Y / 5Y / ALL include the latest session
      const openVal = regOpen ?? regPrice;
      const highVal = regHigh !== null ? Math.max(regHigh, openVal, regPrice) : Math.max(openVal, regPrice);
      const lowVal = regLow !== null ? Math.min(regLow, openVal, regPrice) : Math.min(openVal, regPrice);
      const dateLabel = formatEtDateWithYear(regTsMs);
      points.push({
        time: dateLabel,
        timestamp: regTsMs,
        dateEt: regDateEt,
        fullDateEt: dateLabel,
        open: Number(openVal.toFixed(2)),
        high: Number(highVal.toFixed(2)),
        low: Number(lowVal.toFixed(2)),
        close: Number(regPrice.toFixed(2)),
        price: Number(regPrice.toFixed(2)),
        volume: regVol,
      });
    }
  }

  if (points.length === 0) return null;

  // Deduplicate exact same timestamp while preserving order
  const firstPt = points[0];
  const lastPt = points[points.length - 1];

  const periodHigh = Number(Math.max(...points.map((p) => p.high)).toFixed(2));
  const periodLow = Number(Math.min(...points.map((p) => p.low)).toFixed(2));

  // Previous close for 1D comes from Yahoo meta if present; for multi-day use first point or prior close
  const metaPrevClose =
    toValidPositive(meta.regularMarketPreviousClose) ??
    toValidPositive(meta.previousClose) ??
    (range === '1D' ? toValidPositive(meta.chartPreviousClose) : null);

  let basePriceForChange: number | null = null;
  if (range === '1D') {
    basePriceForChange = metaPrevClose ?? firstPt.open ?? firstPt.price;
  } else {
    basePriceForChange = firstPt.close;
  }

  const change =
    basePriceForChange !== null && basePriceForChange > 0
      ? Number((lastPt.close - basePriceForChange).toFixed(2))
      : null;
  const changePercent =
    basePriceForChange !== null && basePriceForChange > 0 && change !== null
      ? Number(((change / basePriceForChange) * 100).toFixed(2))
      : null;

  // Latest Session Vol ONLY — never a range total, never a weekly/monthly aggregated bar, never 0 for a traded range.
  // Prefer authoritative meta.regularMarketVolume; only fall back to final daily single-session bar on daily ranges.
  const isDailySingleSessionRange =
    range === '1M' || range === '3M' || range === '6M' || range === 'YTD' || range === '1Y';
  const latestSessionVolume =
    toPositiveVolume(meta.regularMarketVolume) ??
    (isDailySingleSessionRange ? toPositiveVolume(lastPt.volume) : null);

  const high52 = toValidPositive(meta.fiftyTwoWeekHigh);
  const low52 = toValidPositive(meta.fiftyTwoWeekLow);

  const latestTsMs = Math.max(lastPt.timestamp, regTimeSec ? regTimeSec * 1000 : 0);
  const dataAsOf = latestTsMs > 0 ? new Date(latestTsMs).toISOString() : null;
  // Mark stale if latest bar is more than 96 hours old (covers long holiday weekends cleanly)
  const isStale = latestTsMs > 0 ? nowMs - latestTsMs > 96 * 60 * 60 * 1000 : true;

  return {
    symbol: symUpper,
    range,
    timezone: 'America/New_York',
    timezoneLabel: 'ET',
    interval,
    currency: typeof meta.currency === 'string' && meta.currency ? meta.currency : 'USD',
    points,
    summary: {
      startDateEt: formatEtDateWithYear(firstPt.timestamp),
      endDateEt: formatEtDateWithYear(lastPt.timestamp),
      open: firstPt.open,
      high: periodHigh,
      low: periodLow,
      close: lastPt.close,
      previousClose: metaPrevClose !== null ? Number(metaPrevClose.toFixed(2)) : null,
      change,
      changePercent,
      volume: latestSessionVolume,
      volumeLabel: 'Latest Session Vol',
      high52: high52 !== null ? Number(high52.toFixed(2)) : null,
      low52: low52 !== null ? Number(low52.toFixed(2)) : null,
    },
    dataAsOf,
    isStale,
  };
}
