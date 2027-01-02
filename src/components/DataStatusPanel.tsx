import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Radio, RefreshCw } from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { useMarketStore } from "../stores/marketStore";
import { formatUtcTimestamp, getDataAgeText } from "../utils/timeUtils";

interface DataStatusPanelProps {
  isOpen: boolean;
  onClose: () => void;
  lastSyncTime?: string | null;
}

interface SourceRecord {
  updated_at?: string | null;
  last_successful_update?: string | null;
  last_successful_fetch?: string | null;
  source?: string;
  label?: string;
  data_age_seconds?: number | null;
  threshold_seconds?: number;
  status?: string;
  stale?: boolean;
  chamberStatus?: "available" | "unavailable";
  last_error?: string | null;
}

interface DataStatusPayload {
  market?: SourceRecord;
  sec?: SourceRecord;
  dyson?: SourceRecord;
  news?: SourceRecord;
  fundamentals?: SourceRecord;
  sources?: {
    sec_13f?: SourceRecord;
    form4_insider?: SourceRecord;
    house_disclosures?: SourceRecord;
    senate_disclosures?: SourceRecord;
  };
  server_time?: string;
}

type VisualStatus = "fresh" | "delayed" | "unavailable" | "checking";

function resolveVisualStatus(
  record: SourceRecord | undefined,
  loadingInitial: boolean
): VisualStatus {
  if (loadingInitial) return "checking";
  if (!record) return "unavailable";

  const status = String(record.status || "").toLowerCase();
  const ts =
    record.last_successful_fetch ||
    record.updated_at ||
    record.last_successful_update ||
    null;

  if (record.chamberStatus === "unavailable") {
    return ts ? "delayed" : "unavailable";
  }

  if (status === "unavailable" || status === "down" || status === "error") {
    return "unavailable";
  }

  if (
    status === "delayed" ||
    status === "stale" ||
    status === "very_stale" ||
    record.stale === true
  ) {
    return ts ? "delayed" : "unavailable";
  }

  if ((status === "fresh" || status === "live") && record.stale === false && ts) {
    return "fresh";
  }

  return ts ? "delayed" : "unavailable";
}

function getBadgeClasses(status: VisualStatus): string {
  switch (status) {
    case "fresh":
      return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
    case "delayed":
      return "bg-sky-500/20 text-sky-200 border-sky-400/45";
    case "unavailable":
      return "bg-rose-500/15 text-rose-300 border-rose-500/40";
    case "checking":
    default:
      return "bg-slate-700/40 text-slate-300 border-slate-500/40";
  }
}

function getRowBorderClasses(status: VisualStatus): string {
  switch (status) {
    case "fresh":
      return "sb-crystal-cut sb-crystal-cut--diamond border-cyan-400/28";
    case "delayed":
      return "sb-crystal-cut sb-crystal-cut--sapphire border-sky-400/45";
    case "unavailable":
      return "sb-crystal-cut sb-crystal-cut--crimson border-rose-500/40";
    case "checking":
    default:
      return "sb-crystal-cut sb-crystal-cut--diamond border-cyan-300/25";
  }
}

export const DataStatusPanel: React.FC<DataStatusPanelProps> = ({
  isOpen,
  onClose,
}) => {
  const { marketDataSource } = useMarketStore();
  const [statusData, setStatusData] = useState<DataStatusPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);

    try {
      const res = await fetch("/api/v1/data-status", {
        signal: controller.signal,
        credentials: "same-origin",
      });
      clearTimeout(timeoutId);
      if (!res.ok) throw new Error(`Status check returned ${res.status}`);
      const json = (await res.json()) as DataStatusPayload;
      setStatusData(json);
      useMarketStore.getState().setSharedDataStatus({
        data: json,
        error: false,
        loading: false,
      });
    } catch (err: any) {
      clearTimeout(timeoutId);
      setError(err?.message || "Could not load /api/v1/data-status");
      useMarketStore.getState().setSharedDataStatus({
        data: null,
        error: true,
        loading: false,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    loadStatus();
  }, [isOpen, loadStatus]);

  if (!isOpen) return null;

  const loadingInitial = loading && !statusData;

  const buildRow = (
    name: string,
    fallbackSource: string,
    record: SourceRecord | undefined
  ) => {
    const visualStatus = resolveVisualStatus(record, loadingInitial);
    const ts =
      record?.last_successful_fetch ||
      record?.updated_at ||
      record?.last_successful_update ||
      null;

    return {
      name,
      source: record?.source || fallbackSource,
      visualStatus,
      badgeLabel: visualStatus.toUpperCase(),
      lastUpdated: ts
        ? `${formatUtcTimestamp(ts)} (${getDataAgeText(ts)})`
        : loadingInitial
          ? "Checking..."
          : "Not fetched in this process",
      chamberStatus: record?.chamberStatus,
    };
  };

  const feeds = [
    buildRow(
      "Market Quotes",
      marketDataSource || "Market data feed",
      statusData?.market
    ),
    buildRow(
      "Watchlist Fundamentals (109 Tickers)",
      "SEC EDGAR XBRL + FINRA Short Interest + 1Y Beta",
      statusData?.fundamentals
    ),
    buildRow("SEC EDGAR Filings", "U.S. SEC EDGAR", statusData?.sec),
    buildRow(
      "13F Institutional Holdings",
      "SEC EDGAR Form 13F-HR",
      statusData?.sources?.sec_13f
    ),
    buildRow(
      "Form 4 Insider Trades",
      "SEC EDGAR Form 4",
      statusData?.sources?.form4_insider
    ),
    buildRow(
      "House Disclosures",
      "U.S. House Clerk PTR",
      statusData?.sources?.house_disclosures
    ),
    buildRow(
      "Senate Disclosures",
      "U.S. Senate eFD PTR",
      statusData?.sources?.senate_disclosures
    ),
    buildRow(
      "Financial News Aggregator",
      "Financial News RSS & Video Feed",
      statusData?.news
    ),
    buildRow(
      "Space & Orbital Telemetry",
      "Launch Library 2 / CelesTrak SATCAT / Spaceflight News v4",
      statusData?.dyson
    ),
  ];

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#020a18]/62 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          onClick={(e) => e.stopPropagation()}
          className="sb-liquid-glass-modal sb-arena-crystal-panel w-full max-w-xl max-h-[88vh] overflow-y-auto p-6 space-y-5 text-neutral-100 font-mono"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-cyan-500/30 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-300">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-cyan-100 uppercase tracking-wider">
                  Data Status &amp; Feed Freshness
                </h2>
                <p className="text-xs sm:text-sm text-neutral-400 font-sans">
                  Live status reported directly by /api/v1/data-status.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close data status panel"
              className="sb-hologlass-btn sb-hologlass-btn--teal min-w-[44px] min-h-[44px] p-1.5 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {error && (
            <div className="p-3 bg-rose-950/35 border border-rose-500/40 text-rose-200 text-xs font-sans flex items-center justify-between gap-3">
              <span>{error}</span>
              <button
                type="button"
                onClick={loadStatus}
                className="sb-hologlass-btn sb-hologlass-btn--rose min-h-[44px] px-3 py-1.5 text-white font-mono text-[11px] uppercase cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Feed List */}
          <div className="space-y-2.5">
            {feeds.map((feed) => (
              <div
                key={feed.name}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${getRowBorderClasses(
                  feed.visualStatus
                )}`}
              >
                <div className="min-w-0">
                  <div className="font-bold text-white text-xs sm:text-sm">
                    {feed.name}
                  </div>
                  <div className="text-[11px] text-neutral-400 font-sans mt-0.5 truncate">
                    Source: <span className="text-cyan-300">{feed.source}</span>
                  </div>
                  <div className="text-[10px] text-cyan-400/80 font-mono mt-0.5 tabular-nums-strict">
                    Last fetch: {feed.lastUpdated}
                  </div>
                  {feed.chamberStatus && (
                    <div className="text-[10px] text-neutral-400 font-mono mt-0.5">
                      Chamber status:{" "}
                      <span
                        className={
                          feed.chamberStatus === "available"
                            ? "text-emerald-300"
                            : "text-sky-300"
                        }
                      >
                        {feed.chamberStatus}
                      </span>
                    </div>
                  )}
                </div>

                <div className="text-right shrink-0">
                  <span
                    data-feed-status={feed.visualStatus}
                    className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase border ${getBadgeClasses(
                      feed.visualStatus
                    )}`}
                  >
                    {feed.badgeLabel}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                loadStatus();
              }}
              disabled={loading}
              className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] px-4 py-2 text-white text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#00f5d4] ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                onClose();
              }}
              className="sb-hologlass-btn sb-hologlass-btn--teal sb-hologlass-btn--active min-h-[44px] px-5 py-2 text-white font-extrabold text-xs uppercase cursor-pointer"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
