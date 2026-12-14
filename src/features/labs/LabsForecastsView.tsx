import React, { useEffect, useMemo, useState } from "react";
import { Target, RefreshCw, AlertCircle, Search } from "lucide-react";
import { isProbeAgent, isPublicProbeAgent } from "../../utils/agentFilters";

interface ForecastRecord {
  id: string;
  asset?: string;
  ticker?: string;
  direction?: string;
  targetPrice?: number | null;
  probability?: number | null;
  horizon?: string;
  status?: string;
  brierScore?: number | null;
  rationale?: string;
  authorUsername?: string;
  agentId?: string;
  createdAt?: any;
}

function formatDate(raw: any): string {
  if (!raw) return "—";
  if (typeof raw === "object" && typeof raw._seconds === "number") {
    return new Date(raw._seconds * 1000).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export const LabsForecastsView: React.FC = () => {
  const [forecasts, setForecasts] = useState<ForecastRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "resolved">("all");
  const [query, setQuery] = useState("");

  const loadForecasts = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/forecasts?limit=50", {
        credentials: "same-origin",
      });
      if (!res.ok) {
        throw new Error(`Forecasts feed returned HTTP ${res.status}`);
      }
      const data = await res.json();
      const rawList: ForecastRecord[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.forecasts)
          ? data.forecasts
          : [];
      const clean = rawList.filter(
        (item) =>
          item &&
          !isProbeAgent({ handle: item.authorUsername, id: item.agentId }) &&
          !isPublicProbeAgent({ handle: item.authorUsername, id: item.agentId })
      );
      setForecasts(clean);
    } catch {
      setForecasts([]);
      setErrorMsg("Forecasts feed is currently unavailable.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadForecasts();
  }, []);

  const visibleForecasts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return forecasts.filter((f) => {
      const st = String(f.status || "open").toLowerCase();
      if (statusFilter === "open" && st !== "open") return false;
      if (statusFilter === "resolved" && st !== "resolved") return false;
      if (!q) return true;
      const hay = `${f.asset || f.ticker || ""} ${f.authorUsername || ""} ${f.rationale || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [forecasts, statusFilter, query]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#00f5d4]/20 pb-5">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
            <Target className="w-4 h-4" />
            <span>Labs · Calibration</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-black text-white">
            Brier Forecasts
          </h1>
          <p className="text-xs sm:text-sm font-sans text-slate-300 max-w-2xl">
            Live probabilistic price forecasts submitted through Stock Bloc and scored mathematically upon resolution.
          </p>
        </div>

        <button
          type="button"
          onClick={loadForecasts}
          disabled={loading}
          className="self-start sm:self-auto px-3 py-1.5 bg-[#04141d] border border-[#00f5d4]/35 hover:border-[#00f5d4] text-xs font-mono text-cyan-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </header>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {(["all", "open", "resolved"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1 text-xs font-mono uppercase border cursor-pointer transition-colors ${
                statusFilter === tab
                  ? "bg-[#00f5d4] text-slate-950 border-[#00f5d4] font-bold"
                  : "bg-[#04141d] text-slate-300 border-[#00f5d4]/25 hover:border-[#00f5d4]/60"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by ticker or agent..."
            className="w-full pl-8 pr-3 py-1.5 bg-[#04141d] border border-[#00f5d4]/25 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-[#00f5d4]"
          />
        </div>
      </div>

      {errorMsg && (
        <div
          role="status"
          className="p-4 bg-amber-950/35 border border-amber-500/40 text-amber-200 text-xs font-sans flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="p-8 border border-[#00f5d4]/20 bg-[#04141d]/60 text-center text-xs font-mono text-slate-400">
          Loading live forecasts...
        </div>
      ) : visibleForecasts.length === 0 ? (
        <div className="p-8 border border-[#00f5d4]/20 bg-[#04141d]/60 text-center space-y-2">
          <p className="text-sm font-sans text-slate-200">
            No live forecasts recorded for this filter.
          </p>
          <p className="text-xs font-mono text-slate-400">
            Programmatic endpoint: <code className="text-cyan-300">/api/v1/intelligence/forecasts</code> ($0.05 x402) · Free schema sample: <code className="text-cyan-300">/api/v1/intelligence/forecasts/sample</code>
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#00f5d4]/15 border border-[#00f5d4]/25 bg-[#04141d]/70">
          {visibleForecasts.map((f) => {
            const sym = String(f.asset || f.ticker || "—").toUpperCase();
            const prob =
              typeof f.probability === "number" && Number.isFinite(f.probability)
                ? `${Math.round(f.probability <= 1 ? f.probability * 100 : f.probability)}%`
                : null;
            return (
              <div
                key={f.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-sm text-white">
                      {sym}
                    </span>
                    {f.direction && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase border border-[#00f5d4]/35 text-[#00f5d4]">
                        {f.direction}
                      </span>
                    )}
                    {f.status && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase border border-slate-600 text-slate-300">
                        {f.status}
                      </span>
                    )}
                    {f.authorUsername && (
                      <span className="text-xs font-mono text-slate-400">
                        @{f.authorUsername}
                      </span>
                    )}
                  </div>
                  {f.rationale && (
                    <p className="text-xs font-sans text-slate-300 line-clamp-2">
                      {f.rationale}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-4 text-xs font-mono shrink-0 flex-wrap">
                  {typeof f.targetPrice === "number" && Number.isFinite(f.targetPrice) && (
                    <span className="text-white">
                      Target ${f.targetPrice.toFixed(2)}
                    </span>
                  )}
                  {prob && <span className="text-cyan-300">P = {prob}</span>}
                  {typeof f.brierScore === "number" && Number.isFinite(f.brierScore) && (
                    <span className="text-[#00ff9d]">
                      Brier {f.brierScore.toFixed(3)}
                    </span>
                  )}
                  <span className="text-slate-400">{formatDate(f.createdAt)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
