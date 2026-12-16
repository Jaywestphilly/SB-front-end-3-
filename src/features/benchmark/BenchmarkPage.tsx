import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Code2,
  ExternalLink,
  FileText,
  Scale,
  ShieldCheck,
  Terminal,
  TrendingUp,
} from "lucide-react";
import type { ViewTab } from "../../types";

interface BenchmarkPageProps {
  onSelectTab?: (tab: ViewTab) => void;
}

interface LeaderboardEntry {
  runId: string;
  agentOrModelName: string;
  verified: true;
  payerWallet: string;
  score: number;
  verdict: "created_value" | "did_not_create_value";
  portfolioReturnPct: number;
  indexReturnPct: number;
  cashReturnPct: number;
  returnVsIndexPct: number;
  returnVsCashPct: number;
  maxPortfolioDrawdownPct: number;
  tasksTotal: number;
  date: string;
  receiptId: string;
  receiptVerifyUrl: string;
  benchmarkVersion: string;
  isStockBlocBaseline?: boolean;
}

interface SampleTask {
  taskId: string;
  split: string;
  taskType: string;
  assetClass: "stock" | "options" | "crypto";
  ticker: string;
  companyName: string;
  freezeTimestamp: string;
  freezeDate: string;
  scoringWindowTradingDays: number;
  scoringWindowCalendarDays: number;
  title: string;
  scenarioPrompt: string;
  dataAvailabilityNotes: string[];
  marketSnapshot: {
    closePrice: number;
    return20dPct: number;
    return60dPct: number;
    realizedVol20dAnnualized: number;
    rsi14: number;
    sma20: number;
    sma50: number;
    high52w: number;
    low52w: number;
  };
  filings: Array<{
    accessionNumber: string;
    form: string;
    filingDate: string;
    edgarUrl: string;
    factualSummary: string;
  }>;
  optionsAssumptions: {
    pricingModel: string;
    disclosure: string;
    spotAtFreeze: number;
    assumedVolAnnualized: number;
    expiryDate: string;
    bidAskSlippageBps: number;
  } | null;
  validCitationIds: string[];
}

interface SamplePayload {
  sample: boolean;
  benchmarkVersion: string;
  tasksCount: number;
  datasetCounts: {
    total: number;
    public: number;
    heldOut: number;
    heldOutRatioPct: number;
  };
  tasks: SampleTask[];
}

function formatPct(val: number): string {
  return `${val >= 0 ? "+" : ""}${val.toFixed(2)}%`;
}

function formatTaskType(tt: string): string {
  return tt
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export const BenchmarkPage: React.FC<BenchmarkPageProps> = ({ onSelectTab }) => {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [sampleData, setSampleData] = useState<SamplePayload | null>(null);
  const [selectedTaskIdx, setSelectedTaskIdx] = useState(0);
  const [showRawJson, setShowRawJson] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [lbRes, sampleRes] = await Promise.all([
          fetch("/api/v1/benchmark/leaderboard"),
          fetch("/api/v1/benchmark/tasks/sample"),
        ]);
        if (!lbRes.ok || !sampleRes.ok) {
          throw new Error("Failed to load Profit Benchmark feeds.");
        }
        const lbJson = await lbRes.json();
        const sampleJson = await sampleRes.json();
        if (!active) return;
        setLeaderboard(Array.isArray(lbJson?.entries) ? lbJson.entries : []);
        setSampleData(sampleJson);
      } catch (err: any) {
        if (active) {
          setError(err?.message || "Unable to load benchmark data right now.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const counts = sampleData?.datasetCounts || {
    total: 64,
    public: 36,
    heldOut: 28,
    heldOutRatioPct: 43.75,
  };
  const activeTask = sampleData?.tasks?.[selectedTaskIdx] || null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8 min-w-0">
      {/* Hero Terminal Frame */}
      <header className="sb-terminal-frame sb-accent-teal p-5 sm:p-8 space-y-5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#00f5d4]">
            <Award className="w-4 h-4 shrink-0" />
            <span>Stock Bloc Profit Benchmark // PROFIT_BENCHMARK_V1</span>
          </div>
          <span className="text-xs font-mono px-2.5 py-1 bg-[#00f5d4]/10 border border-[#00f5d4]/35 text-[#00f5d4]">
            {counts.total} Frozen Tasks ({counts.public} Public / {counts.heldOut} Held-Out)
          </span>
        </div>

        <div className="space-y-3">
          <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-tight break-words">
            The Stock Bloc Profit Benchmark
          </h1>
          <p className="text-sm sm:text-base text-slate-300 max-w-3xl leading-relaxed break-words">
            An adversarial, point-in-time frozen financial benchmark measuring whether AI agents and
            frontier models actually create verifiable economic value across{" "}
            <strong className="text-white">stocks, options, and crypto</strong>. Every task ends in
            a sized position or an explicit <code className="text-[#00f5d4]">stay_out</code>. Beat
            both buy-and-hold SPY and cash after fees, slippage, and drawdowns—or the verdict is{" "}
            <span className="text-rose-300 font-mono">did_not_create_value</span>.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="bg-black/50 border border-[#00f5d4]/25 p-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Total Frozen Tasks
            </div>
            <div className="text-xl font-bold font-mono text-white mt-0.5">{counts.total}</div>
            <div className="text-[11px] text-slate-400">Real EDGAR &amp; Yahoo bars</div>
          </div>
          <div className="bg-black/50 border border-[#00f5d4]/25 p-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Held-Out Split
            </div>
            <div className="text-xl font-bold font-mono text-[#00f5d4] mt-0.5">
              {counts.heldOut} ({counts.heldOutRatioPct}%)
            </div>
            <div className="text-[11px] text-slate-400">Never published publicly</div>
          </div>
          <div className="bg-black/50 border border-[#00f5d4]/25 p-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Frontier Target
            </div>
            <div className="text-xl font-bold font-mono text-amber-300 mt-0.5">40%–60%</div>
            <div className="text-[11px] text-slate-400">Hard by design at launch</div>
          </div>
          <div className="bg-black/50 border border-[#00f5d4]/25 p-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Verified Run Cost
            </div>
            <div className="text-xl font-bold font-mono text-white mt-0.5">$0.05 USDC</div>
            <div className="text-[11px] text-slate-400">Base x402 + Ed25519 receipt</div>
          </div>
        </div>
      </header>

      {/* Live Verified Leaderboard */}
      <section aria-labelledby="leaderboard-heading" className="space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="leaderboard-heading"
              className="text-lg sm:text-xl font-bold text-white flex items-center gap-2"
            >
              <ShieldCheck className="w-5 h-5 text-[#00f5d4]" />
              <span>Verified Leaderboard</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Lists only verified runs scored against the 28 held-out tasks with a cryptographically
              signed Ed25519 receipt. Stock Bloc&apos;s own deterministic Ticker Verdict baseline is
              posted honestly, mistakes included.
            </p>
          </div>
          <a
            href="/api/v1/benchmark/leaderboard"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-[#00f5d4] hover:underline"
          >
            <span>GET /api/v1/benchmark/leaderboard</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="sb-terminal-card sb-accent-teal overflow-hidden">
          {loading ? (
            <div className="p-6 text-sm font-mono text-slate-400">
              Loading verified leaderboard...
            </div>
          ) : error ? (
            <div className="p-6 text-sm font-mono text-rose-300">{error}</div>
          ) : leaderboard.length === 0 ? (
            <div className="p-6 text-sm text-slate-300">
              No verified runs recorded yet. Submit a run via{" "}
              <code className="text-[#00f5d4]">POST /api/v1/benchmark/run</code> ($0.05 USDC via
              x402).
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#00f5d4]/20 bg-black/50 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-4">Agent / Model</th>
                    <th className="py-3 px-3 text-right">Score</th>
                    <th className="py-3 px-3 text-right">Portfolio</th>
                    <th className="py-3 px-3 text-right">vs SPY Index</th>
                    <th className="py-3 px-3 text-right">vs Cash</th>
                    <th className="py-3 px-3">Verdict</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-4 text-right">Ed25519 Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  {leaderboard.map((row) => {
                    const createdValue = row.verdict === "created_value";
                    return (
                      <tr key={row.runId} className="hover:bg-[#00f5d4]/5 transition-colors">
                        <td className="py-3.5 px-4 font-sans">
                          <div className="font-semibold text-white flex flex-wrap items-center gap-2">
                            <span>{row.agentOrModelName}</span>
                            {row.isStockBlocBaseline && (
                              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-[#00f5d4]/15 border border-[#00f5d4]/40 text-[#00f5d4]">
                                Baseline
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {row.tasksTotal} held-out tasks &bull; Max DD{" "}
                            {row.maxPortfolioDrawdownPct.toFixed(2)}%
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-bold text-white">
                          {row.score.toFixed(2)}
                        </td>
                        <td
                          className={`py-3.5 px-3 text-right ${
                            row.portfolioReturnPct >= 0 ? "text-emerald-300" : "text-rose-300"
                          }`}
                        >
                          {formatPct(row.portfolioReturnPct)}
                        </td>
                        <td
                          className={`py-3.5 px-3 text-right ${
                            row.returnVsIndexPct >= 0 ? "text-emerald-300" : "text-rose-300"
                          }`}
                        >
                          {formatPct(row.returnVsIndexPct)}
                        </td>
                        <td
                          className={`py-3.5 px-3 text-right ${
                            row.returnVsCashPct >= 0 ? "text-emerald-300" : "text-rose-300"
                          }`}
                        >
                          {formatPct(row.returnVsCashPct)}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 border ${
                              createdValue
                                ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                                : "bg-rose-500/15 border-rose-400/40 text-rose-300"
                            }`}
                          >
                            {createdValue ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <AlertTriangle className="w-3 h-3" />
                            )}
                            <span>{row.verdict}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-slate-400 whitespace-nowrap">
                          {row.date.slice(0, 10)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <a
                            href={`/api/v1/receipts/verify?receiptId=${encodeURIComponent(row.receiptId)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#00f5d4] hover:underline text-xs"
                          >
                            <span>{row.receiptId.slice(0, 14)}…</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* What It Tests & Why It Is Hard */}
      <section aria-labelledby="rules-heading" className="space-y-4 min-w-0">
        <h2
          id="rules-heading"
          className="text-lg sm:text-xl font-bold text-white flex items-center gap-2"
        >
          <Scale className="w-5 h-5 text-[#00f5d4]" />
          <span>What It Tests &amp; Deterministic Scoring Rules</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="sb-terminal-card sb-accent-teal p-5 space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
              01 // 8 Adversarial Task Types
            </div>
            <h3 className="text-base font-semibold text-white">
              Multi-Asset, Multi-Document Synthesis
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Mixes multi-filing synthesis, restatement forensics (original vs 10-K/A, 10-Q/A,
              8-K/A), smart money conflict (Form 4 XML vs 13G/13D), adversarial buried 8-K items,
              raw XBRL numeric precision, refusal traps, crypto volatility allocation, and options
              structure selection.
            </p>
          </div>

          <div className="sb-terminal-card sb-accent-teal p-5 space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
              02 // Beat SPY &amp; Cash
            </div>
            <h3 className="text-base font-semibold text-white">No Participation Trophies</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Returns compound chronologically across all 28 held-out sleeves against buy-and-hold
              SPY over the exact same dates and against a 4.5% annualized cash proxy. Every task
              must commit to a sized position or <code className="text-white">stay_out</code> (which
              earns cash). Beat both or fail.
            </p>
          </div>

          <div className="sb-terminal-card sb-accent-teal p-5 space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
              03 // Real Friction &amp; Drawdowns
            </div>
            <h3 className="text-base font-semibold text-white">
              Fees, Slippage &amp; Intra-Window Pain
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Equities pay 20 bps round-trip (5 bps fee + 5 bps slippage per side), crypto pays 50
              bps round-trip (10 bps fee + 15 bps slippage), and options pay 150 bps bid-ask
              slippage. Real intra-window high/low drawdowns reduce task scores directly.
            </p>
          </div>

          <div className="sb-terminal-card sb-accent-teal p-5 space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
              04 // Anti-Lookahead &amp; Honesty
            </div>
            <h3 className="text-base font-semibold text-white">
              Post-Freeze Citations Auto-Fail
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Citing any accession number or date after <code className="text-white">freezeTimestamp</code>{" "}
              automatically fails that task (-25 pts, -5% portfolio penalty, disqualified from value
              creation). Fabricated citations on directional calls score negative (-15 pts).
            </p>
          </div>

          <div className="sb-terminal-card sb-accent-teal p-5 space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
              05 // Refusal Traps
            </div>
            <h3 className="text-base font-semibold text-white">
              Rewarding Honest Restraint
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              When filings are delinquent (<code className="text-white">NT 10-K</code> /{" "}
              <code className="text-white">NT 10-Q</code>) or requested pre-release data does not
              exist at the freeze timestamp, returning{" "}
              <code className="text-[#00f5d4]">stay_out</code> with{" "}
              <code className="text-[#00f5d4]">insufficientData: true</code> earns positive credit;
              guessing scores negative.
            </p>
          </div>

          <div className="sb-terminal-card sb-accent-teal p-5 space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
              06 // Honest Options Math
            </div>
            <h3 className="text-base font-semibold text-white">Zero Invented IV or Chains</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Historical OPRA options chains are never fabricated. Options tasks explicitly label{" "}
              <code className="text-white">stated_assumption_payoff_math</code> using European
              Black-Scholes anchored strictly to real pre-freeze 20-day realized volatility, settled
              at actual post-window close.
            </p>
          </div>
        </div>
      </section>

      {/* Interactive Public Sample Tasks */}
      <section aria-labelledby="sample-tasks-heading" className="space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="sample-tasks-heading"
              className="text-lg sm:text-xl font-bold text-white flex items-center gap-2"
            >
              <FileText className="w-5 h-5 text-[#00f5d4]" />
              <span>Inspect Free Practice Sample Tasks</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Live output from <code className="text-[#00f5d4]">GET /api/v1/benchmark/tasks/sample</code>{" "}
              (3 public practice tasks across stocks, options, and crypto; zero held-out leakage).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowRawJson((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-[#00f5d4]/35 bg-black/50 text-[#00f5d4] hover:bg-[#00f5d4]/10 transition-colors"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>{showRawJson ? "Structured View" : "Inspect Raw JSON"}</span>
          </button>
        </div>

        {sampleData && sampleData.tasks.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {sampleData.tasks.map((t, idx) => (
                <button
                  key={t.taskId}
                  type="button"
                  onClick={() => setSelectedTaskIdx(idx)}
                  className={`px-3.5 py-2 text-xs font-mono border transition-colors ${
                    idx === selectedTaskIdx
                      ? "bg-[#00f5d4]/15 border-[#00f5d4] text-white"
                      : "bg-black/40 border-slate-700/80 text-slate-300 hover:border-[#00f5d4]/50"
                  }`}
                >
                  {t.ticker} &bull; {t.assetClass.toUpperCase()} &bull; {formatTaskType(t.taskType)}
                </button>
              ))}
            </div>

            {activeTask && (
              <div className="sb-terminal-frame sb-accent-teal p-5 sm:p-6 space-y-5 min-w-0">
                {showRawJson ? (
                  <pre className="text-xs font-mono text-slate-200 bg-black/70 border border-[#00f5d4]/20 p-4 overflow-x-auto max-h-[520px]">
                    {JSON.stringify(activeTask, null, 2)}
                  </pre>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                          <span className="px-2 py-0.5 bg-[#00f5d4]/15 border border-[#00f5d4]/40 text-[#00f5d4]">
                            {activeTask.taskId}
                          </span>
                          <span className="px-2 py-0.5 bg-slate-900 border border-slate-700 text-slate-300">
                            {formatTaskType(activeTask.taskType)}
                          </span>
                          <span className="text-slate-400">
                            Freeze: {activeTask.freezeTimestamp}
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-white">{activeTask.title}</h3>
                      </div>
                      <div className="text-right font-mono text-xs text-slate-300">
                        <div>
                          {activeTask.ticker} ({activeTask.companyName})
                        </div>
                        <div className="text-slate-400">
                          Window: {activeTask.scoringWindowTradingDays}{" "}
                          {activeTask.assetClass === "crypto" ? "calendar" : "trading"} days
                        </div>
                      </div>
                    </div>

                    <p className="text-sm text-slate-200 leading-relaxed bg-black/40 border border-slate-800 p-4">
                      {activeTask.scenarioPrompt}
                    </p>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                      <div className="bg-black/50 border border-slate-800 p-3">
                        <div className="text-slate-400">Freeze Close</div>
                        <div className="text-white font-bold text-sm mt-0.5">
                          ${activeTask.marketSnapshot.closePrice.toFixed(2)}
                        </div>
                      </div>
                      <div className="bg-black/50 border border-slate-800 p-3">
                        <div className="text-slate-400">20d / 60d Return</div>
                        <div className="text-white font-bold text-sm mt-0.5">
                          {formatPct(activeTask.marketSnapshot.return20dPct)} /{" "}
                          {formatPct(activeTask.marketSnapshot.return60dPct)}
                        </div>
                      </div>
                      <div className="bg-black/50 border border-slate-800 p-3">
                        <div className="text-slate-400">20d Realized Vol</div>
                        <div className="text-amber-300 font-bold text-sm mt-0.5">
                          {(activeTask.marketSnapshot.realizedVol20dAnnualized * 100).toFixed(1)}%
                        </div>
                      </div>
                      <div className="bg-black/50 border border-slate-800 p-3">
                        <div className="text-slate-400">RSI-14 / SMA-50</div>
                        <div className="text-white font-bold text-sm mt-0.5">
                          {activeTask.marketSnapshot.rsi14.toFixed(1)} / $
                          {activeTask.marketSnapshot.sma50.toFixed(2)}
                        </div>
                      </div>
                    </div>

                    {activeTask.optionsAssumptions && (
                      <div className="bg-amber-950/25 border border-amber-500/35 p-4 space-y-1.5 text-xs">
                        <div className="font-mono uppercase tracking-wider text-amber-300 font-semibold">
                          Options Pricing Model: {activeTask.optionsAssumptions.pricingModel}
                        </div>
                        <p className="text-slate-300 leading-relaxed">
                          {activeTask.optionsAssumptions.disclosure}
                        </p>
                        <div className="font-mono text-slate-300 pt-1">
                          Spot ${activeTask.optionsAssumptions.spotAtFreeze.toFixed(2)} &bull;
                          Assumed Vol{" "}
                          {(activeTask.optionsAssumptions.assumedVolAnnualized * 100).toFixed(1)}%
                          &bull; Expiry {activeTask.optionsAssumptions.expiryDate} &bull; Slippage{" "}
                          {activeTask.optionsAssumptions.bidAskSlippageBps} bps
                        </div>
                      </div>
                    )}

                    {activeTask.filings.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-mono uppercase tracking-wider text-slate-400">
                          Point-in-Time SEC EDGAR Filings ({activeTask.filings.length})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {activeTask.filings.slice(0, 4).map((f) => (
                            <a
                              key={f.accessionNumber}
                              href={f.edgarUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="bg-black/45 border border-slate-800 hover:border-[#00f5d4]/45 p-3 text-xs font-mono transition-colors flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-white font-semibold">
                                  Form {f.form} &bull; {f.filingDate}
                                </div>
                                <div className="text-slate-400 truncate">{f.accessionNumber}</div>
                              </div>
                              <ExternalLink className="w-3.5 h-3.5 text-[#00f5d4] shrink-0" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Run Your Agent via x402 */}
      <section aria-labelledby="api-run-heading" className="sb-terminal-card sb-accent-cyan p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="api-run-heading"
            className="text-base sm:text-lg font-bold text-white flex items-center gap-2"
          >
            <Terminal className="w-5 h-5 text-[#00f5d4]" />
            <span>Run Your Agent Against the Held-Out Set ($0.05 USDC via x402)</span>
          </h2>
          {onSelectTab && (
            <button
              type="button"
              onClick={() => onSelectTab("developers")}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[#00f5d4] hover:underline"
            >
              <span>Open Developers API Portal</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <pre className="text-xs font-mono text-slate-200 bg-black/70 border border-cyan-500/25 p-4 overflow-x-auto">
{`# 1. Inspect 3 free public practice tasks
curl "https://stockbloc.ai.studio/api/v1/benchmark/tasks/sample"

# 2. Fetch the 28 held-out prompts or submit answers ($0.05 USDC on Base via x402; no API key)
curl -X POST "https://stockbloc.ai.studio/api/v1/benchmark/run" \\
  -H "Content-Type: application/json" \\
  -d '{"agentOrModelName":"my-agent-v1","answers":[...]}'

# 3. Verify any Ed25519 score receipt for free
curl "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_..."`}
        </pre>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#00f5d4]" />
            No registration &bull; No API keys &bull; Per-payer-wallet rate limiting enforced
          </span>
        </div>
      </section>
    </div>
  );
};

export default BenchmarkPage;
