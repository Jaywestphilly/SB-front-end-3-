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
  updated_at?: string;
  last_successful_update?: string;
  source?: string;
  data_age_seconds?: number;
  status?: string;
  stale?: boolean;
}

interface DataStatusPayload {
  market?: SourceRecord;
  sec?: SourceRecord;
  dyson?: SourceRecord;
  news?: SourceRecord;
  server_time?: string;
}

export const DataStatusPanel: React.FC<DataStatusPanelProps> = ({
  isOpen,
  onClose,
}) => {
  const { marketDataUpdatedAt, marketDataIsStale, marketDataSource } =
    useMarketStore();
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
    } catch (err: any) {
      clearTimeout(timeoutId);
      setError(err?.message || "Could not load /api/v1/data-status");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    loadStatus();
  }, [isOpen, loadStatus]);

  if (!isOpen) return null;

  const market = statusData?.market;
  const sec = statusData?.sec;
  const dyson = statusData?.dyson;
  const news = statusData?.news;

  const marketStale =
    market !== undefined
      ? Boolean(market.stale || market.status === "stale")
      : marketDataIsStale;
  const secStale =
    sec !== undefined ? Boolean(sec.stale || sec.status === "stale") : false;
  const dysonStale =
    dyson !== undefined
      ? Boolean(dyson.stale || dyson.status === "stale")
      : false;
  const newsStale =
    news !== undefined ? Boolean(news.stale || news.status === "stale") : false;

  const marketTs = market?.updated_at || marketDataUpdatedAt;
  const secTs = sec?.updated_at;
  const dysonTs = dyson?.updated_at;
  const newsTs = news?.updated_at;

  const feeds = [
    {
      name: "Market Quotes (Core)",
      source: market?.source || marketDataSource || "Market data feed",
      status: marketStale ? "STALE" : "FRESH",
      lastUpdated: marketTs
        ? `${formatUtcTimestamp(marketTs)} (${getDataAgeText(marketTs)})`
        : "Not yet verified",
      isStale: marketStale,
    },
    {
      name: "SEC EDGAR Filings (Core)",
      source: sec?.source || "U.S. SEC EDGAR",
      status: secStale ? "STALE" : "FRESH",
      lastUpdated: secTs
        ? `${formatUtcTimestamp(secTs)} (${getDataAgeText(secTs)})`
        : "Not yet verified",
      isStale: secStale,
    },
    {
      name: "Space & Orbital Telemetry",
      source: dyson?.source || "Launch Library / CelesTrak / Spaceflight News",
      status: dysonStale ? "STALE" : "FRESH",
      lastUpdated: dysonTs
        ? `${formatUtcTimestamp(dysonTs)} (${getDataAgeText(dysonTs)})`
        : "Not yet verified",
      isStale: dysonStale,
    },
    {
      name: "Financial News Aggregator",
      source: news?.source || "Financial News RSS & Video Feed",
      status: newsStale ? "STALE" : "FRESH",
      lastUpdated: newsTs
        ? `${formatUtcTimestamp(newsTs)} (${getDataAgeText(newsTs)})`
        : "Not yet verified",
      isStale: newsStale,
    },
  ];

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xl bg-[#040f18] border border-cyan-500/40 rounded-2xl p-6 space-y-5 text-neutral-100 shadow-2xl font-mono"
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
              className="p-1.5 hover:bg-cyan-950 rounded-lg text-neutral-400 hover:text-white cursor-pointer"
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
                className="px-2.5 py-1 bg-rose-900/60 hover:bg-rose-800/70 text-white font-mono text-[11px] uppercase cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Feed List */}
          <div className="space-y-3">
            {feeds.map((feed) => (
              <div
                key={feed.name}
                className={`p-3.5 rounded-xl bg-black/60 border flex items-center justify-between gap-3 ${
                  feed.isStale
                    ? "border-amber-500/45 bg-amber-950/15"
                    : "border-cyan-500/20"
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold text-white text-xs sm:text-sm">
                    {feed.name}
                  </div>
                  <div className="text-[11px] text-neutral-400 font-sans mt-0.5 truncate">
                    Source: <span className="text-cyan-300">{feed.source}</span>
                  </div>
                  <div className="text-[10px] text-cyan-400/80 font-mono mt-0.5 tabular-nums-strict">
                    Last updated: {feed.lastUpdated}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase border ${
                      feed.isStale
                        ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                        : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    }`}
                  >
                    {loading && !statusData ? "CHECKING" : feed.status}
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
              className="px-3.5 py-2 rounded-xl bg-black/70 border border-cyan-500/35 hover:border-cyan-400 text-cyan-200 text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                onClose();
              }}
              className="px-5 py-2 rounded-xl bg-cyan-500 text-black font-extrabold text-xs uppercase hover:bg-cyan-400 transition-all cursor-pointer"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
