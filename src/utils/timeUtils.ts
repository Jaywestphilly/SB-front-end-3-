/**
 * Utility functions for formatting timestamps to UTC and checking data staleness (>24h).
 */

/**
 * Returns true only when a market cap string represents a real, non-empty valuation.
 * Rejects empty strings, dashes, "N/A", "Pending", and zero placeholders.
 */
export function hasValidMarketCap(cap?: string | null): boolean {
  if (!cap) return false;
  const trimmed = String(cap).trim();
  if (!trimmed) return false;
  const upper = trimmed.toUpperCase();
  if (
    upper === "—" ||
    upper === "-" ||
    upper === "--" ||
    upper === "N/A" ||
    upper === "NA" ||
    upper === "PENDING" ||
    upper === "NONE" ||
    upper === "UNKNOWN" ||
    upper === "0" ||
    upper === "$0" ||
    upper === "$0.00" ||
    upper === "$0M" ||
    upper === "$0B"
  ) {
    return false;
  }
  return /[1-9]/.test(trimmed);
}

/**
 * Format any date input to "YYYY-MM-DD HH:MM UTC"
 * Example: 2026-08-07 11:34 UTC
 */
export function formatUtcTimestamp(dateInput?: string | number | Date | null): string {
  if (!dateInput) {
    return new Date().toISOString().replace("T", " ").substring(0, 16) + " UTC";
  }

  const date = new Date(dateInput);
  if (isNaN(date.getTime())) {
    // If it's already a formatted string like "2026-08-07 11:34 UTC", return it if clean or fallback
    return String(dateInput);
  }

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");

  return `${year}-${month}-${day} ${hours}:${minutes} UTC`;
}

/**
 * Check if data timestamp is older than 24 hours (86,400,000 ms) or missing
 */
export function isDataStale(dateInput?: string | number | Date | null): boolean {
  if (!dateInput) return true;
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return false; // If non-parsable string, treat as fresh unless proven otherwise

  const ageMs = Date.now() - date.getTime();
  const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
  return ageMs > TWENTY_FOUR_HOURS_MS;
}

/**
 * Get human-readable age text for DataStatusPanel e.g. "12 mins ago", "3 hours ago", "2 days ago"
 */
export function getDataAgeText(dateInput?: string | number | Date | null): string {
  if (!dateInput) return "Unknown";
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return String(dateInput);

  const ageMs = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(ageMs / (1000 * 60));
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 2) return "Just now";
  if (minutes < 60) return `${minutes} mins ago`;
  if (hours < 24) return `${hours} hour${hours > 1 ? "s" : ""} ago`;
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

/**
 * Plain-English delayed quote label showing last known time when available.
 */
export function formatQuoteDelayedLabel(lastUpdatedIso?: string | null): string {
  if (!lastUpdatedIso) return "Quote delayed";
  const parsed = new Date(lastUpdatedIso);
  if (Number.isNaN(parsed.getTime())) return "Quote delayed";
  return `Quote delayed · Last known ${formatEtDateTime(parsed)}`;
}

/**
 * Format an ISO timestamp as plain Eastern Time clock, e.g. "Checked 9:04 AM ET."
 */
export function formatCheckedTimeEt(dateInput?: string | number | Date | null): string | null {
  if (!dateInput) return null;
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  const timeStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
  return `Checked ${timeStr} ET.`;
}

/**
 * Format a Date in America/New_York as e.g. "Fri, Dec 11, 4:00 PM ET"
 */
export function formatEtDateTime(dateInput?: string | number | Date | null): string | null {
  if (!dateInput) return null;
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
  const weekday = get("weekday");
  const month = get("month");
  const day = get("day");
  const hour = get("hour");
  const minute = get("minute");
  const dayPeriod = get("dayPeriod");
  return `${weekday}, ${month} ${day}, ${hour}:${minute} ${dayPeriod} ET`;
}

interface EtDateParts {
  year: number;
  month: number;
  day: number;
  weekday: string;
  hour: number;
  minute: number;
}

function getEtParts(date: Date): EtDateParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    weekday: get("weekday"),
    hour: Number(get("hour")) % 24,
    minute: Number(get("minute")),
  };
}

const PRIOR_TRADING_DAY_BY_WEEKDAY: Record<string, string> = {
  Sun: "Fri",
  Sat: "Fri",
  Mon: "Fri",
  Tue: "Mon",
  Wed: "Tue",
  Thu: "Wed",
  Fri: "Thu",
};

const CRYPTO_24_7_SYMBOLS = new Set([
  "BTC",
  "BTC-USD",
  "ETH",
  "ETH-USD",
  "SOL",
  "SOL-USD",
  "DOGE",
  "DOGE-USD",
]);

export interface QuoteSessionInfo {
  /** True only when the quote represents today's trading session in America/New_York */
  isTodayEt: boolean;
  /** Prefix placed before price for prior-day quotes, e.g. "Fri close" (null when today) */
  pricePrefix: string | null;
  /** Period label for 1D change, e.g. "Today" when today, or "Fri" for a Friday close */
  changePeriodLabel: string;
  /** Prefix for session stats, e.g. "Today's" when today, or "Fri" for a Friday close */
  statsPrefix: string;
  /** Plain as-of date and time in America/New_York from the quote timestamp */
  asOfEt: string | null;
}

/**
 * Determine whether a quote timestamp is from today's trading session in America/New_York
 * or from a prior trading day (e.g. Friday close shown over the weekend or Monday pre-open).
 * Never presents a prior-day close as "Today".
 */
export function getQuoteSessionInfo(
  quoteIso?: string | null,
  options?: { symbol?: string; now?: Date }
): QuoteSessionInfo {
  if (!quoteIso) {
    return {
      isTodayEt: false,
      pricePrefix: "Last close",
      changePeriodLabel: "Last close",
      statsPrefix: "Last Session",
      asOfEt: null,
    };
  }

  const quoteDate = new Date(quoteIso);
  if (Number.isNaN(quoteDate.getTime())) {
    return {
      isTodayEt: false,
      pricePrefix: "Last close",
      changePeriodLabel: "Last close",
      statsPrefix: "Last Session",
      asOfEt: null,
    };
  }

  const nowDate = options?.now ?? new Date();
  const quoteEt = getEtParts(quoteDate);
  const nowEt = getEtParts(nowDate);
  const asOfEt = formatEtDateTime(quoteDate);
  const isSameEtDay =
    quoteEt.year === nowEt.year &&
    quoteEt.month === nowEt.month &&
    quoteEt.day === nowEt.day;

  const sym = String(options?.symbol || "").trim().toUpperCase();
  const isCrypto247 = CRYPTO_24_7_SYMBOLS.has(sym);

  if (isCrypto247) {
    if (isSameEtDay) {
      return {
        isTodayEt: true,
        pricePrefix: null,
        changePeriodLabel: "Today",
        statsPrefix: "Today's",
        asOfEt,
      };
    }
    return {
      isTodayEt: false,
      pricePrefix: `${quoteEt.weekday} quote`,
      changePeriodLabel: quoteEt.weekday,
      statsPrefix: quoteEt.weekday,
      asOfEt,
    };
  }

  // US equities regular session opens at 9:30 AM ET Mon-Fri.
  const isWeekend = quoteEt.weekday === "Sat" || quoteEt.weekday === "Sun";
  const isBeforeRegularOpen =
    quoteEt.hour < 9 || (quoteEt.hour === 9 && quoteEt.minute < 30);

  if (isWeekend || isBeforeRegularOpen) {
    const priorDay = PRIOR_TRADING_DAY_BY_WEEKDAY[quoteEt.weekday] || "Fri";
    return {
      isTodayEt: false,
      pricePrefix: `${priorDay} close`,
      changePeriodLabel: priorDay,
      statsPrefix: priorDay,
      asOfEt,
    };
  }

  if (isSameEtDay) {
    return {
      isTodayEt: true,
      pricePrefix: null,
      changePeriodLabel: "Today",
      statsPrefix: "Today's",
      asOfEt,
    };
  }

  // Quote timestamp is from a prior trading weekday
  const quoteDay = quoteEt.weekday;
  return {
    isTodayEt: false,
    pricePrefix: `${quoteDay} close`,
    changePeriodLabel: quoteDay,
    statsPrefix: quoteDay,
    asOfEt,
  };
}


