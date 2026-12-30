import React, { useState, useEffect } from "react";
import { Users, ShieldCheck, Search, AlertCircle } from "lucide-react";
import { formatUtcTimestamp, isDataStale } from "../../utils/timeUtils";

interface ConsensusHoldingRow {
  symbol: string | null;
  name: string;
  cusip?: string;
  fundCount: number;
  totalValueUsd?: number;
  topHolders: string[];
}

export const WhaleConsensusMatrix: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [consensusRows, setConsensusRows] = useState<ConsensusHoldingRow[]>([]);
  const [macroSummary, setMacroSummary] = useState<string>("");
  const [updatedAt, setUpdatedAt] = useState<string>("");
  const [isStale, setIsStale] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/13f/filings", { credentials: "same-origin" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!active) return;
        const rows = Array.isArray(json?.consensusHoldings) ? json.consensusHoldings : [];
        setConsensusRows(rows);
        setMacroSummary(typeof json?.macroSummary === "string" ? json.macroSummary : "");
        const rawTime = json?.timestamp || json?.updated_at;
        if (rawTime) {
          setUpdatedAt(formatUtcTimestamp(rawTime));
          setIsStale(isDataStale(rawTime));
        }
      } catch {
        if (active) {
          setError("13F institutional consensus data is currently unavailable.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const filtered = consensusRows.filter((item) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      String(item.symbol || "").toLowerCase().includes(q) ||
      String(item.name || "").toLowerCase().includes(q) ||
      (item.topHolders || []).some((h) => h.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-5 font-mono text-cyan-100 pb-8" data-testid="whale-consensus-panel">
      <div className="sb-terminal-card sb-accent-teal alien-block-cut p-5 bg-[#020b14]/95 border border-cyan-500/40 space-y-3">
        <div className="flex items-start gap-3">
          <div className="p-3 bg-cyan-400 text-black font-black shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-black uppercase">
              <span className="text-cyan-300 bg-cyan-500/10 px-2 py-0.5 border border-cyan-500/30 inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-cyan-400" />
                Source: SEC EDGAR 13F-HR Overlap (preview)
              </span>
              {updatedAt ? (
                <span className={`px-2 py-0.5 border ${isStale ? "bg-cyan-500/15 text-cyan-300 border-cyan-400/40" : "bg-emerald-500/15 text-emerald-300 border-emerald-400/40"}`}>
                  Updated: {updatedAt}
                </span>
              ) : (
                <span className="px-2 py-0.5 bg-cyan-500/15 text-cyan-300 border border-cyan-400/40">
                  {loading ? "Loading..." : "Unavailable"}
                </span>
              )}
            </div>
            <h2 className="text-xl font-black text-white uppercase tracking-wider">
              13F Multi-Fund Consensus Overlap
            </h2>
            {macroSummary && (
              <p className="text-xs text-cyan-400/80 font-sans">{macroSummary}</p>
            )}
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-cyan-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by issuer, ticker, or 13F manager..."
            className="w-full bg-[#030f18]/85 border border-cyan-500/40 pl-8 pr-3 py-1.5 text-xs text-white placeholder-cyan-500/50 focus:outline-none focus:border-cyan-400"
          />
        </div>
      </div>

      {loading ? (
        <div className="sb-terminal-card alien-block-cut p-6 text-center text-xs text-slate-400 border border-cyan-500/20 bg-[#030f18]/78">
          Loading verified SEC 13F overlap...
        </div>
      ) : error ? (
        <div className="sb-terminal-card alien-block-cut p-4 border border-cyan-500/40 bg-cyan-950/30 text-xs text-cyan-200 flex items-center gap-2 font-sans">
          <AlertCircle className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>{error}</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="sb-terminal-card alien-block-cut p-6 text-center text-xs text-slate-400 border border-cyan-500/20 bg-[#030f18]/78 font-sans">
          13F Multi-Fund Overlap Unavailable — no overlap records returned from the live feed.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((item, idx) => (
            <div
              key={`${item.cusip || item.name}-${idx}`}
              className="sb-terminal-card alien-block-cut p-4 bg-[#020b14]/90 border border-cyan-500/30 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-base font-black text-white">
                    {item.symbol ? `$${item.symbol}` : item.name}
                  </div>
                  <div className="text-xs text-neutral-400 font-sans">{item.name}</div>
                </div>
                <span className="text-[10px] font-black px-2 py-0.5 bg-cyan-400 text-black uppercase shrink-0">
                  {item.fundCount} Tracked Funds
                </span>
              </div>

              <div className="space-y-1">
                {(item.topHolders || []).map((holderName) => (
                  <div
                    key={holderName}
                    className="text-xs px-2 py-1 bg-[#030f18]/78 border border-cyan-500/20 text-slate-200 font-sans"
                  >
                    {holderName}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
