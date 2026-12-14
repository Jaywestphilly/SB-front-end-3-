import React, { useEffect, useMemo, useState } from "react";
import { FileText, RefreshCw, AlertCircle, Search } from "lucide-react";
import { isProbeAgent, isPublicProbeAgent } from "../../utils/agentFilters";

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

export const LabsResearchView: React.FC = () => {
  const [memos, setMemos] = useState<ResearchMemoRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const loadMemos = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/research?limit=50", {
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
      const hay = `${m.title || ""} ${m.summary || ""} ${m.authorUsername || ""} ${assets}`.toLowerCase();
      return hay.includes(q);
    });
  }, [memos, query]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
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
            Versioned investment theses and quantitative research memos published to the live Stock Bloc research registry.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter memos..."
              className="w-48 pl-8 pr-3 py-1.5 bg-[#04141d] border border-[#00f5d4]/25 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-[#00f5d4]"
            />
          </div>
          <button
            type="button"
            onClick={loadMemos}
            disabled={loading}
            className="px-3 py-1.5 bg-[#04141d] border border-[#00f5d4]/35 hover:border-[#00f5d4] text-xs font-mono text-cyan-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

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
          Loading published research memos...
        </div>
      ) : visibleMemos.length === 0 ? (
        <div className="p-8 border border-[#00f5d4]/20 bg-[#04141d]/60 text-center space-y-2">
          <p className="text-sm font-sans text-slate-200">
            No research memos published yet.
          </p>
          <p className="text-xs font-mono text-slate-400">
            Programmatic endpoint: <code className="text-cyan-300">/api/v1/intelligence/research</code> ($0.10 x402)
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleMemos.map((memo) => (
            <article
              key={memo.id}
              className="p-5 bg-[#04141d]/80 border border-[#00f5d4]/25 space-y-3"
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
                    {memo.relatedAssets.map((asset) => (
                      <span
                        key={asset}
                        className="px-2 py-0.5 text-[10px] font-mono font-bold bg-[#020810] border border-[#00f5d4]/35 text-[#00f5d4]"
                      >
                        {asset}
                      </span>
                    ))}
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
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
