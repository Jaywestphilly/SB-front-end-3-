import type { PricePoint, TimeFrame } from "../types";

const ET_TIMEZONE = "America/New_York";

function resolvePointTimestampMs(pt: Pick<PricePoint, "time" | "timestamp" | "dateEt">): number | null {
  if (typeof pt.timestamp === "number" && Number.isFinite(pt.timestamp) && pt.timestamp > 0) {
    return pt.timestamp;
  }
  if (pt.dateEt && /^\d{4}-\d{2}-\d{2}$/.test(pt.dateEt)) {
    const parsed = Date.parse(`${pt.dateEt}T12:00:00Z`);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const raw = String(pt.time || "").trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const parsed = Date.parse(`${raw}T12:00:00Z`);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (raw.includes("T") || raw.includes("Z") || /\d{4}/.test(raw)) {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return null;
}

/**
 * Formats a Unix timestamp (ms) into US Eastern month-day-year format (e.g. "Dec 17, 2026").
 */
export function formatEtMonthDayYear(tsMs: number): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: ET_TIMEZONE,
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(tsMs));
  } catch {
    return new Date(tsMs).toISOString().split("T")[0];
  }
}

/**
 * Formats a Unix timestamp (ms) into full US Eastern date + time with year (e.g. "Dec 17, 2026, 3:55 PM ET").
 */
export function formatEtFullDateTime(tsMs: number): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: ET_TIMEZONE,
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).formatToParts(new Date(tsMs));
    const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
    return `${get("month")} ${get("day")}, ${get("year")}, ${get("hour")}:${get("minute")} ${get("dayPeriod")} ET`;
  } catch {
    return `${new Date(tsMs).toISOString()} ET`;
  }
}

/**
 * Formats X-axis labels in ET with explicit month, day, and year across every range.
 */
export function formatChartAxisLabelEt(
  pt: Pick<PricePoint, "time" | "timestamp" | "dateEt" | "fullDateEt">,
  timeframe?: TimeFrame
): string {
  const tsMs = resolvePointTimestampMs(pt);
  if (tsMs !== null) {
    if (timeframe === "1D") {
      try {
        const parts = new Intl.DateTimeFormat("en-US", {
          timeZone: ET_TIMEZONE,
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }).formatToParts(new Date(tsMs));
        const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
        return `${get("month")} ${get("day")}, ${get("year")} ${get("hour")}:${get("minute")} ${get("dayPeriod")}`;
      } catch {
        return formatEtMonthDayYear(tsMs);
      }
    }
    return formatEtMonthDayYear(tsMs);
  }
  if (pt.fullDateEt) {
    return pt.fullDateEt.replace(/\s*ET$/i, "");
  }
  return formatChartTimestamp(pt.time);
}

/**
 * Formats hover tooltip timestamps in ET with full month, day, and year (plus time on intraday ranges).
 */
export function formatChartTooltipDateEt(
  pt: Pick<PricePoint, "time" | "timestamp" | "dateEt" | "fullDateEt">,
  timeframe?: TimeFrame
): string {
  const isIntraday = timeframe === "1D" || timeframe === "1W";
  if (pt.fullDateEt) {
    return /\bET$/i.test(pt.fullDateEt) ? pt.fullDateEt : `${pt.fullDateEt} ET`;
  }
  const tsMs = resolvePointTimestampMs(pt);
  if (tsMs !== null) {
    return isIntraday ? formatEtFullDateTime(tsMs) : `${formatEtMonthDayYear(tsMs)} ET`;
  }
  const formatted = formatChartTimestamp(pt.time);
  return formatted ? (/\bET$/i.test(formatted) ? formatted : `${formatted} ET`) : "";
}

/**
 * Formats timestamps (ISO strings, date strings, or ticks) into clean ET month-day-year labels.
 */
export function formatChartTimestamp(timeStr: string | undefined | null): string {
  if (!timeStr) return "";

  const str = String(timeStr).trim();

  if (str.includes("T") || str.includes("Z") || (str.includes("-") && str.includes(":"))) {
    try {
      const date = new Date(str);
      if (!isNaN(date.getTime())) {
        return formatEtMonthDayYear(date.getTime());
      }
    } catch {
      // Fallback
    }
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    try {
      const parsed = Date.parse(`${str}T12:00:00Z`);
      if (!Number.isNaN(parsed)) {
        return formatEtMonthDayYear(parsed);
      }
    } catch {
      // Fallback
    }
  }

  return str;
}

/**
 * Formats timestamps for detailed tooltips and badges (ET, including year when parseable).
 */
export function formatTimestampDetail(timeStr: string | undefined | null): string {
  if (!timeStr) return "";
  const str = String(timeStr).trim();
  if (str.includes("T") || str.includes("Z")) {
    const parsed = Date.parse(str);
    if (!Number.isNaN(parsed)) {
      return formatEtFullDateTime(parsed);
    }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const parsed = Date.parse(`${str}T12:00:00Z`);
    if (!Number.isNaN(parsed)) {
      return `${formatEtMonthDayYear(parsed)} ET`;
    }
  }
  return str;
}

/**
 * Formats volume counts cleanly without fabricating placeholders.
 */
export function formatCompactVolume(vol: number | null | undefined): string {
  if (typeof vol !== "number" || !Number.isFinite(vol) || vol <= 0) return "Unavailable";
  if (vol >= 1e9) return `${(vol / 1e9).toFixed(2)}B`;
  if (vol >= 1e6) return `${(vol / 1e6).toFixed(2)}M`;
  if (vol >= 1e3) return `${(vol / 1e3).toFixed(1)}K`;
  return Math.round(vol).toLocaleString();
}

export interface YAxisTick {
  val: number;
  y: number;
  label: string;
}

export interface CleanYAxisOptions {
  minVal: number;
  maxVal: number;
  plotBottom: number;
  plotHeight: number;
  targetCount?: number;
  isPercent?: boolean;
}

/**
 * Calculates clean, nicely rounded linear Y-axis ticks fitted tightly to the visible data range.
 */
export function calculateCleanYAxisTicks({
  minVal,
  maxVal,
  plotBottom,
  plotHeight,
  targetCount = 5,
  isPercent = false,
}: CleanYAxisOptions): YAxisTick[] {
  if (
    typeof minVal !== "number" ||
    typeof maxVal !== "number" ||
    isNaN(minVal) ||
    isNaN(maxVal)
  ) {
    return [];
  }

  let rawMin = minVal;
  let rawMax = maxVal;

  if (rawMin >= rawMax) {
    const pad = Math.abs(rawMin) * 0.05 || 1;
    rawMin = rawMin - pad;
    rawMax = rawMax + pad;
  }

  const rawRange = rawMax - rawMin;
  const count = Math.max(2, targetCount);
  const rawStep = rawRange / (count - 1);

  const exponent = Math.floor(Math.log10(rawStep || 1));
  const magnitude = Math.pow(10, exponent);
  const fraction = rawStep / (magnitude || 1);

  let niceFraction = 1;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 2.5) niceFraction = 2.5;
  else if (fraction <= 5) niceFraction = 5;
  else niceFraction = 10;

  const step = niceFraction * magnitude;

  let decimals = 0;
  if (step < 0.01) decimals = 3;
  else if (step < 0.1) decimals = 2;
  else if (step < 1) decimals = 2;
  else if (step < 10 && rawMax < 10) decimals = 2;
  else if (step < 10 && rawMax < 100) decimals = 1;
  else decimals = 0;

  if (isPercent) {
    decimals = Math.max(1, decimals);
  }

  const ticks: YAxisTick[] = [];
  const seenLabels = new Set<string>();

  for (let i = 0; i < count; i++) {
    const ratio = i / (count - 1);
    const unroundedVal = rawMin + ratio * rawRange;
    const stepRounded = Math.round(unroundedVal / step) * step;
    const cleanVal = Number(stepRounded.toFixed(decimals + 2));

    const y = plotBottom - ratio * plotHeight;

    let label = "";
    if (isPercent) {
      label = `${cleanVal >= 0 ? "+" : ""}${cleanVal.toFixed(decimals)}%`;
    } else if (cleanVal < 10) {
      label = `$${cleanVal.toFixed(Math.max(2, decimals))}`;
    } else if (cleanVal < 100) {
      label = `$${cleanVal.toFixed(Math.max(1, decimals))}`;
    } else {
      if (decimals > 0) {
        label = `$${cleanVal.toFixed(decimals)}`;
      } else {
        label = `$${Math.round(cleanVal).toLocaleString()}`;
      }
    }

    if (!seenLabels.has(label)) {
      seenLabels.add(label);
      ticks.push({ val: cleanVal, y, label });
    }
  }

  if (ticks.length < 2) {
    ticks.length = 0;
    seenLabels.clear();
    for (let i = 0; i < count; i++) {
      const ratio = i / (count - 1);
      const val = rawMin + ratio * rawRange;
      const y = plotBottom - ratio * plotHeight;
      let label = isPercent
        ? `${val >= 0 ? "+" : ""}${val.toFixed(2)}%`
        : `$${val.toFixed(val < 10 ? 2 : val < 100 ? 1 : 2)}`;

      if (seenLabels.has(label)) {
        label = `$${val.toFixed(3)}`;
      }
      seenLabels.add(label);
      ticks.push({ val, y, label });
    }
  }

  return ticks;
}

/**
 * Calculates logarithmically spaced Y-axis ticks fitted to positive price data (used by ALL range).
 */
export function calculateLogYAxisTicks({
  minVal,
  maxVal,
  plotBottom,
  plotHeight,
  targetCount = 5,
}: Omit<CleanYAxisOptions, "isPercent">): YAxisTick[] {
  if (
    typeof minVal !== "number" ||
    typeof maxVal !== "number" ||
    !Number.isFinite(minVal) ||
    !Number.isFinite(maxVal) ||
    minVal <= 0 ||
    maxVal <= 0
  ) {
    return [];
  }

  const safeMin = minVal;
  const safeMax = maxVal > minVal ? maxVal : minVal * 1.1;
  const logMin = Math.log(safeMin);
  const logMax = Math.log(safeMax);
  const count = Math.max(2, targetCount);

  const ticks: YAxisTick[] = [];
  const seenLabels = new Set<string>();

  for (let i = 0; i < count; i++) {
    const ratio = i / (count - 1);
    const val = Math.exp(logMin + ratio * (logMax - logMin));
    const y = plotBottom - ratio * plotHeight;
    let label: string;
    if (val < 1) label = `$${val.toFixed(3)}`;
    else if (val < 10) label = `$${val.toFixed(2)}`;
    else if (val < 100) label = `$${val.toFixed(1)}`;
    else label = `$${Math.round(val).toLocaleString()}`;

    if (seenLabels.has(label)) {
      label = `$${val.toFixed(2)}`;
    }
    if (!seenLabels.has(label)) {
      seenLabels.add(label);
      ticks.push({ val, y, label });
    }
  }

  return ticks;
}

/**
 * Clean formatter for Recharts Y-axis ticks or standalone price labels
 */
export function formatYAxisTick(val: number, isPercent: boolean = false): string {
  if (typeof val !== "number" || isNaN(val)) return "$0.00";
  if (isPercent) {
    return `${val >= 0 ? "+" : ""}${val.toFixed(1)}%`;
  }
  if (val < 10) return `$${val.toFixed(2)}`;
  if (val < 100) return `$${val.toFixed(1)}`;
  return `$${Math.round(val).toLocaleString()}`;
}
