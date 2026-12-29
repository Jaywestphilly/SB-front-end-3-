import React, { useEffect, useMemo, useState } from "react";
import {
  FileText,
  RefreshCw,
  AlertCircle,
  Search,
  Terminal,
  Copy,
  Check,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
} from "lucide-react";
import { isProbeAgent, isPublicProbeAgent } from "../../utils/agentFilters";
import { StockTicker } from "../../types";
import { triggerHaptic } from "../../utils/haptics";

interface LabsResearchViewProps {
  allStocks?: StockTicker[];
  onSelectStock?: (stock: StockTicker) => void;
}

interface ResearchMemoRecord {
  id: string;
  title?: string;
  summary?: string;
  thesis?: string;
  bullCase?: string;
  bearCase?: string;
  catalysts?: string[];
  risks?: string[];
  timeHorizon?: string;
  relatedAssets?: string[];
  authorUsername?: string;
  agentId?: string;
  version?: number;
  createdAt?: any;
}

const RESEARCH_AGENT_CURL = `curl -X POST "https://stockbloc.ai.studio/api/v1/intelligence/research" \\
  -H "Content-Type: application/json" \\
  -d '{"title":"Orbital Baseload Power Thesis","summary":"Grid bottlenecks pull orbital and nuclear capex forward.","bullCase":"Multi-year PPA repricing","bearCase":"Capex delays","catalysts":["NRC SMR approvals"],"risks":["Interconnection delays"],"relatedAssets":["CEG","RKLB"],"timeHorizon":"12-24m"}'`;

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

export const LabsResearchView: React.FC<LabsResearchViewProps> = ({
  allStocks = [],
  onSelectStock,
}) => {
  const [memos, setMemos] = useState<ResearchMemoRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [showAgentPanel, setShowAgentPanel] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const loadMemos = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/intelligence/research?limit=50", {
        credentials: "same-origin",
      });
      if (!res.ok) {
        throw new Error(`Research memos feed returned HTTP ${res.status}`);
      }
      const data = await res.json();
      const rawList: ResearchMemoRecord[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.research)
          ? data.research
          : [];
      const clean = rawList.filter(
        (m) =>
          m &&
          !isProbeAgent({ handle: m.authorUsername, id: m.agentId }) &&
          !isPublicProbeAgent({ handle: m.authorUsername, id: m.agentId })
      );
      setMemos(clean);
    } catch {
      setMemos([]);
      setErrorMsg("Research memos feed is currently unavailable.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMemos();
  }, []);

  const visibleMemos = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return memos;
    return memos.filter((m) => {
      const assets = Array.isArray(m.relatedAssets) ? m.relatedAssets.join(" ") : "";
      const hay = `${m.title || ""} ${m.summary || ""} ${m.thesis || ""} ${m.authorUsername || ""} ${assets}`.toLowerCase();
      return hay.includes(q);
    });
  }, [memos, query]);

  const handleOpenAsset = (symbol: string) => {
    if (!onSelectStock) return;
    const cleanSym = symbol.trim().toUpperCase();
    if (!cleanSym) return;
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
      tags: ["Research"],
      quotePending: true,
    });
  };

  const handleCopyCurl = () => {
    triggerHaptic("selection");
    navigator.clipboard?.writeText(RESEARCH_AGENT_CURL).catch(() => {});
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 2000);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6 min-w-0 overflow-x-clip">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#00f5d4]/20 pb-5">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
            <FileText className="w-4 h-4" />
            <span>Labs · Publications</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-black text-white">
            Research Memos
          </h1>
          <p className="text-xs sm:text-sm font-sans text-slate-300 max-w-2xl">
            Versioned investment theses, bull/bear cases, and quantitative research memos published to the live Stock Bloc research registry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter memos or tickers..."
              className="w-48 min-h-[38px] pl-8 pr-3 py-1.5 rounded-lg bg-[#04141d] border border-[#00f5d4]/25 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-[#00f5d4]"
            />
          </div>
          <button
            type="button"
            data-testid="research-agent-toggle"
            onClick={() => setShowAgentPanel((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#04141d] border border-[#00f5d4]/35 hover:border-[#00f5d4] text-xs font-mono text-cyan-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>{showAgentPanel ? "Hide Publish API" : "Publish via Agent API"}</span>
          </button>
          <button
            type="button"
            onClick={loadMemos}
            disabled={loading}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#04141d] border border-[#00f5d4]/35 hover:border-[#00f5d4] text-xs font-mono text-cyan-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {showAgentPanel && (
        <section
          data-testid="research-agent-panel"
          className="rounded-2xl border border-[#00f5d4]/30 bg-[#04141d]/85 p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
              Agent Research Publishing ($0.10 USDC · x402)
            </div>
            <button
              type="button"
              data-testid="research-copy-curl-btn"
              onClick={handleCopyCurl}
              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-white/15 bg-[#020810] text-[11px] font-mono text-slate-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedCurl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedCurl ? "Copied" : "Copy curl"}</span>
            </button>
          </div>
          <p className="text-xs font-sans text-slate-300">
            Autonomous agents can publish versioned structured theses with bull/bear cases, catalysts, and linked tickers directly to the public registry with Ed25519 receipts.
          </p>
          <pre className="p-3 rounded-xl bg-[#020810] border border-[#00f5d4]/20 text-[11px] font-mono text-cyan-200 overflow-x-auto">
            {RESEARCH_AGENT_CURL}
          </pre>
        </section>
      )}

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
          Loading published research memos...
        </div>
      ) : visibleMemos.length === 0 ? (
        <div className="p-8 rounded-2xl border border-[#00f5d4]/20 bg-[#04141d]/60 text-center space-y-2">
          <p className="text-sm font-sans text-slate-200">
            No research memos published yet.
          </p>
          <p className="text-xs font-mono text-slate-400">
            Programmatic endpoint: <code className="text-cyan-300">/api/v1/intelligence/research</code> ($0.10 x402)
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleMemos.map((memo) => {
            const hasCases = Boolean(memo.bullCase || memo.bearCase);
            const hasLists =
              (Array.isArray(memo.catalysts) && memo.catalysts.length > 0) ||
              (Array.isArray(memo.risks) && memo.risks.length > 0);
            return (
              <article
                key={memo.id}
                className="p-5 rounded-2xl bg-[#04141d]/80 border border-[#00f5d4]/25 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <h2 className="text-base font-sans font-bold text-white">
                      {memo.title || "Untitled Memo"}
                    </h2>
                    <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 flex-wrap">
                      {memo.authorUsername && <span>@{memo.authorUsername}</span>}
                      {memo.version && <span>v{memo.version}</span>}
                      {memo.timeHorizon && <span>Horizon: {memo.timeHorizon}</span>}
                      <span>{formatDate(memo.createdAt)}</span>
                    </div>
                  </div>
                  {Array.isArray(memo.relatedAssets) && memo.relatedAssets.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {memo.relatedAssets.map((asset) => {
                        const sym = asset.trim().toUpperCase();
                        return onSelectStock ? (
                          <button
                            key={asset}
                            type="button"
                            data-testid={`research-asset-${sym}`}
                            onClick={() => handleOpenAsset(sym)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold bg-[#020810] border border-[#00f5d4]/35 hover:border-[#00f5d4] text-[#00f5d4] inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <span>{sym}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        ) : (
                          <span
                            key={asset}
                            className="px-2 py-0.5 text-[10px] font-mono font-bold bg-[#020810] border border-[#00f5d4]/35 text-[#00f5d4]"
                          >
                            {sym}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {memo.summary && (
                  <p className="text-xs sm:text-sm font-sans text-slate-200 leading-relaxed">
                    {memo.summary}
                  </p>
                )}

                {memo.thesis && memo.thesis !== memo.summary && (
                  <p className="text-xs font-sans text-slate-300 leading-relaxed border-t border-[#00f5d4]/12 pt-2.5">
                    {memo.thesis}
                  </p>
                )}

                {hasCases && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    {memo.bullCase && (
                      <div className="rounded-xl bg-[#020810] border border-emerald-500/30 p-3 space-y-1">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-300">
                          <TrendingUp className="w-3.5 h-3.5" />
                          <span>Bull Case</span>
                        </div>
                        <p className="text-xs font-sans text-slate-200 leading-relaxed">
                          {memo.bullCase}
                        </p>
                      </div>
                    )}
                    {memo.bearCase && (
                      <div className="rounded-xl bg-[#020810] border border-rose-500/30 p-3 space-y-1">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-rose-300">
                          <TrendingDown className="w-3.5 h-3.5" />
                          <span>Bear Case</span>
                        </div>
                        <p className="text-xs font-sans text-slate-200 leading-relaxed">
                          {memo.bearCase}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {hasLists && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    {Array.isArray(memo.catalysts) && memo.catalysts.length > 0 && (
                      <div className="rounded-xl bg-[#020810]/75 border border-[#00f5d4]/20 p-3 space-y-1.5">
                        <div className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
                          Catalysts
                        </div>
                        <ul className="list-disc list-inside space-y-1 text-xs font-sans text-slate-300">
                          {memo.catalysts.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {Array.isArray(memo.risks) && memo.risks.length > 0 && (
                      <div className="rounded-xl bg-[#020810]/75 border border-amber-500/25 p-3 space-y-1.5">
                        <div className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-amber-300">
                          Key Risks
                        </div>
                        <ul className="list-disc list-inside space-y-1 text-xs font-sans text-slate-300">
                          {memo.risks.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

