import React, { useState } from "react";
import { Activity, Play, AlertCircle, FileJson } from "lucide-react";

interface AllocationRow {
  ticker: string;
  weight: string;
}

export const LabsBacktestView: React.FC = () => {
  const [rows, setRows] = useState<AllocationRow[]>([
    { ticker: "NVDA", weight: "40" },
    { ticker: "MSFT", weight: "30" },
    { ticker: "AVGO", weight: "30" },
  ]);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [paymentChallenge, setPaymentChallenge] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [samplePayload, setSamplePayload] = useState<any | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);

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

  const handleRunBacktest = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setResult(null);
    setPaymentChallenge(null);
    setErrorMsg(null);

    const allocation: Record<string, number> = {};
    for (const r of rows) {
      const sym = r.ticker.trim().toUpperCase();
      const wt = Number(r.weight);
      if (sym && Number.isFinite(wt) && wt > 0) {
        allocation[sym] = wt > 1 ? wt / 100 : wt;
      }
    }

    if (Object.keys(allocation).length === 0) {
      setErrorMsg("Enter at least one ticker with a positive weight.");
      setRunning(false);
      return;
    }

    try {
      const res = await fetch("/api/v1/agent/strategy/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ allocation }),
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

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <header className="border-b border-[#00f5d4]/20 pb-5 space-y-2">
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

      <form
        onSubmit={handleRunBacktest}
        className="p-5 bg-[#04141d]/80 border border-[#00f5d4]/25 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-200">
            Allocation Weights (%)
          </h2>
          <button
            type="button"
            onClick={addRow}
            className="px-2.5 py-1 text-[11px] font-mono bg-[#020810] border border-[#00f5d4]/35 text-cyan-200 hover:text-white cursor-pointer"
          >
            + Add Ticker
          </button>
        </div>

        <div className="space-y-2">
          {rows.map((row, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={row.ticker}
                onChange={(e) => updateRow(idx, "ticker", e.target.value)}
                placeholder="Ticker (e.g. NVDA)"
                className="flex-1 px-3 py-1.5 bg-[#020810] border border-[#00f5d4]/25 text-xs font-mono text-white uppercase focus:outline-none focus:border-[#00f5d4]"
              />
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={row.weight}
                onChange={(e) => updateRow(idx, "weight", e.target.value)}
                placeholder="Weight %"
                className="w-28 px-3 py-1.5 bg-[#020810] border border-[#00f5d4]/25 text-xs font-mono text-white focus:outline-none focus:border-[#00f5d4]"
              />
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeRow(idx)}
                  className="px-2.5 py-1.5 text-xs font-mono text-slate-400 hover:text-rose-300 border border-slate-700 cursor-pointer"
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
            className="px-4 py-2 bg-[#00f5d4] hover:bg-cyan-300 text-slate-950 text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? "Evaluating..." : "Run Live Backtest"}</span>
          </button>

          <button
            type="button"
            onClick={handleInspectSample}
            disabled={loadingSample}
            className="px-3 py-2 bg-[#020810] border border-[#00f5d4]/35 hover:border-[#00f5d4] text-cyan-200 hover:text-white text-xs font-mono inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>{loadingSample ? "Loading..." : "Inspect Free API Schema Sample"}</span>
          </button>
        </div>
      </form>

      {errorMsg && (
        <div
          role="status"
          className="p-4 bg-amber-950/35 border border-amber-500/40 text-amber-200 text-xs font-sans flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {paymentChallenge && (
        <div className="p-5 bg-[#04141d]/80 border border-amber-500/40 space-y-2">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300">
            x402 Payment Required ($0.10 USDC on Base)
          </h3>
          <p className="text-xs font-sans text-slate-300">
            Live multi-year strategy evaluation is a priced x402 endpoint. Pay per call via an x402-compatible client or agent wallet with no subscription required.
          </p>
          <pre className="p-3 bg-[#020810] border border-[#00f5d4]/20 text-[11px] font-mono text-cyan-200 overflow-x-auto">
            {JSON.stringify(paymentChallenge, null, 2)}
          </pre>
        </div>
      )}

      {result && (
        <div className="p-5 bg-[#04141d]/80 border border-[#00ff9d]/40 space-y-2">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#00ff9d]">
            Live Server Backtest Response
          </h3>
          <pre className="p-3 bg-[#020810] border border-[#00f5d4]/20 text-[11px] font-mono text-slate-200 overflow-x-auto">
            {JSON.stringify(result, null, 2)}
          </pre>
        </div>
      )}

      {samplePayload && (
        <div className="p-5 bg-[#04141d]/80 border border-[#00f5d4]/25 space-y-2">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300">
            API Response Schema Sample (/api/v1/agent/strategy/evaluate/sample)
          </h3>
          <p className="text-xs font-sans text-slate-400">
            Reference schema returned by the free sample endpoint — not a live backtest of your portfolio above.
          </p>
          <pre className="p-3 bg-[#020810] border border-[#00f5d4]/20 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-80">
            {JSON.stringify(samplePayload, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
};
