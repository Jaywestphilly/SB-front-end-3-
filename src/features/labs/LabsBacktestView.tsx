import React, { useMemo, useState } from "react";
import {
  Activity,
  Play,
  AlertCircle,
  FileJson,
  Copy,
  Check,
  Scale,
  Terminal,
} from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";

interface AllocationRow {
  ticker: string;
  weight: string;
}

interface PresetBasket {
  id: string;
  label: string;
  description: string;
  rows: AllocationRow[];
}

const PRESET_BASKETS: PresetBasket[] = [
  {
    id: "space_power",
    label: "Space & Orbital Power",
    description: "Launch + LEO comms + baseload grid",
    rows: [
      { ticker: "RKLB", weight: "25" },
      { ticker: "ASTS", weight: "20" },
      { ticker: "PL", weight: "15" },
      { ticker: "CEG", weight: "20" },
      { ticker: "BE", weight: "20" },
    ],
  },
  {
    id: "ai_compute_grid",
    label: "AI Compute & Grid",
    description: "Semiconductors + nuclear/power",
    rows: [
      { ticker: "NVDA", weight: "35" },
      { ticker: "AVGO", weight: "25" },
      { ticker: "CEG", weight: "20" },
      { ticker: "VST", weight: "20" },
    ],
  },
  {
    id: "core_megacap",
    label: "Core Mega-Cap Tech",
    description: "Hyperscaler + silicon anchor",
    rows: [
      { ticker: "NVDA", weight: "40" },
      { ticker: "MSFT", weight: "30" },
      { ticker: "AVGO", weight: "30" },
    ],
  },
];

interface ExtractedMetric {
  label: string;
  value: string;
}

function extractBacktestMetrics(payload: any): ExtractedMetric[] {
  if (!payload || typeof payload !== "object") return [];
  const containers = [
    payload,
    payload.metrics,
    payload.summary,
    payload.result,
    payload.performance,
    payload.sample,
    payload.data,
  ].filter((c) => c && typeof c === "object");

  const specs: Array<{ keys: string[]; label: string; kind: "pct" | "ratio" }> = [
    { keys: ["totalReturnPct", "totalReturn", "cumulativeReturn", "returnPct"], label: "Total Return", kind: "pct" },
    { keys: ["cagrPct", "cagr", "annualizedReturnPct", "annualizedReturn"], label: "Annualized / CAGR", kind: "pct" },
    { keys: ["alphaPct", "alpha", "excessReturnPct", "excessReturn"], label: "Alpha vs Benchmark", kind: "pct" },
    { keys: ["sharpeRatio", "sharpe"], label: "Sharpe Ratio", kind: "ratio" },
    { keys: ["maxDrawdownPct", "maxDrawdown"], label: "Max Drawdown", kind: "pct" },
    { keys: ["volatilityPct", "volatility", "annualizedVolatility"], label: "Volatility", kind: "pct" },
  ];

  const found: ExtractedMetric[] = [];
  for (const spec of specs) {
    let rawVal: number | null = null;
    let matchedKey = "";
    for (const c of containers) {
      for (const k of spec.keys) {
        if (typeof c[k] === "number" && Number.isFinite(c[k])) {
          rawVal = c[k];
          matchedKey = k;
          break;
        }
      }
      if (rawVal !== null) break;
    }
    if (rawVal === null) continue;
    if (spec.kind === "ratio") {
      found.push({ label: spec.label, value: rawVal.toFixed(2) });
    } else {
      const isAlreadyPct = matchedKey.toLowerCase().includes("pct") || Math.abs(rawVal) > 2;
      const pctVal = isAlreadyPct ? rawVal : rawVal * 100;
      const sign = pctVal > 0 ? "+" : "";
      found.push({ label: spec.label, value: `${sign}${pctVal.toFixed(2)}%` });
    }
  }
  return found;
}

export const LabsBacktestView: React.FC = () => {
  const [rows, setRows] = useState<AllocationRow[]>(PRESET_BASKETS[2].rows);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [paymentChallenge, setPaymentChallenge] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [samplePayload, setSamplePayload] = useState<any | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const updateRow = (idx: number, field: keyof AllocationRow, value: string) => {
    setRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r))
    );
  };

  const addRow = () => {
    setRows((prev) => [...prev, { ticker: "", weight: "" }]);
  };

  const removeRow = (idx: number) => {
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const applyPreset = (preset: PresetBasket) => {
    triggerHaptic("selection");
    setRows(preset.rows.map((r) => ({ ...r })));
    setErrorMsg(null);
  };

  const { totalWeight, normalizedAllocation } = useMemo(() => {
    let sum = 0;
    const rawEntries: Array<[string, number]> = [];
    for (const r of rows) {
      const sym = r.ticker.trim().toUpperCase();
      const wt = Number(r.weight);
      if (Number.isFinite(wt) && wt > 0) {
        sum += wt;
        if (sym) rawEntries.push([sym, wt]);
      }
    }
    const alloc: Record<string, number> = {};
    for (const [sym, wt] of rawEntries) {
      const decimal = wt > 1 ? wt / 100 : wt;
      alloc[sym] = Number(decimal.toFixed(4));
    }
    return {
      totalWeight: Number(sum.toFixed(2)),
      normalizedAllocation: alloc,
    };
  }, [rows]);

  const handleNormalizeWeights = () => {
    if (totalWeight <= 0) return;
    triggerHaptic("selection");
    const validIdx = rows
      .map((r, i) => ({ i, wt: Number(r.weight) }))
      .filter((x) => Number.isFinite(x.wt) && x.wt > 0);
    if (validIdx.length === 0) return;

    let runningPct = 0;
    const nextWeights = new Map<number, string>();
    validIdx.forEach((item, pos) => {
      if (pos === validIdx.length - 1) {
        const remainder = Math.max(0, Number((100 - runningPct).toFixed(1)));
        nextWeights.set(item.i, String(remainder));
      } else {
        const scaled = Number(((item.wt / totalWeight) * 100).toFixed(1));
        runningPct += scaled;
        nextWeights.set(item.i, String(scaled));
      }
    });

    setRows((prev) =>
      prev.map((r, idx) =>
        nextWeights.has(idx) ? { ...r, weight: nextWeights.get(idx)! } : r
      )
    );
  };

  const dynamicAgentCurl = useMemo(() => {
    const body = JSON.stringify({ allocation: normalizedAllocation });
    return `curl -X POST "https://stockbloc.ai.studio/api/v1/agent/strategy/evaluate" \\\n  -H "Content-Type: application/json" \\\n  -d '${body}'`;
  }, [normalizedAllocation]);

  const handleCopyCurl = () => {
    triggerHaptic("selection");
    navigator.clipboard?.writeText(dynamicAgentCurl).catch(() => {});
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 2000);
  };

  const handleRunBacktest = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setResult(null);
    setPaymentChallenge(null);
    setErrorMsg(null);

    if (Object.keys(normalizedAllocation).length === 0) {
      setErrorMsg("Enter at least one ticker with a positive weight.");
      setRunning(false);
      return;
    }

    try {
      const res = await fetch("/api/v1/agent/strategy/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ allocation: normalizedAllocation }),
      });
      const json = await res.json().catch(() => null);
      if (res.status === 402) {
        setPaymentChallenge(json);
      } else if (!res.ok) {
        setErrorMsg(
          json?.error || json?.message || `Strategy evaluation returned HTTP ${res.status}.`
        );
      } else {
        setResult(json);
      }
    } catch {
      setErrorMsg("Strategy evaluation service is currently unavailable.");
    } finally {
      setRunning(false);
    }
  };

  const handleInspectSample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/agent/strategy/evaluate/sample", {
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error("Sample unavailable");
      const json = await res.json();
      setSamplePayload(json);
    } catch {
      setErrorMsg("Could not load API schema sample.");
    } finally {
      setLoadingSample(false);
    }
  };

  const resultMetrics = useMemo(() => extractBacktestMetrics(result), [result]);
  const sampleMetrics = useMemo(() => extractBacktestMetrics(samplePayload), [samplePayload]);
  const isSumBalanced = Math.abs(totalWeight - 100) < 0.05;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6 min-w-0 overflow-x-clip">
      <header className="sb-arena-crystal-panel p-5 sm:p-6 space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
          <Activity className="w-4 h-4" />
          <span>Labs · Quant Simulation</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-display font-black text-white">
          Strategy Backtest &amp; Quant Simulation
        </h1>
        <p className="text-xs sm:text-sm font-sans text-slate-300 max-w-2xl">
          Submit a portfolio allocation directly to Stock Bloc&apos;s live{" "}
          <code className="text-cyan-300 font-mono">POST /api/v1/agent/strategy/evaluate</code>{" "}
          backtest endpoint ($0.10 USDC via x402). Results come strictly from the server engine.
        </p>
      </header>

      {/* Thematic Investor Presets */}
      <section aria-label="Thematic portfolio presets" className="space-y-2">
        <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-200/80">
          One-Click Investor Baskets
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {PRESET_BASKETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`backtest-preset-${preset.id}`}
              onClick={() => applyPreset(preset)}
              className="sb-crystal-slab text-left p-3.5 transition-all cursor-pointer"
            >
              <div className="text-xs font-mono font-bold text-white">{preset.label}</div>
              <div className="text-[11px] font-sans text-slate-300 mt-0.5">
                {preset.description}
              </div>
              <div className="text-[10px] font-mono text-[#00f5d4] mt-1.5">
                {preset.rows.map((r) => `${r.ticker} ${r.weight}%`).join(" · ")}
              </div>
            </button>
          ))}
        </div>
      </section>

      <form
        onSubmit={handleRunBacktest}
        className="sb-arena-crystal-panel p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-200">
              Allocation Weights (%)
            </h2>
            <span
              data-testid="backtest-weight-total"
              className={`sb-crystal-cut px-2.5 py-0.5 text-[11px] font-mono font-bold tabular-nums border ${
                isSumBalanced
                  ? "bg-emerald-500/15 border-emerald-400/45 text-emerald-300"
                  : "bg-cyan-500/15 border-cyan-400/45 text-cyan-200"
              }`}
            >
              Total: {totalWeight}%
            </span>
            {!isSumBalanced && totalWeight > 0 && (
              <button
                type="button"
                data-testid="backtest-normalize-btn"
                onClick={handleNormalizeWeights}
                className="sb-crystal-cut min-h-[34px] px-2.5 py-1 text-[11px] font-mono bg-[#030f18]/90 border border-[#00f5d4]/45 text-[#00f5d4] hover:border-[#00f5d4] inline-flex items-center gap-1 cursor-pointer"
              >
                <Scale className="w-3 h-3" />
                <span>Normalize to 100%</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={addRow}
            className="sb-crystal-cut min-h-[36px] px-3 py-1 text-[11px] font-mono bg-[#030f18]/90 border border-[#00f5d4]/35 text-cyan-200 hover:text-white hover:border-[#00f5d4] cursor-pointer"
          >
            + Add Ticker
          </button>
        </div>

        <div className="space-y-2">
          {rows.map((row, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                aria-label={`Ticker ${idx + 1}`}
                value={row.ticker}
                onChange={(e) => updateRow(idx, "ticker", e.target.value)}
                placeholder="Ticker (e.g. NVDA)"
                className="sb-crystal-cut flex-1 min-w-0 min-h-[40px] px-3 py-1.5 bg-[#030f18]/90 border border-[#00f5d4]/28 text-xs font-mono text-white uppercase focus:outline-none focus:border-[#00f5d4]"
              />
              <input
                type="number"
                aria-label={`Weight percent ${idx + 1}`}
                min="0"
                max="100"
                step="0.1"
                value={row.weight}
                onChange={(e) => updateRow(idx, "weight", e.target.value)}
                placeholder="Weight %"
                className="sb-crystal-cut w-24 sm:w-28 min-h-[40px] px-3 py-1.5 bg-[#030f18]/90 border border-[#00f5d4]/28 text-xs font-mono text-white focus:outline-none focus:border-[#00f5d4]"
              />
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeRow(idx)}
                  className="sb-crystal-cut min-h-[40px] px-2.5 py-1.5 text-xs font-mono text-slate-300 hover:text-rose-300 border border-cyan-400/20 bg-[#030f18]/80 cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={running}
            className="sb-crystal-cut min-h-[48px] px-5 py-2.5 bg-cyan-400/20 hover:bg-cyan-400/30 border border-cyan-300/60 text-white text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 text-[#00f5d4]" />
            <span>{running ? "Evaluating..." : "Run Live Backtest"}</span>
          </button>

          <button
            type="button"
            onClick={handleInspectSample}
            disabled={loadingSample}
            className="sb-crystal-cut min-h-[48px] px-4 py-2.5 bg-[#030f18]/90 border border-[#00f5d4]/35 hover:border-[#00f5d4] text-cyan-200 hover:text-white text-xs font-mono inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>{loadingSample ? "Loading..." : "Inspect Free API Schema Sample"}</span>
          </button>
        </div>
      </form>

      {/* Dynamic Autonomous Agent Curl Snippet */}
      <section className="sb-arena-crystal-panel p-4 sm:p-5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
            <Terminal className="w-3.5 h-3.5" />
            <span>Live Agent Request Snippet (Reflects Your Weights)</span>
          </div>
          <button
            type="button"
            data-testid="backtest-copy-curl-btn"
            onClick={handleCopyCurl}
            className="sb-crystal-cut min-h-[34px] px-2.5 py-1 border border-cyan-400/25 bg-[#030f18]/90 text-[11px] font-mono text-slate-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            {copiedCurl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copiedCurl ? "Copied" : "Copy curl"}</span>
          </button>
        </div>
        <pre
          data-testid="backtest-agent-curl"
          className="sb-crystal-cut p-3 bg-[#030c14]/90 border border-[#00f5d4]/22 text-[11px] font-mono text-cyan-200 overflow-x-auto"
        >
          {dynamicAgentCurl}
        </pre>
      </section>

      {errorMsg && (
        <div
          role="status"
          className="sb-crystal-cut p-4 bg-rose-950/35 border border-rose-400/45 text-rose-200 text-xs font-sans flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {paymentChallenge && (
        <div className="sb-arena-crystal-panel p-5 border-cyan-400/50 space-y-2">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300">
            x402 Payment Required ($0.10 USDC on Base)
          </h3>
          <p className="text-xs font-sans text-slate-300">
            Live multi-year strategy evaluation is a priced x402 endpoint. Pay per call via an x402-compatible client or agent wallet with no subscription required.
          </p>
          <pre className="sb-crystal-cut p-3 bg-[#030c14]/90 border border-[#00f5d4]/22 text-[11px] font-mono text-cyan-200 overflow-x-auto">
            {JSON.stringify(paymentChallenge, null, 2)}
          </pre>
        </div>
      )}

      {result && (
        <div className="sb-arena-crystal-panel p-5 border-emerald-400/45 space-y-3">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#00ff9d]">
            Live Server Backtest Response
          </h3>
          {resultMetrics.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono tabular-nums">
              {resultMetrics.map((m) => (
                <div
                  key={m.label}
                  className="sb-crystal-cut p-3 bg-[#030f18]/90 border border-emerald-400/30"
                >
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    {m.label}
                  </div>
                  <div className="text-base font-black text-white mt-0.5">{m.value}</div>
                </div>
              ))}
            </div>
          )}
          <pre className="sb-crystal-cut p-3 bg-[#030c14]/90 border border-[#00f5d4]/22 text-[11px] font-mono text-slate-200 overflow-x-auto">
            {JSON.stringify(result, null, 2)}
          </pre>
        </div>
      )}

      {samplePayload && (
        <div className="sb-arena-crystal-panel p-5 space-y-3">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300">
            API Response Schema Sample (/api/v1/agent/strategy/evaluate/sample)
          </h3>
          <p className="text-xs font-sans text-slate-300">
            Reference schema returned by the free sample endpoint — not a live backtest of your portfolio above.
          </p>
          {sampleMetrics.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono tabular-nums">
              {sampleMetrics.map((m) => (
                <div
                  key={m.label}
                  className="sb-crystal-cut p-3 bg-[#030f18]/90 border border-[#00f5d4]/25"
                >
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    {m.label} (Sample)
                  </div>
                  <div className="text-base font-black text-cyan-200 mt-0.5">{m.value}</div>
                </div>
              ))}
            </div>
          )}
          <pre className="sb-crystal-cut p-3 bg-[#030c14]/90 border border-[#00f5d4]/22 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-80">
            {JSON.stringify(samplePayload, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
};

