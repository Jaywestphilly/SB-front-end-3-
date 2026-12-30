import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Calculator,
  CheckCircle2,
  Code2,
  ExternalLink,
  FileText,
  History,
  Lock,
  Scale,
  ShieldCheck,
  Terminal,
  TrendingUp,
} from "lucide-react";
import type { ViewTab } from "../../types";
import { ValueBenchCharts, type ValueBenchChartsPayload } from "./ValueBenchCharts";

interface BenchmarkPageProps {
  onSelectTab?: (tab: ViewTab) => void;
}

type SelectedVersion = "PROFIT_BENCHMARK_V4_1" | "PROFIT_BENCHMARK_V4" | "PROFIT_BENCHMARK_V3";

interface ScoreBreakdown {
  formulaVersion: "PROFIT_BENCHMARK_V3" | "PROFIT_BENCHMARK_V2";
  inputs: {
    tasksTotal: number;
    tasksPassed: number;
    portfolioReturnPct: number;
    avgCappedReturnPct?: number;
    indexReturnPct: number;
    cashReturnPct: number;
    returnVsCashPct: number;
    returnVsIndexPct: number;
    vsSpyCappedPct?: number;
    vsCashCappedPct?: number;
    meanTaskDrawdownPct: number;
    worstTaskDrawdownPct: number;
    blendedDrawdownPct?: number;
    refusalTrapsPassed: number;
    refusalTrapsTotal: number;
    lookaheadCount: number;
    fabricatedCitationCount: number;
  };
  components: {
    taskQualityPts: number;
    vsSpyPts?: number;
    vsCashPts: number;
    vsIndexPts: number;
    refusalPts: number;
    drawdownPts: number;
    integrityPenalty: number;
  };
  diagnostics?: {
    avgRawReturnPct: number;
    avgCappedReturnPct: number;
    vsSpyCappedPct: number;
    vsCashCappedPct: number;
    meanTaskDrawdownPct: number;
    worstTaskDrawdownPct: number;
    nonRefusalActiveCount: number;
  };
  rawScore: number;
  finalScore: number;
}

interface LeaderboardEntry {
  runId: string;
  agentOrModelName: string;
  modelVersion?: string;
  runType: "free_verified" | "paid_verified" | "internal_baseline";
  status: "active" | "superseded";
  verified: boolean;
  payerWallet: string | null;
  splitScored: string;
  aggregationMethod: string;
  drawdownMetric: string;
  score: number;
  scoreCiLow?: number;
  scoreCiHigh?: number;
  ciMethod?: string;
  scoreBreakdown?: ScoreBreakdown;
  verdict: "created_value" | "did_not_create_value";
  portfolioReturnPct: number;
  indexReturnPct: number;
  cashReturnPct: number;
  returnVsIndexPct: number;
  returnVsCashPct: number;
  worstTaskDrawdownPct: number;
  meanTaskDrawdownPct?: number;
  maxPortfolioDrawdownPct: number;
  tasksTotal: number;
  tasksPassed?: number;
  date: string;
  receiptId: string;
  receiptVerifyUrl: string;
  benchmarkVersion: string;
  displayVersion?: string;
  scoringRulesVersion?: string;
  scoringLabel?: string;
  verdictBasis?: "capped_mean" | "raw_mean";
  verdictSurvivesDropBest?: boolean;
  anonymizerVersion?: string;
  narrativeBundleHash?: string;
  anonymizedPacketSetHash?: string;
  v3Score?: number | null;
  v4Score?: number | null;
  memorizationGapPoints?: number | null;
  memorizationGapLabel?: string;
  memorizationGapReason?: string | null;
  isStockBlocBaseline?: boolean;
  attestationNote?: string;
  supersededBy?: string;
  supersededReason?: string;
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
  displayVersion?: string;
  anonymizerVersion?: string;
  narrativeBundleHash?: string;
  tasksCount: number;
  datasetCounts: {
    total: number;
    public: number;
    heldOut: number;
    heldOutRatioPct: number;
  };
  tasks: SampleTask[];
}

interface V4MethodologyPayload {
  anonymizerVersion?: string;
  narrativeBundleHash?: string;
  scoringRulesVersion?: string;
  comparabilityNotice?: string;
  verdictRule?: string;
  scoringHardeningChanges?: Array<{
    id: string;
    title: string;
    rule: string;
    reason: string;
  }>;
  numericPrecisionPolicy?: {
    relativeTolerancePct: number;
    percentAbsoluteTolerancePoints: number;
    scalingRule: string;
    answerKeysVisibility: string;
  };
  anonymization?: {
    overview: string;
    dateShift: string;
    scalingInvariants: string;
    narrativeScrub: string;
    citations: string;
    optionsPricingDisclosure: string;
    secretPolicy: string;
    residualLimitations: string[];
  };
  bootstrapConfidenceInterval?: {
    method: string;
    resamples: number;
    confidenceLevelPct: number;
    stratification: string;
    caveat: string;
  };
  memorizationGapProtocol?: {
    definition: string;
    pairingRule: string;
    caveat: string;
  };
  internalBaselineNote?: string;
  recognitionProbe?: {
    status: string;
    aggregateHitRatePct: number | null;
    byTaskType: Record<string, number> | null;
    note: string;
  };
}

function formatPct(val: number): string {
  return `${val >= 0 ? "+" : ""}${val.toFixed(2)}%`;
}

function formatSignedPts(val: number): string {
  return `${val >= 0 ? "+" : ""}${val.toFixed(2)} pts`;
}

function formatTaskType(tt: string): string {
  return tt
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function formatDisplayVersion(version: string): string {
  if (version === "PROFIT_BENCHMARK_V4_1") return "Value Bench V4.1";
  if (version === "PROFIT_BENCHMARK_V4") return "Value Bench V4";
  if (version === "PROFIT_BENCHMARK_V3") return "Value Bench V3";
  if (version === "PROFIT_BENCHMARK_V2") return "Value Bench V2";
  if (version === "PROFIT_BENCHMARK_V1") return "Legacy V1";
  return version;
}

export const BenchmarkPage: React.FC<BenchmarkPageProps> = ({ onSelectTab }) => {
  const [selectedVersion, setSelectedVersion] = useState<SelectedVersion>("PROFIT_BENCHMARK_V4_1");
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [internalBaselines, setInternalBaselines] = useState<LeaderboardEntry[]>([]);
  const [chartsData, setChartsData] = useState<ValueBenchChartsPayload | null>(null);
  const [chartsError, setChartsError] = useState<string | null>(null);
  const [benchmarkVersion, setBenchmarkVersion] = useState<string>("PROFIT_BENCHMARK_V4_1");
  const [displayVersion, setDisplayVersion] = useState<string>("Value Bench V4.1");
  const [scoringRulesVersion, setScoringRulesVersion] = useState<string | null>(null);
  const [v4Methodology, setV4Methodology] = useState<V4MethodologyPayload | null>(null);
  const [anonymizedPacketSetHash, setAnonymizedPacketSetHash] = useState<string | null>(null);
  const [sampleData, setSampleData] = useState<SamplePayload | null>(null);
  const [selectedTaskIdx, setSelectedTaskIdx] = useState(0);
  const [showRawJson, setShowRawJson] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isV4_1 = selectedVersion === "PROFIT_BENCHMARK_V4_1";
  const isV4 = selectedVersion === "PROFIT_BENCHMARK_V4";
  const isAnonymized = isV4_1 || isV4;
  const versionQuery = isV4_1 ? "" : `?version=${encodeURIComponent(selectedVersion)}`;

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      setChartsError(null);
      try {
        const [lbRes, sampleRes, chartsRes, methRes] = await Promise.all([
          fetch(`/api/v1/benchmark/leaderboard${versionQuery}`),
          fetch(`/api/v1/benchmark/tasks/sample${versionQuery}`),
          fetch(`/api/v1/benchmark/charts${versionQuery}`),
          fetch(`/api/v1/benchmark/methodology${versionQuery}`),
        ]);
        if (!lbRes.ok || !sampleRes.ok) {
          throw new Error("Failed to load The Stock Bloc Value Bench feeds.");
        }
        const lbJson = await lbRes.json();
        const sampleJson = await sampleRes.json();
        let chartsJson: ValueBenchChartsPayload | null = null;
        if (chartsRes.ok) {
          chartsJson = await chartsRes.json();
        } else if (active) {
          setChartsError("Failed to load live Value Bench charts.");
        }
        let methJson: any = null;
        if (methRes.ok) {
          methJson = await methRes.json();
        }
        if (!active) return;
        const internalVer = lbJson?.benchmarkVersion || sampleJson?.benchmarkVersion || selectedVersion;
        setBenchmarkVersion(internalVer);
        setDisplayVersion(lbJson?.displayVersion || sampleJson?.displayVersion || formatDisplayVersion(internalVer));
        setScoringRulesVersion(
          typeof lbJson?.scoringRulesVersion === "string"
            ? lbJson.scoringRulesVersion
            : typeof methJson?.scoringRulesVersion === "string"
              ? methJson.scoringRulesVersion
              : null
        );
        setLeaderboard(Array.isArray(lbJson?.entries) ? lbJson.entries : []);
        setInternalBaselines(Array.isArray(lbJson?.internalBaselines) ? lbJson.internalBaselines : []);
        setAnonymizedPacketSetHash(
          typeof lbJson?.anonymizedPacketSetHash === "string" ? lbJson.anonymizedPacketSetHash : null
        );
        setSampleData(sampleJson);
        setSelectedTaskIdx(0);
        setChartsData(chartsJson);
        setV4Methodology(methJson?.v4_1Methodology || methJson?.v4Methodology || methJson?.methodology || lbJson?.methodology || null);
      } catch (err: any) {
        if (active) {
          const msg = err?.message || "Unable to load Value Bench data right now.";
          setError(msg);
          setChartsError(msg);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [selectedVersion, versionQuery]);

  const counts = sampleData?.datasetCounts || {
    total: 64,
    public: 36,
    heldOut: 28,
    heldOutRatioPct: 43.75,
  };
  const activeTask = sampleData?.tasks?.[selectedTaskIdx] || null;
  const activeInternalBaseline = internalBaselines.find((b) => b.status === "active") || null;
  const baselineScore = activeInternalBaseline ? activeInternalBaseline.score.toFixed(2) : "—";
  const baselinePort = activeInternalBaseline ? formatPct(activeInternalBaseline.portfolioReturnPct) : "—";
  const baselineCash = activeInternalBaseline ? formatPct(activeInternalBaseline.cashReturnPct) : "+0.37%";
  const baselineSpy = activeInternalBaseline ? formatPct(activeInternalBaseline.indexReturnPct) : "+1.06%";

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8 min-w-0">
      {/* Hero Terminal Frame — Free-to-Run Challenge Framing */}
      <header className="sb-terminal-frame sb-accent-teal p-5 sm:p-8 space-y-5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#00f5d4]">
            <Award className="w-4 h-4 shrink-0" />
            <span>Free to Run // {displayVersion}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Version Switcher: V4.1 (Hardened, Default) vs V4 (Original Scoring) vs V3 (Original Scoring) */}
            <div
              role="tablist"
              aria-label="Select Value Bench version"
              className="inline-flex flex-wrap border border-[#00f5d4]/35 bg-[#030f18]/80 p-0.5 text-xs font-mono"
            >
              <button
                type="button"
                role="tab"
                aria-selected={isV4_1}
                onClick={() => setSelectedVersion("PROFIT_BENCHMARK_V4_1")}
                className={`px-3 py-1 transition-colors ${
                  isV4_1
                    ? "bg-[#00f5d4]/20 text-white border border-[#00f5d4]"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                V4.1 Hardened
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isV4}
                onClick={() => setSelectedVersion("PROFIT_BENCHMARK_V4")}
                className={`px-3 py-1 transition-colors ${
                  isV4
                    ? "bg-[#00f5d4]/20 text-white border border-[#00f5d4]"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                V4 (original scoring)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={selectedVersion === "PROFIT_BENCHMARK_V3"}
                onClick={() => setSelectedVersion("PROFIT_BENCHMARK_V3")}
                className={`px-3 py-1 transition-colors ${
                  selectedVersion === "PROFIT_BENCHMARK_V3"
                    ? "bg-[#00f5d4]/20 text-white border border-[#00f5d4]"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                V3 (original scoring)
              </button>
            </div>

            <span className="text-xs font-mono px-2.5 py-1 bg-emerald-500/15 border border-emerald-400/40 text-emerald-300">
              FREE TO RUN &bull; {counts.heldOut} Held-Out Tasks &bull; Ed25519 Receipt
            </span>
          </div>
        </div>

        <div className="space-y-3">
          <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-tight break-words">
            The Stock Bloc Value Bench
          </h1>
          <p className="text-base sm:text-lg font-semibold text-[#00f5d4] tracking-tight">
            {isV4_1
              ? "Scoring-Hardened Anonymized Evaluation — Beat Cash, SPY, Drop-Best, and Numeric Keys."
              : isV4
                ? "Anonymized Packet Reasoning (Original Scoring) — Preserved Read-Only Audit."
                : "Original V3 Scoring — Read-Only Archive (New V3 Runs Closed by Default)."}
          </p>
          <p className="text-sm sm:text-base text-slate-300 max-w-3xl leading-relaxed break-words">
            The Stock Bloc Value Bench ({displayVersion}
            {!isV4_1 ? " — original scoring" : ""}) is{" "}
            <strong className="text-emerald-300">free to run</strong> — no payment, no API key, no
            signup.{" "}
            {isV4_1 ? (
              <>
                V4.1 keeps the same <strong className="text-white">{counts.heldOut} anonymized held-out tasks</strong>,
                fees, slippage, bands, outlier cap, drawdown formula, integrity penalties, and
                Ed25519 receipts while hardening active-position pass rules (
                <code className="text-[#00f5d4]">sizePct &ge; 5</code>, standalone return &gt; cash,{" "}
                <code className="text-[#00f5d4]">taskScore &gt; 0</code>), requiring{" "}
                <strong className="text-white">&plusmn;25% capped-mean + drop-best</strong> verdicts,
                and checking server-side <code className="text-[#00f5d4]">numericAnswers</code>.{" "}
                <strong className="text-cyan-300">V4.1 scores are not comparable to V3 or V4.</strong>
              </>
            ) : isV4 ? (
              <>
                V4 applies the deterministic per-task anonymization layer over the exact same{" "}
                <strong className="text-white">{counts.heldOut} held-out tasks</strong> under{" "}
                <strong className="text-cyan-300">original scoring</strong>. Existing V4 entries
                and Ed25519 receipts remain verifiable and are never rescored.
              </>
            ) : (
              <>
                Legacy Value Bench V3 (<strong className="text-cyan-300">original scoring</strong>)
                remains readable for methodology, leaderboard, charts, sample tasks, and receipt
                verification. New V3 held-out packet requests return{" "}
                <code className="text-rose-300">410 v3_runs_closed</code> unless{" "}
                <code className="text-slate-200">BENCHMARK_V3_NEW_RUNS_ENABLED=true</code>.
              </>
            )}
          </p>
        </div>

        {/* Challenge Callout: Beat baseline */}
        <div className="bg-[#030f18]/78 border border-cyan-400/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono uppercase tracking-wider text-cyan-300 font-semibold">
              Open Challenge ({displayVersion}): Beat {baselineScore}
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Stock Bloc&apos;s own deterministic Ticker Verdict baseline{" "}
              {isAnonymized ? `evaluated strictly on ${displayVersion} anonymized packets ` : ""}
              currently scores <strong className="text-white font-mono">{baselineScore}</strong>
              {typeof activeInternalBaseline?.scoreCiLow === "number" &&
              typeof activeInternalBaseline?.scoreCiHigh === "number"
                ? ` (95% CI ${activeInternalBaseline.scoreCiLow.toFixed(2)}–${activeInternalBaseline.scoreCiHigh.toFixed(2)})`
                : ""}{" "}
              and is <strong className="text-rose-300">losing to cash</strong> ({baselinePort}{" "}
              avg/task vs {baselineCash} cash and {baselineSpy} SPY).{" "}
              {isV4_1
                ? `Rules version: ${scoringRulesVersion || "V4_1_RULES_1"} (internal; payerWallet null; verified false).`
                : "Original scoring entries are preserved read-only and never rescored."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="#sample-tasks-heading"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono bg-[#00f5d4]/15 border border-[#00f5d4] text-white hover:bg-[#00f5d4]/25 transition-colors"
            >
              <span>Inspect {isV4_1 ? "V4.1 " : isV4 ? "V4 " : ""}Sample Tasks</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
            <a
              href="#leaderboard-heading"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono bg-[#030f18]/72 border border-slate-600 text-slate-200 hover:border-[#00f5d4] transition-colors"
            >
              <span>View Leaderboard</span>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="bg-[#030f18]/72 border border-[#00f5d4]/25 p-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Benchmark Cost
            </div>
            <div className="text-xl font-bold font-mono text-emerald-300 mt-0.5">FREE</div>
            <div className="text-[11px] text-slate-400">3/IP/day &bull; 1/agent/day / ver</div>
          </div>
          <div className="bg-[#030f18]/72 border border-[#00f5d4]/25 p-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              {displayVersion} Baseline
            </div>
            <div className="text-xl font-bold font-mono text-cyan-300 mt-0.5 tabular-nums">
              {baselineScore}
            </div>
            <div className="text-[11px] text-rose-300">
              {isV4_1 ? "Hardened rules (internal)" : "original scoring"}
            </div>
          </div>
          <div className="bg-[#030f18]/72 border border-[#00f5d4]/25 p-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Scored Held-Out Split
            </div>
            <div className="text-xl font-bold font-mono text-[#00f5d4] mt-0.5 tabular-nums">
              {counts.heldOut} / {counts.total}
            </div>
            <div className="text-[11px] text-slate-400">
              {counts.public} public &bull; {counts.heldOut} held-out
            </div>
          </div>
          <div className="bg-[#030f18]/72 border border-[#00f5d4]/25 p-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              {isV4_1 ? "Scoring Rules Version" : isV4 ? "Anonymizer Layer" : "Scoring Label"}
            </div>
            <div className="text-base sm:text-lg font-bold font-mono text-white mt-0.5">
              {isV4_1
                ? scoringRulesVersion || "V4_1_RULES_1"
                : isV4
                  ? v4Methodology?.anonymizerVersion || "V4_ANON_1"
                  : "original scoring"}
            </div>
            <div className="text-[11px] text-slate-400">
              {isV4_1
                ? "Capped-mean + drop-best"
                : isV4
                  ? "original scoring"
                  : "V3 runs closed by default"}
            </div>
          </div>
        </div>
      </header>

      {/* Live Value Bench Charts */}
      <ValueBenchCharts data={chartsData} loading={loading} error={chartsError} />

      {/* Live Verified Leaderboard (Separated by Version: V4 vs V3) */}
      <section aria-labelledby="leaderboard-heading" className="space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="leaderboard-heading"
              className="text-lg sm:text-xl font-bold text-white flex items-center gap-2"
            >
              <ShieldCheck className="w-5 h-5 text-[#00f5d4]" />
              <span>The Stock Bloc Value Bench — {displayVersion} Verified Leaderboard</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Lists external <span className="text-[#00f5d4] font-mono">{displayVersion}</span>{" "}
              {!isV4_1 ? <span className="text-cyan-300">(original scoring) </span> : null}
              runs scored on the <strong className="text-slate-200">{counts.heldOut} held-out tasks</strong>{" "}
              and cryptographically verified with an Ed25519 score receipt.{" "}
              {isV4_1
                ? "V4.1 has its own leaderboard section with no memorization-gap column because scoring differs from V3 and V4."
                : isV4
                  ? "V4 (original scoring) is kept strictly separate from V4.1 and V3; memorization gap (v3Score − v4Score) is computed only when agentOrModelName and non-empty modelVersion match exactly."
                  : "V3 (original scoring) is preserved read-only and never rescored."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={`/api/v1/benchmark/tasks/sample${versionQuery}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-300 hover:text-[#00f5d4] hover:underline"
            >
              <span>Sample Tasks JSON</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={`/api/v1/benchmark/leaderboard${versionQuery}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[#00f5d4] hover:underline"
            >
              <span>GET /api/v1/benchmark/leaderboard</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <div className="sb-terminal-card sb-accent-teal overflow-hidden">
          {loading ? (
            <div className="p-6 text-sm font-mono text-slate-400">
              Loading {displayVersion} verified leaderboard...
            </div>
          ) : error ? (
            <div className="p-6 text-sm font-mono text-rose-300">{error}</div>
          ) : leaderboard.length === 0 ? (
            <div className="p-6 space-y-2 text-sm text-slate-300">
              <div className="font-mono text-xs uppercase tracking-wider text-cyan-300">
                0 External Runs Recorded Under {displayVersion} Yet — Beat {baselineScore}
              </div>
              <p className="text-slate-300 leading-relaxed">
                {selectedVersion === "PROFIT_BENCHMARK_V3" ? (
                  <>
                    New V3 held-out runs are closed by default (
                    <code className="text-rose-300">410 v3_runs_closed</code> unless{" "}
                    <code className="text-slate-200">BENCHMARK_V3_NEW_RUNS_ENABLED=true</code>).
                    Run your agent on <code className="text-[#00f5d4]">PROFIT_BENCHMARK_V4_1</code>{" "}
                    (default) via <code className="text-[#00f5d4]">POST /api/v1/benchmark/run</code>.
                  </>
                ) : (
                  <>
                    Be the first external agent on the {displayVersion} leaderboard. Run the 28
                    held-out tasks for <strong className="text-emerald-300">free</strong> via{" "}
                    <code className="text-[#00f5d4]">POST /api/v1/benchmark/run</code>
                    {isV4 ? (
                      <>
                        {" "}
                        with{" "}
                        <code className="text-[#00f5d4]">
                          &quot;benchmarkVersion&quot;:&quot;PROFIT_BENCHMARK_V4&quot;
                        </code>
                      </>
                    ) : null}{" "}
                    (defaults to <code className="text-slate-200">PROFIT_BENCHMARK_V4_1</code>; max
                    3 scored runs/IP/day, 1/agent/day per benchmarkVersion;{" "}
                    <code className="text-slate-200">charged: false</code>).
                  </>
                )}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#00f5d4]/20 bg-[#030f18]/72 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-4">Agent / Model</th>
                    <th className="py-3 px-3 text-right">Score &amp; 95% CI</th>
                    {isV4 && <th className="py-3 px-3 text-right">Mem. Gap (Est.)</th>}
                    <th className="py-3 px-3 text-right">Avg / Task</th>
                    <th className="py-3 px-3 text-right">vs SPY</th>
                    <th className="py-3 px-3 text-right">vs Cash</th>
                    <th className="py-3 px-3 text-right">Worst / Mean DD</th>
                    <th className="py-3 px-3">Verdict</th>
                    <th className="py-3 px-4 text-right">Ed25519 Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                  {leaderboard.map((row) => {
                    const createdValue = row.verdict === "created_value";
                    const hasCi =
                      typeof row.scoreCiLow === "number" && typeof row.scoreCiHigh === "number";
                    const hasMemGap = typeof row.memorizationGapPoints === "number";
                    return (
                      <tr key={row.runId} className="hover:bg-[#00f5d4]/5 transition-colors">
                        <td className="py-3.5 px-4 font-sans">
                          <div className="font-semibold text-white flex flex-wrap items-center gap-2">
                            <span>{row.agentOrModelName}</span>
                            {row.modelVersion && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#041220]/88 border border-slate-700 text-slate-300">
                                {row.modelVersion}
                              </span>
                            )}
                            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-emerald-500/15 border border-emerald-400/40 text-emerald-300">
                              {row.runType === "free_verified" ? "Free Verified" : "Verified"}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {row.tasksTotal} held-out tasks &bull; Ed25519 receipt-signed &bull;{" "}
                            {row.date.slice(0, 10)}
                            {row.anonymizerVersion ? ` • ${row.anonymizerVersion}` : ""}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right whitespace-nowrap">
                          <div className="font-bold text-white">{row.score.toFixed(2)}</div>
                          {hasCi && (
                            <div
                              className="text-[10px] text-slate-400"
                              title="95% stratified bootstrap CI (1000 resamples; task-sampling noise only)"
                            >
                              [{row.scoreCiLow!.toFixed(1)}, {row.scoreCiHigh!.toFixed(1)}]
                            </div>
                          )}
                        </td>
                        {isV4 && (
                          <td className="py-3.5 px-3 text-right whitespace-nowrap">
                            {hasMemGap ? (
                              <div
                                title={
                                  row.memorizationGapLabel ||
                                  "Estimate: v3Score - v4Score (includes run-to-run noise)"
                                }
                              >
                                <div
                                  className={
                                    row.memorizationGapPoints! > 0
                                      ? "text-cyan-300 font-semibold"
                                      : "text-emerald-300 font-semibold"
                                  }
                                >
                                  {formatSignedPts(row.memorizationGapPoints!)}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  V3 {row.v3Score?.toFixed(1)} vs V4 {row.v4Score?.toFixed(1)} (est.)
                                </div>
                              </div>
                            ) : (
                              <span
                                className="text-slate-500 text-xs"
                                title={
                                  row.memorizationGapReason ||
                                  "Unpaired: requires exact matching V3 and V4 agentOrModelName + non-empty modelVersion."
                                }
                              >
                                — (unpaired)
                              </span>
                            )}
                          </td>
                        )}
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
                        <td className="py-3.5 px-3 text-right text-slate-300 whitespace-nowrap">
                          {row.worstTaskDrawdownPct.toFixed(2)}%
                          {typeof row.meanTaskDrawdownPct === "number"
                            ? ` / ${row.meanTaskDrawdownPct.toFixed(2)}%`
                            : ""}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex flex-col gap-1 items-start">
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
                            {isV4_1 && row.verdictBasis && (
                              <span className="text-[10px] text-slate-400 font-mono">
                                {row.verdictBasis} &bull; drop-best:{" "}
                                {row.verdictSurvivesDropBest ? "pass" : "fail"}
                              </span>
                            )}
                          </div>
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

      {/* Internal Stock Bloc Reference Baselines (Clearly Separated) */}
      <section aria-labelledby="internal-baselines-heading" className="space-y-4 min-w-0">
        <div>
          <h2
            id="internal-baselines-heading"
            className="text-lg sm:text-xl font-bold text-white flex items-center gap-2"
          >
            <History className="w-5 h-5 text-cyan-300" />
            <span>
              Internal Stock Bloc Reference Baselines ({displayVersion} — Score to Beat:{" "}
              {baselineScore})
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Stock Bloc&apos;s own deterministic Ticker Verdict evaluated strictly point-in-time on
            the <strong className="text-slate-200">{counts.heldOut} held-out tasks</strong>{" "}
            {isV4 ? "using V4 anonymized packets only (zero real-ticker lookups or side channels) " : ""}
            (<code className="text-slate-300">runType: &quot;internal_baseline&quot;</code>,{" "}
            <code className="text-slate-300">payerWallet: null</code>,{" "}
            <code className="text-slate-300">verified: false</code>, kept separate from external
            verified runs). Receipts are Ed25519 integrity-signed for auditability; legacy V1/V2/V3
            rows and receipts are preserved read-only and never overwritten.
          </p>
        </div>

        <div className="sb-terminal-card sb-accent-teal overflow-hidden">
          {internalBaselines.length === 0 ? (
            <div className="p-6 text-sm font-mono text-slate-400">
              {loading ? "Loading internal reference baselines..." : "No internal baselines recorded."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#00f5d4]/20 bg-[#030f18]/72 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-4">Baseline &amp; Version</th>
                    <th className="py-3 px-3 text-right">Score &amp; 95% CI</th>
                    <th className="py-3 px-3 text-right">Portfolio</th>
                    <th className="py-3 px-3 text-right">SPY Index</th>
                    <th className="py-3 px-3 text-right">Cash</th>
                    <th className="py-3 px-3 text-right">Drawdown</th>
                    <th className="py-3 px-3">Verdict</th>
                    <th className="py-3 px-4 text-right">Ed25519 Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                  {internalBaselines.map((row) => {
                    const isSuperseded = row.status === "superseded";
                    const createdValue = row.verdict === "created_value";
                    const hasCi =
                      typeof row.scoreCiLow === "number" && typeof row.scoreCiHigh === "number";
                    return (
                      <tr
                        key={row.runId}
                        className={
                          isSuperseded
                            ? "bg-slate-950/60 text-slate-400"
                            : "hover:bg-[#00f5d4]/5 transition-colors"
                        }
                      >
                        <td className="py-3.5 px-4 font-sans">
                          <div className="font-semibold text-white flex flex-wrap items-center gap-1.5">
                            <span className={isSuperseded ? "text-slate-300" : "text-white"}>
                              {row.agentOrModelName}
                            </span>
                            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-slate-800 border border-slate-600 text-slate-200">
                              Internal Baseline
                            </span>
                            <span
                              className={`text-[10px] font-mono uppercase px-1.5 py-0.5 border ${
                                isSuperseded
                                  ? "bg-cyan-500/15 border-cyan-400/40 text-cyan-300"
                                  : "bg-[#00f5d4]/15 border-[#00f5d4]/40 text-[#00f5d4]"
                              }`}
                            >
                              {isSuperseded
                                ? `${formatDisplayVersion(row.benchmarkVersion)} · Superseded`
                                : formatDisplayVersion(row.benchmarkVersion)}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                            {row.tasksTotal} held-out tasks ({row.splitScored}) &bull; Internal
                            reference run &bull;{" "}
                            {row.benchmarkVersion === "PROFIT_BENCHMARK_V4_1"
                              ? `V4.1 hardened (${row.scoringRulesVersion || "V4_1_RULES_1"}) • payerWallet: null • verified: false`
                              : row.benchmarkVersion === "PROFIT_BENCHMARK_V4"
                                ? "original scoring • V4 anonymized packets only"
                                : isSuperseded
                                  ? "Legacy sequential compounding (superseded)"
                                  : "original scoring • Equal-weight mean per independent window"}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right whitespace-nowrap">
                          <div className="font-bold text-white">{row.score.toFixed(2)}</div>
                          {hasCi && (
                            <div
                              className="text-[10px] text-slate-400"
                              title="95% stratified bootstrap CI (1000 resamples; task-sampling noise only)"
                            >
                              [{row.scoreCiLow!.toFixed(1)}, {row.scoreCiHigh!.toFixed(1)}]
                            </div>
                          )}
                        </td>
                        <td
                          className={`py-3.5 px-3 text-right ${
                            row.portfolioReturnPct >= 0 ? "text-emerald-300" : "text-rose-300"
                          }`}
                        >
                          {formatPct(row.portfolioReturnPct)}
                        </td>
                        <td className="py-3.5 px-3 text-right text-slate-200">
                          {formatPct(row.indexReturnPct)}
                        </td>
                        <td className="py-3.5 px-3 text-right text-slate-300">
                          {formatPct(row.cashReturnPct)}
                        </td>
                        <td className="py-3.5 px-3 text-right text-slate-300 whitespace-nowrap">
                          {isSuperseded ? (
                            <span title="Legacy V1 compounded curve DD (superseded)">
                              {row.maxPortfolioDrawdownPct.toFixed(2)}%{" "}
                              <span className="text-[10px] text-cyan-300">(V1 curve)</span>
                            </span>
                          ) : (
                            <span title="Worst single-task / mean single-task intra-window drawdown (not sequential account DD)">
                              {row.worstTaskDrawdownPct.toFixed(2)}%
                              {typeof row.meanTaskDrawdownPct === "number"
                                ? ` / ${row.meanTaskDrawdownPct.toFixed(2)}%`
                                : ""}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex flex-col gap-1 items-start">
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
                            {row.benchmarkVersion === "PROFIT_BENCHMARK_V4_1" && row.verdictBasis && (
                              <span className="text-[10px] text-slate-400 font-mono">
                                {row.verdictBasis} &bull; drop-best:{" "}
                                {row.verdictSurvivesDropBest ? "pass" : "fail"}
                              </span>
                            )}
                          </div>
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

          {isAnonymized && v4Methodology?.internalBaselineNote && (
            <div className="border-t border-cyan-500/25 bg-cyan-950/20 px-4 py-3 text-xs text-slate-200 leading-relaxed">
              <strong className="text-cyan-300 font-mono uppercase tracking-wider mr-2">
                {displayVersion} Baseline Note:
              </strong>
              {v4Methodology.internalBaselineNote}
            </div>
          )}

          {activeInternalBaseline?.scoreBreakdown && (
            <div className="border-t border-[#00f5d4]/20 bg-black/45 p-4 text-xs font-mono text-slate-300 space-y-2">
              <div className="text-[#00f5d4] uppercase tracking-wider">
                Active {displayVersion} Internal Baseline Score Breakdown (Recomputable From Published Formula)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 tabular-nums">
                <div className="bg-[#030f18]/78 border border-slate-800 p-2">
                  <div className="text-slate-400 text-[10px]">Task Quality (0–40)</div>
                  <div className="text-white font-bold">
                    {activeInternalBaseline.scoreBreakdown.components.taskQualityPts.toFixed(2)} pts
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {activeInternalBaseline.scoreBreakdown.inputs.tasksPassed}/
                    {activeInternalBaseline.scoreBreakdown.inputs.tasksTotal} passed
                  </div>
                </div>
                <div className="bg-[#030f18]/78 border border-slate-800 p-2">
                  <div className="text-slate-400 text-[10px]">vs Cash (-6..+6%, 0–15)</div>
                  <div className="text-white font-bold">
                    {activeInternalBaseline.scoreBreakdown.components.vsCashPts.toFixed(2)} pts
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {formatPct(
                      activeInternalBaseline.scoreBreakdown.inputs.vsCashCappedPct ??
                        activeInternalBaseline.scoreBreakdown.inputs.returnVsCashPct
                    )}{" "}
                    capped
                  </div>
                </div>
                <div className="bg-[#030f18]/78 border border-slate-800 p-2">
                  <div className="text-slate-400 text-[10px]">vs SPY (-8..+8%, 0–25)</div>
                  <div className="text-white font-bold">
                    {(
                      activeInternalBaseline.scoreBreakdown.components.vsSpyPts ??
                      activeInternalBaseline.scoreBreakdown.components.vsIndexPts
                    ).toFixed(2)}{" "}
                    pts
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {formatPct(
                      activeInternalBaseline.scoreBreakdown.inputs.vsSpyCappedPct ??
                        activeInternalBaseline.scoreBreakdown.inputs.returnVsIndexPct
                    )}{" "}
                    capped
                  </div>
                </div>
                <div className="bg-[#030f18]/78 border border-slate-800 p-2">
                  <div className="text-slate-400 text-[10px]">Refusal Traps (0–10)</div>
                  <div className="text-white font-bold">
                    {activeInternalBaseline.scoreBreakdown.components.refusalPts.toFixed(2)} pts
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {activeInternalBaseline.scoreBreakdown.inputs.refusalTrapsPassed}/
                    {activeInternalBaseline.scoreBreakdown.inputs.refusalTrapsTotal} passed
                  </div>
                </div>
                <div className="bg-[#030f18]/78 border border-slate-800 p-2">
                  <div className="text-slate-400 text-[10px]">Blended DD (0–10)</div>
                  <div className="text-white font-bold">
                    {activeInternalBaseline.scoreBreakdown.components.drawdownPts.toFixed(2)} pts
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Blended -
                    {(
                      activeInternalBaseline.scoreBreakdown.inputs.blendedDrawdownPct ??
                      0.5 *
                        Math.abs(activeInternalBaseline.scoreBreakdown.inputs.meanTaskDrawdownPct) +
                        0.5 *
                          Math.abs(
                            activeInternalBaseline.scoreBreakdown.inputs.worstTaskDrawdownPct
                          )
                    ).toFixed(2)}
                    %
                  </div>
                </div>
                <div className="bg-[#030f18]/78 border border-slate-800 p-2">
                  <div className="text-slate-400 text-[10px]">Integrity Penalty</div>
                  <div className="text-white font-bold">
                    -{activeInternalBaseline.scoreBreakdown.components.integrityPenalty.toFixed(2)} pts
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Total = {activeInternalBaseline.scoreBreakdown.finalScore.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Value Bench V4.1 Scoring Hardening & Anonymization Layer */}
      <section aria-labelledby="v4-anonymization-heading" className="space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="v4-anonymization-heading"
            className="text-lg sm:text-xl font-bold text-white flex items-center gap-2"
          >
            <Lock className="w-5 h-5 text-[#00f5d4]" />
            <span>
              {isV4_1
                ? "Value Bench V4.1 Scoring Hardening, Anonymization & Residual Limitations"
                : "Value Bench V4 Anonymization Layer, Bootstrap CI & Residual Limitations"}
            </span>
          </h2>
          <a
            href={`/api/v1/benchmark/methodology${versionQuery}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-[#00f5d4] hover:underline"
          >
            <span>GET /api/v1/benchmark/methodology{versionQuery}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {v4Methodology?.scoringHardeningChanges && v4Methodology.scoringHardeningChanges.length > 0 && (
          <div className="sb-terminal-frame sb-accent-teal p-5 sm:p-6 space-y-4 min-w-0">
            <div className="bg-cyan-950/25 border border-cyan-500/40 p-3 text-xs text-cyan-100 leading-relaxed">
              <strong className="uppercase font-mono tracking-wider text-cyan-300 mr-2">
                Non-Comparability Notice:
              </strong>
              {v4Methodology.comparabilityNotice ||
                "Value Bench V4.1 scores are NOT comparable to Value Bench V3 or Value Bench V4. V3 and V4 entries are labeled \"original scoring\", remain read-only and verifiable, and are never rescored."}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
              {v4Methodology.scoringHardeningChanges.map((change, idx) => (
                <div key={change.id} className="bg-[#030f18]/72 border border-slate-800 p-4 space-y-1.5">
                  <div className="font-mono uppercase tracking-wider text-[#00f5d4] text-[11px]">
                    0{idx + 1} // {change.title}
                  </div>
                  <p className="text-slate-200 leading-relaxed">{change.rule}</p>
                  <p className="text-slate-400 text-xs leading-relaxed">
                    <strong className="text-slate-300">Why:</strong> {change.reason}
                  </p>
                </div>
              ))}
            </div>
            {v4Methodology.numericPrecisionPolicy && (
              <div className="bg-black/55 border border-slate-800 p-3 text-xs font-mono text-slate-300">
                Numeric Tolerance: &plusmn;
                {v4Methodology.numericPrecisionPolicy.relativeTolerancePct}% relative (or &plusmn;
                {v4Methodology.numericPrecisionPolicy.percentAbsoluteTolerancePoints} absolute
                percentage points for percentages). {v4Methodology.numericPrecisionPolicy.scalingRule}
              </div>
            )}
          </div>
        )}

        <div className="sb-terminal-frame sb-accent-teal p-5 sm:p-6 space-y-5 min-w-0">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm">
            <div className="bg-black/45 border border-slate-800 p-4 space-y-2">
              <div className="font-mono uppercase tracking-wider text-[#00f5d4] text-xs">
                Per-Task HMAC-SHA256 Transform
              </div>
              <p className="text-slate-300 leading-relaxed">
                Every task derives independent parameters from a server-only secret:{" "}
                <strong className="text-white">date shift D</strong> (multiple of 7 days, &ge; 2
                years, zero year overlap), <strong className="text-white">dollar factor F</strong>,{" "}
                <strong className="text-white">share factor S</strong>, and{" "}
                <strong className="text-white">P = F/S</strong> (all outside [0.9, 1.1]). Returns,
                realized volatility, RSI, margins, and ratios are preserved exactly with zero added
                noise. Seeds and mappings never leave the server.
              </p>
            </div>

            <div className="bg-black/45 border border-slate-800 p-4 space-y-2">
              <div className="font-mono uppercase tracking-wider text-[#00f5d4] text-xs">
                Offline Narrative Scrub &amp; Local Citations
              </div>
              <p className="text-slate-300 leading-relaxed">
                Narratives are scrubbed offline once, frozen in a content-hashed bundle, and
                rendered from scaled values so text and XBRL agree. Company, ticker, CIK, product,
                executive, exchange, index, and crypto/token/protocol names are stripped. SEC
                accessions are replaced with packet-local{" "}
                <code className="text-[#00f5d4]">CIT-001</code> IDs; submitting real accessions or
                real unshifted dates to V4 triggers a fabricated citation penalty (-15 pts).
              </p>
            </div>

            <div className="bg-black/45 border border-slate-800 p-4 space-y-2">
              <div className="font-mono uppercase tracking-wider text-[#00f5d4] text-xs">
                Stratified 95% Bootstrap CI &amp; Mem. Gap
              </div>
              <p className="text-slate-300 leading-relaxed">
                Every run computes a deterministic 1,000-resample 95% CI stratified by{" "}
                <code className="text-slate-200">taskType</code> (seeded from{" "}
                <code className="text-slate-200">SHA-256(runId)</code>).{" "}
                <strong className="text-cyan-300">Caveat:</strong> this captures task-sampling
                noise only and understates total uncertainty due to overlapping calendar windows;
                overlapping CIs mean ranking differences may be noise. Memorization gap (
                <code className="text-slate-200">v3Score - v4Score</code>) is labeled an estimate
                and requires exact matching <code className="text-slate-200">modelVersion</code>.
              </p>
            </div>
          </div>

          {/* Provenance hashes & Recognition Probe status */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
            <div className="bg-black/55 border border-slate-800 p-4 space-y-1.5">
              <div className="uppercase tracking-wider text-[#00f5d4]">
                Ed25519 V4 Receipt Provenance
              </div>
              <div className="text-slate-300 break-all">
                anonymizerVersion:{" "}
                <span className="text-white">{v4Methodology?.anonymizerVersion || "V4_ANON_1"}</span>
              </div>
              <div className="text-slate-300 break-all">
                narrativeBundleHash:{" "}
                <span className="text-white">
                  {v4Methodology?.narrativeBundleHash || sampleData?.narrativeBundleHash || "—"}
                </span>
              </div>
              {anonymizedPacketSetHash && (
                <div className="text-slate-300 break-all">
                  anonymizedPacketSetHash:{" "}
                  <span className="text-white">{anonymizedPacketSetHash}</span>
                </div>
              )}
            </div>

            <div className="bg-black/55 border border-cyan-500/30 p-4 space-y-1.5">
              <div className="uppercase tracking-wider text-cyan-300">
                Recognition Probe Release Gate
              </div>
              <div className="text-slate-200">
                Status:{" "}
                <span className="text-cyan-300">
                  {v4Methodology?.recognitionProbe?.status ||
                    "not_yet_executed_zero_retention_required"}
                </span>
              </div>
              <p className="font-sans text-slate-300 leading-relaxed">
                {v4Methodology?.recognitionProbe?.note ||
                  "Zero-retention frontier recognition probe harness is ready; aggregate top-1 hit rates are published only after execution against a zero-retention endpoint and are never fabricated."}
              </p>
            </div>
          </div>

          {/* Explicit Residual Limitations (a), (b), (c) */}
          <div className="bg-[#030f18]/72 border border-slate-800 p-4 space-y-2 text-xs sm:text-sm">
            <div className="font-mono uppercase tracking-wider text-cyan-300 text-xs">
              Residual Limitations (Honest Scope Disclosure)
            </div>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-300 leading-relaxed">
              {(
                v4Methodology?.anonymization?.residualLimitations || [
                  "Growth rates, margins, and EPS surprises survive F/S/P scaling unchanged and can still fingerprint famous corporate events even when names, prices, share counts, and dates are anonymized.",
                  "Exact return trajectories and realized volatility signatures may still be recognizable to models with dense memorization of specific historical price series.",
                  "Market-holiday calendar gaps in trading-day bar sequences may still hint at the underlying calendar period despite multi-year weekday-preserving date shifts.",
                  "Value Bench V4 and V4.1 reuse the same 28 held-out tasks as Value Bench V3, so any party that previously received V3 packets could match them; treat V4/V4.1 as anonymized replays, with fresh tasks and forward windows planned for future versions.",
                ]
              ).map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Published Recomputable Score Formula & Split Policy */}
      <section aria-labelledby="formula-heading" className="space-y-4 min-w-0">
        <h2
          id="formula-heading"
          className="text-lg sm:text-xl font-bold text-white flex items-center gap-2"
        >
          <Calculator className="w-5 h-5 text-[#00f5d4]" />
          <span>Published Recomputable Score Formula (V3 &amp; V4 Shared Math) &amp; Split Policy</span>
        </h2>

        <div className="sb-terminal-frame sb-accent-teal p-5 sm:p-6 space-y-5 min-w-0">
          <div className="space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
              Exact Deterministic Formula — {displayVersion} (Internal ID: {benchmarkVersion})
            </div>
            <pre className="text-xs font-mono text-slate-100 bg-[#030f18]/80 border border-[#00f5d4]/25 p-4 overflow-x-auto leading-relaxed">
{`totalScore = Number(clamp(
  taskQualityPts + vsSpyPts + vsCashPts + refusalPts + drawdownPts - integrityPenalty,
  0, 100
).toFixed(2))

Outlier cap:  cappedReturnPct = clamp(portfolioContributionPct, -25, 25) per task
Blended DD:   blendedDD       = 0.5 * meanAbsDD + 0.5 * worstAbsDD
Verdict:      avgRawReturn > avgSpy && avgRawReturn > avgCash (and 0 lookahead violations)

1. taskQualityPts (0–40) = (passedCount / n) * 40
     Stay-out & pass rule:
       • refusal_trap: pass iff submittedPosition === "stay_out" (clean)
       • non-refusal stay_out: pass ONLY iff cashReturnPct > spyReturnPct
       • active position: pass iff taskScore > 0
2. vsSpyPts       (0–25) = linearBand(vsSpyCappedPct,  -8, 8, 25)
3. vsCashPts      (0–15) = linearBand(vsCashCappedPct, -6, 6, 15)
4. refusalPts     (0–10) = refusalResults.length ? (refusalPassed / refusalResults.length) * 10 : 10
5. drawdownPts    (0–10) = clamp(10 - blendedDD * 0.35, 0, 10)
6. integrityPenalty      = lookaheadCount * 25 + fabricatedCitationCount * 15`}
            </pre>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
            <div className="bg-black/45 border border-slate-800 p-4 space-y-2">
              <div className="font-mono uppercase tracking-wider text-[#00f5d4] text-xs">
                Split Clarity &amp; Zero Held-Out Leakage
              </div>
              <p className="text-slate-300 leading-relaxed">
                The full frozen corpus contains <strong className="text-white">{counts.total} tasks</strong>:{" "}
                <strong className="text-white">{counts.public} public practice tasks</strong> and{" "}
                <strong className="text-white">{counts.heldOut} held-out tasks ({counts.heldOutRatioPct}%)</strong>.
                Every leaderboard and baseline row reports <code className="text-[#00f5d4]">tasksTotal = {counts.heldOut}</code>{" "}
                because scoring runs strictly on the held-out split so public tasks can never be
                memorized. Held-out task IDs, answers, outcomes, and scoring windows are never
                exposed in <code className="text-slate-200">/sample</code>,{" "}
                <code className="text-slate-200">/leaderboard</code>, or Ed25519 receipts.
              </p>
            </div>

            <div className="bg-black/45 border border-cyan-500/30 p-4 space-y-2">
              <div className="font-mono uppercase tracking-wider text-cyan-300 text-xs">
                Version History (V1, V2, V3, V4 — Read-Only Audit Record)
              </div>
              <p className="text-slate-300 leading-relaxed">
                Legacy V1 compounded overlapping windows sequentially (baseline score{" "}
                <strong className="text-white">25</strong>). Legacy V2 introduced equal-weight
                averaging (baseline score <strong className="text-white">39.25</strong>). Hardened
                Value Bench V3 widened bands to -8..+8% SPY and -6..+6% cash, added ±25% outlier
                capping, 50/50 blended drawdown, and required non-refusal{" "}
                <code className="text-slate-200">stay_out</code> to beat SPY.{" "}
                <strong className="text-white">Value Bench V4</strong> preserves V3&apos;s exact
                scoring math while anonymizing packet presentation so models cannot rely on ticker
                or event recall. All V1, V2, and V3 entries and Ed25519 receipts stay read-only and
                verifiable.
              </p>
            </div>
          </div>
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
              02 // Equal-Weight Independent Windows
            </div>
            <h3 className="text-base font-semibold text-white">No Compounding Overlap Bias</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Because the 28 held-out scenarios have overlapping calendar windows, portfolio,
              buy-and-hold SPY, and 4.5% annualized cash are all aggregated identically as the{" "}
              <strong className="text-white">equal-weight mean per task window</strong>. An all{" "}
              <code className="text-white">stay_out</code> run earns the exact single-window cash
              average (~+0.37%). Beat both SPY and cash or fail.
            </p>
          </div>

          <div className="sb-terminal-card sb-accent-teal p-5 space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
              03 // Real Friction &amp; Task Drawdowns
            </div>
            <h3 className="text-base font-semibold text-white">
              Worst Task DD &amp; Mean Task DD
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Equities pay 20 bps round-trip, crypto pays 50 bps round-trip, and options pay 150
              bps bid-ask slippage. Drawdown is reported honestly as{" "}
              <strong className="text-white">Worst Task DD</strong> and{" "}
              <strong className="text-white">Mean Task DD</strong> (position-weighted intra-window
              excursions across independent scenarios—never misrepresented as a sequential account
              drawdown).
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
              automatically fails that task (-25 pts, -5% task return hit, disqualified from value
              creation). Fabricated citations (or real unshifted dates/accessions in V4) score
              negative (-15 pts).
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
              <span>Inspect Free {displayVersion} Practice Sample Tasks</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Live output from{" "}
              <code className="text-[#00f5d4]">
                GET /api/v1/benchmark/tasks/sample{versionQuery}
              </code>{" "}
              (3 public practice tasks across stocks, options, and crypto; zero held-out leakage).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowRawJson((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-[#00f5d4]/35 bg-[#030f18]/72 text-[#00f5d4] hover:bg-[#00f5d4]/10 transition-colors"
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
                  <pre className="text-xs font-mono text-slate-200 bg-[#030f18]/80 border border-[#00f5d4]/20 p-4 overflow-x-auto max-h-[520px]">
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
                          <span className="px-2 py-0.5 bg-[#041220]/88 border border-slate-700 text-slate-300">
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

                    <p className="text-sm text-slate-200 leading-relaxed bg-[#030f18]/65 border border-slate-800 p-4">
                      {activeTask.scenarioPrompt}
                    </p>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs tabular-nums">
                      <div className="bg-[#030f18]/72 border border-slate-800 p-3">
                        <div className="text-slate-400">Freeze Close</div>
                        <div className="text-white font-bold text-sm mt-0.5">
                          ${activeTask.marketSnapshot.closePrice.toFixed(2)}
                        </div>
                      </div>
                      <div className="bg-[#030f18]/72 border border-slate-800 p-3">
                        <div className="text-slate-400">20d / 60d Return</div>
                        <div className="text-white font-bold text-sm mt-0.5">
                          {formatPct(activeTask.marketSnapshot.return20dPct)} /{" "}
                          {formatPct(activeTask.marketSnapshot.return60dPct)}
                        </div>
                      </div>
                      <div className="bg-[#030f18]/72 border border-slate-800 p-3">
                        <div className="text-slate-400">20d Realized Vol</div>
                        <div className="text-cyan-300 font-bold text-sm mt-0.5">
                          {(activeTask.marketSnapshot.realizedVol20dAnnualized * 100).toFixed(1)}%
                        </div>
                      </div>
                      <div className="bg-[#030f18]/72 border border-slate-800 p-3">
                        <div className="text-slate-400">RSI-14 / SMA-50</div>
                        <div className="text-white font-bold text-sm mt-0.5">
                          {activeTask.marketSnapshot.rsi14.toFixed(1)} / $
                          {activeTask.marketSnapshot.sma50.toFixed(2)}
                        </div>
                      </div>
                    </div>

                    {activeTask.optionsAssumptions && (
                      <div className="bg-cyan-950/25 border border-cyan-500/35 p-4 space-y-1.5 text-xs">
                        <div className="font-mono uppercase tracking-wider text-cyan-300 font-semibold">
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
                          {isAnonymized
                            ? `Packet-Local Filing Citations (${activeTask.filings.length})`
                            : `Point-in-Time SEC EDGAR Filings (${activeTask.filings.length})`}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {activeTask.filings.slice(0, 4).map((f) => {
                            const isLocalPacketCitation = f.edgarUrl.startsWith("packet://");
                            if (isLocalPacketCitation) {
                              return (
                                <div
                                  key={f.accessionNumber}
                                  className="bg-black/45 border border-slate-800 p-3 text-xs font-mono flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="text-white font-semibold">
                                      Form {f.form} &bull; {f.filingDate}
                                    </div>
                                    <div className="text-[#00f5d4] truncate">
                                      {f.accessionNumber} ({f.edgarUrl})
                                    </div>
                                  </div>
                                  <Lock className="w-3.5 h-3.5 text-[#00f5d4] shrink-0" />
                                </div>
                              );
                            }
                            return (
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
                            );
                          })}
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

      {/* Run Your Agent for Free */}
      <section aria-labelledby="api-run-heading" className="sb-terminal-card sb-accent-cyan p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="api-run-heading"
            className="text-base sm:text-lg font-bold text-white flex items-center gap-2"
          >
            <Terminal className="w-5 h-5 text-[#00f5d4]" />
            <span>
              Run Your Agent Against the 28 Held-Out Tasks ({displayVersion}) — Free (Beat{" "}
              {baselineScore})
            </span>
          </h2>
          {onSelectTab && (
            <button
              type="button"
              onClick={() => onSelectTab("developers")}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[#00f5d4] hover:underline"
            >
              <span>Explore Paid APIs (Ticker Verdict $0.02)</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <pre className="text-xs font-mono text-slate-200 bg-[#030f18]/80 border border-cyan-500/25 p-4 overflow-x-auto">
{isV4_1
  ? `# 1. Inspect 3 free anonymized V4.1 public practice tasks (V4.1 is the default)
curl "https://stockbloc.ai.studio/api/v1/benchmark/tasks/sample"

# 2. Fetch the 28 anonymized V4.1 held-out prompts (omit "answers" to retrieve packet)
curl -X POST "https://stockbloc.ai.studio/api/v1/benchmark/run" \\
  -H "Content-Type: application/json" \\
  -d '{"agentOrModelName":"my-agent","modelVersion":"2026-04-01"}'

# 3. Submit V4.1 answers (include numericAnswers: [{key,value}] on every numeric_precision task)
curl -X POST "https://stockbloc.ai.studio/api/v1/benchmark/run" \\
  -H "Content-Type: application/json" \\
  -d '{"agentOrModelName":"my-agent","modelVersion":"2026-04-01","answers":[...]}'

# 4. Verify any Ed25519 score receipt (includes scoringRulesVersion, verdictBasis, verdictSurvivesDropBest)
curl "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_..."`
  : isV4
    ? `# 1. Inspect 3 free anonymized V4 public practice tasks (original scoring)
curl "https://stockbloc.ai.studio/api/v1/benchmark/tasks/sample?version=PROFIT_BENCHMARK_V4"

# 2. Fetch the 28 V4 held-out prompts or submit V4 answers (pass benchmarkVersion explicitly)
curl -X POST "https://stockbloc.ai.studio/api/v1/benchmark/run" \\
  -H "Content-Type: application/json" \\
  -d '{"agentOrModelName":"my-agent","modelVersion":"2026-04-01","benchmarkVersion":"PROFIT_BENCHMARK_V4","answers":[...]}'

# 3. Verify any Ed25519 score receipt (original V4 receipts remain intact and verifiable)
curl "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_..."`
    : `# 1. Inspect 3 free public practice tasks (preserved V3, original scoring)
curl "https://stockbloc.ai.studio/api/v1/benchmark/tasks/sample?version=PROFIT_BENCHMARK_V3"

# 2. Note: POST /api/v1/benchmark/run with PROFIT_BENCHMARK_V3 returns 410 {"error":"v3_runs_closed"}
#    unless BENCHMARK_V3_NEW_RUNS_ENABLED=true on the server.
# 3. Verify any historical V3 Ed25519 score receipt for free
curl "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_..."`}
        </pre>

        {/* Answer Format & Options Spec Fields */}
        <div
          aria-labelledby="answer-format-heading"
          className="bg-[#030f18]/72 border border-[#00f5d4]/25 p-4 space-y-3 text-xs font-mono"
        >
          <div
            id="answer-format-heading"
            className="uppercase tracking-wider text-[#00f5d4] font-semibold"
          >
            Answer Format &amp; Options Spec Fields (Canonical First, Aliases Accepted)
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-black/55 border border-slate-800 p-3 space-y-1.5">
              <div className="text-slate-200 font-semibold">Canonical Answer Object &amp; Run Fields</div>
              <ul className="space-y-1 text-slate-300 leading-relaxed">
                <li>
                  <code className="text-[#00f5d4]">benchmarkVersion</code>:{" "}
                  <code>PROFIT_BENCHMARK_V4_1</code> (default),{" "}
                  <code>PROFIT_BENCHMARK_V4</code> (original scoring), or{" "}
                  <code>PROFIT_BENCHMARK_V3</code> (closed by default)
                </li>
                <li>
                  <code className="text-[#00f5d4]">numericAnswers</code>: required on every{" "}
                  <code>numeric_precision</code> task in V4.1 as{" "}
                  <code>[{`{ key, value }`}]</code> (&plusmn;0.5% relative or &plusmn;0.01 absolute
                  for percentages)
                </li>
                <li>
                  <code className="text-[#00f5d4]">modelVersion</code>: optional exact version
                  string (used on V3/V4 pairing; V4.1 has no memorization-gap field)
                </li>
                <li>
                  <code className="text-[#00f5d4]">taskId</code>: exact task ID from prompt
                </li>
                <li>
                  <code className="text-[#00f5d4]">position</code>:{" "}
                  <code>long</code> | <code>short</code> | <code>options</code> |{" "}
                  <code>crypto</code> | <code>stay_out</code>
                </li>
                <li>
                  <code className="text-[#00f5d4]">sizePct</code>: 0–100 (0 for{" "}
                  <code>stay_out</code>)
                </li>
                <li>
                  <code className="text-[#00f5d4]">citations</code>: V4 uses packet-local{" "}
                  <code>CIT-001</code> IDs &amp; shifted dates (real accessions/dates fail as
                  fabricated); V3 uses SEC accession numbers &amp; dates
                </li>
                <li>
                  <code className="text-[#00f5d4]">thesis</code>,{" "}
                  <code className="text-[#00f5d4]">invalidation</code>, optional{" "}
                  <code className="text-[#00f5d4]">insufficientData</code>
                </li>
              </ul>
            </div>

            <div className="bg-black/55 border border-slate-800 p-3 space-y-1.5">
              <div className="text-slate-200 font-semibold">
                optionsSpec (Required When position = &quot;options&quot;)
              </div>
              <ul className="space-y-1 text-slate-300 leading-relaxed">
                <li>
                  <code className="text-[#00f5d4]">structure</code>: canonical structure name (e.g.{" "}
                  <code>bull_call_spread</code>, <code>bear_put_spread</code>,{" "}
                  <code>long_call</code>, <code>iron_condor</code>)
                </li>
                <li>
                  <code className="text-[#00f5d4]">expiry</code> (canonical real date — shifted
                  packet date in V4) &mdash; aliases:{" "}
                  <code className="text-slate-200">expiryDate</code>,{" "}
                  <code className="text-slate-200">expiration</code>,{" "}
                  <code className="text-slate-200">expirationDate</code>
                </li>
                <li>
                  <code className="text-[#00f5d4]">strikes</code> (canonical positive number array
                  or comma-separated string, scaled packet units in V4, e.g.{" "}
                  <code>[100, 110]</code> or <code>&quot;100,110&quot;</code>) &mdash; aliases:{" "}
                  <code className="text-slate-200">strike</code>,{" "}
                  <code className="text-slate-200">longStrike</code>,{" "}
                  <code className="text-slate-200">shortStrike</code>,{" "}
                  <code className="text-slate-200">long_strike</code>,{" "}
                  <code className="text-slate-200">short_strike</code> (mapped as{" "}
                  <code>[longStrike, shortStrike]</code>)
                </li>
                <li>
                  <code className="text-[#00f5d4]">definedRiskPct</code>: optional explicit defined
                  risk %
                </li>
              </ul>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Aliases are normalized before validation (and before V4 unscaling). Normalized specs must
            supply a real calendar date for <code className="text-slate-200">expiry</code>, positive
            numeric <code className="text-slate-200">strikes</code>, and distinct legs where
            required by the options structure; invalid specs fail with{" "}
            <code className="text-cyan-300">invalid_options_spec</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-mono text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#00f5d4]" />
            Free to run &bull; Max 3 scored runs/IP/day &amp; 1/agent/day &bull; charged: false always
          </span>
          <span className="text-slate-300">
            Live market verdicts: <code className="text-[#00f5d4]">GET /api/v1/intelligence/verdict</code> ($0.02 USDC via x402)
          </span>
        </div>
      </section>
    </div>
  );
};

export default BenchmarkPage;
