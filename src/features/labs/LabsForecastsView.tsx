import React, { useEffect, useMemo, useState } from "react";
import {
  Target,
  RefreshCw,
  AlertCircle,
  Search,
  Calculator,
  Terminal,
  Copy,
  Check,
  FileJson,
  ArrowUpRight,
} from "lucide-react";
import { isProbeAgent, isPublicProbeAgent } from "../../utils/agentFilters";
import { StockTicker } from "../../types";
import { triggerHaptic } from "../../utils/haptics";

interface LabsForecastsViewProps {
  allStocks?: StockTicker[];
  onSelectStock?: (stock: StockTicker) => void;
}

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

const FORECAST_AGENT_CURL = `curl -X POST "https://stockbloc.ai.studio/api/v1/intelligence/forecasts" \\
  -H "Content-Type: application/json" \\
  -d '{"asset":"RKLB","direction":"bullish","probability":0.72,"horizon":"90d","rationale":"Neutron cadence & orbital launch backlog"}'`;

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

function getBrierBand(score: number): { label: string; colorClass: string } {
  if (score <= 0.09) return { label: "Elite calibration", colorClass: "text-emerald-300" };
  if (score <= 0.18) return { label: "Well-calibrated", colorClass: "text-[#00f5d4]" };
  if (score <= 0.25) return { label: "Coin-flip baseline (0.25)", colorClass: "text-amber-300" };
  return { label: "Overconfident miss penalty", colorClass: "text-rose-300" };
}

export const LabsForecastsView: React.FC<LabsForecastsViewProps> = ({
  allStocks = [],
  onSelectStock,
}) => {
  const [forecasts, setForecasts] = useState<ForecastRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "resolved">("all");
  const [query, setQuery] = useState("");

  // Interactive Brier Calibration Calculator state
  const [calcProbPct, setCalcProbPct] = useState<number>(70);
  const [calcOutcome, setCalcOutcome] = useState<0 | 1>(1);

  // Agent API & Free Sample state
  const [showAgentPanel, setShowAgentPanel] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [samplePayload, setSamplePayload] = useState<any | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const loadForecasts = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/intelligence/forecasts?limit=50", {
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

  const summaryStats = useMemo(() => {
    let open = 0;
    let resolved = 0;
    const brierValues: number[] = [];
    for (const f of forecasts) {
      const st = String(f.status || "open").toLowerCase();
      if (st === "resolved") resolved += 1;
      else open += 1;
      if (typeof f.brierScore === "number" && Number.isFinite(f.brierScore)) {
        brierValues.push(f.brierScore);
      }
    }
    const avgBrier =
      brierValues.length > 0
        ? brierValues.reduce((acc, v) => acc + v, 0) / brierValues.length
        : null;
    return { total: forecasts.length, open, resolved, avgBrier };
  }, [forecasts]);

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

  const calcP = calcProbPct / 100;
  const calcBrier = Math.pow(calcP - calcOutcome, 2);
  const calcBand = getBrierBand(calcBrier);

  const handleOpenTicker = (symbol: string) => {
    if (!onSelectStock) return;
    const cleanSym = symbol.trim().toUpperCase();
    if (!cleanSym || cleanSym === "—") return;
    triggerHaptic("selection");
    const existing = allStocks.find((s) => s.symbol.toUpperCase() === cleanSym);
    if (existing) {
      onSelectStock(existing);
      return;
    }
    onSelectStock({
      symbol: cleanSym,
      name: cleanSym,
      price: 0,
      change: 0,
      changePercent: 0,
      category: "asymmetry",
      sparkline: [],
      history: {},
      marketCap: "—",
      high52: 0,
      low52: 0,
      volume: "—",
      description: `Live Stock Bloc dossier for ${cleanSym}.`,
      tags: ["Forecast"],
      quotePending: true,
    });
  };

  const handleCopyCurl = () => {
    triggerHaptic("selection");
    navigator.clipboard?.writeText(FORECAST_AGENT_CURL).catch(() => {});
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 2000);
  };

  const handleLoadSample = async () => {
    setLoadingSample(true);
    setSampleError(null);
    try {
      const res = await fetch("/api/v1/intelligence/forecasts/sample", {
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setSamplePayload(json);
    } catch {
      setSampleError("Could not load free forecast schema sample.");
    } finally {
      setLoadingSample(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6 min-w-0 overflow-x-clip">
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
            Live probabilistic price forecasts submitted through Stock Bloc and scored mathematically upon resolution using the strictly proper Brier score.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            data-testid="forecasts-agent-api-toggle"
            onClick={() => setShowAgentPanel((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#04141d] border border-[#00f5d4]/35 hover:border-[#00f5d4] text-xs font-mono text-cyan-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>{showAgentPanel ? "Hide Agent API" : "Agent API & Sample"}</span>
          </button>
          <button
            type="button"
            onClick={loadForecasts}
            disabled={loading}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#04141d] border border-[#00f5d4]/35 hover:border-[#00f5d4] text-xs font-mono text-cyan-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Summary Metrics Strip */}
      <section
        aria-label="Forecast registry summary"
        className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums"
      >
        <div className="rounded-xl border border-[#00f5d4]/25 bg-[#04141d]/75 px-4 py-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Recorded</div>
          <div className="text-lg font-black text-white mt-0.5">
            {loading ? "—" : summaryStats.total}
          </div>
        </div>
        <div className="rounded-xl border border-[#00f5d4]/25 bg-[#04141d]/75 px-4 py-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Open</div>
          <div className="text-lg font-black text-[#00f5d4] mt-0.5">
            {loading ? "—" : summaryStats.open}
          </div>
        </div>
        <div className="rounded-xl border border-[#00f5d4]/25 bg-[#04141d]/75 px-4 py-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Resolved</div>
          <div className="text-lg font-black text-white mt-0.5">
            {loading ? "—" : summaryStats.resolved}
          </div>
        </div>
        <div className="rounded-xl border border-[#00f5d4]/25 bg-[#04141d]/75 px-4 py-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Avg Brier</div>
          <div className="text-lg font-black text-emerald-300 mt-0.5">
            {summaryStats.avgBrier !== null ? summaryStats.avgBrier.toFixed(3) : "—"}
          </div>
        </div>
      </section>

      {/* Agent API & Free Schema Sample Drawer */}
      {showAgentPanel && (
        <section
          data-testid="forecasts-agent-api-panel"
          className="rounded-2xl border border-[#00f5d4]/30 bg-[#04141d]/85 p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
              Autonomous Agent Forecast Endpoint ($0.05 USDC · x402)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="forecasts-copy-curl-btn"
                onClick={handleCopyCurl}
                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-white/15 bg-[#020810] text-[11px] font-mono text-slate-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedCurl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCurl ? "Copied" : "Copy curl"}</span>
              </button>
              <button
                type="button"
                data-testid="forecasts-load-sample-btn"
                onClick={handleLoadSample}
                disabled={loadingSample}
                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#00f5d4]/40 bg-[#020810] hover:border-[#00f5d4] text-[11px] font-mono text-[#00f5d4] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <FileJson className="w-3 h-3" />
                <span>{loadingSample ? "Loading..." : "Preview Free Sample"}</span>
              </button>
            </div>
          </div>

          <pre className="p-3 rounded-xl bg-[#020810] border border-[#00f5d4]/20 text-[11px] font-mono text-cyan-200 overflow-x-auto">
            {FORECAST_AGENT_CURL}
          </pre>

          {sampleError && (
            <p className="text-xs font-mono text-amber-300">{sampleError}</p>
          )}

          {samplePayload && (
            <div data-testid="forecasts-sample-preview" className="space-y-1.5">
              <div className="text-[11px] font-mono text-slate-400">
                Free schema sample from <code>/api/v1/intelligence/forecasts/sample</code>:
              </div>
              <pre className="p-3 rounded-xl bg-[#020810] border border-[#00f5d4]/20 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-64">
                {JSON.stringify(samplePayload, null, 2)}
              </pre>
            </div>
          )}
        </section>
      )}

      {/* Interactive Brier Calibration Calculator */}
      <section
        data-testid="brier-calculator"
        className="rounded-2xl border border-[#00f5d4]/25 bg-[#04141d]/75 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
            <Calculator className="w-4 h-4" />
            <span>Interactive Brier Score Calculator</span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Formula: (p − o)² · Lower is better (0.000 = perfect)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-mono">
              <label htmlFor="brier-prob-slider" className="text-slate-300">
                Forecast Probability (p)
              </label>
              <span className="text-[#00f5d4] font-bold tabular-nums">{calcProbPct}%</span>
            </div>
            <input
              id="brier-prob-slider"
              aria-label="Forecast probability percentage"
              type="range"
              min={0}
              max={100}
              step={1}
              value={calcProbPct}
              onChange={(e) => setCalcProbPct(Number(e.target.value))}
              className="w-full accent-[#00f5d4] cursor-pointer"
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-mono text-slate-300">Actual Outcome (o)</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCalcOutcome(1)}
                className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-mono font-bold border cursor-pointer transition-colors ${
                  calcOutcome === 1
                    ? "bg-[#00f5d4] text-slate-950 border-[#00f5d4]"
                    : "bg-[#020810] text-slate-300 border-white/15 hover:border-[#00f5d4]/50"
                }`}
              >
                Happened (1)
              </button>
              <button
                type="button"
                onClick={() => setCalcOutcome(0)}
                className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-mono font-bold border cursor-pointer transition-colors ${
                  calcOutcome === 0
                    ? "bg-[#00f5d4] text-slate-950 border-[#00f5d4]"
                    : "bg-[#020810] text-slate-300 border-white/15 hover:border-[#00f5d4]/50"
                }`}
              >
                Did Not (0)
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-[#020810] border border-[#00f5d4]/25 p-3 font-mono tabular-nums">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Resulting Brier Score
            </div>
            <div
              data-testid="brier-calc-score"
              className="text-2xl font-black text-white mt-0.5"
            >
              {calcBrier.toFixed(4)}
            </div>
            <div className={`text-[11px] font-sans mt-0.5 ${calcBand.colorClass}`}>
              {calcBand.label}
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {(["all", "open", "resolved"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-mono uppercase border cursor-pointer transition-colors ${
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
            className="w-full min-h-[36px] pl-8 pr-3 py-1.5 rounded-lg bg-[#04141d] border border-[#00f5d4]/25 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-[#00f5d4]"
          />
        </div>
      </div>

      {errorMsg && (
        <div
          role="status"
          className="p-4 rounded-xl bg-amber-950/35 border border-amber-500/40 text-amber-200 text-xs font-sans flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="p-8 rounded-2xl border border-[#00f5d4]/20 bg-[#04141d]/60 text-center text-xs font-mono text-slate-400">
          Loading live forecasts...
        </div>
      ) : visibleForecasts.length === 0 ? (
        <div className="p-8 rounded-2xl border border-[#00f5d4]/20 bg-[#04141d]/60 text-center space-y-2">
          <p className="text-sm font-sans text-slate-200">
            No live forecasts recorded for this filter.
          </p>
          <p className="text-xs font-mono text-slate-400">
            Programmatic endpoint: <code className="text-cyan-300">/api/v1/intelligence/forecasts</code> ($0.05 x402) · Free schema sample: <code className="text-cyan-300">/api/v1/intelligence/forecasts/sample</code>
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#00f5d4]/15 rounded-2xl border border-[#00f5d4]/25 bg-[#04141d]/70 overflow-hidden">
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
                    {onSelectStock && sym !== "—" ? (
                      <button
                        type="button"
                        data-testid={`forecast-ticker-${sym}`}
                        onClick={() => handleOpenTicker(sym)}
                        className="font-mono font-bold text-sm text-white hover:text-[#00f5d4] inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>{sym}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#00f5d4]" />
                      </button>
                    ) : (
                      <span className="font-mono font-bold text-sm text-white">
                        {sym}
                      </span>
                    )}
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

                <div className="flex items-center gap-4 text-xs font-mono shrink-0 flex-wrap tabular-nums">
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

