import React from "react";
import { Trophy, AlertTriangle, ExternalLink, ShieldCheck } from "lucide-react";

const OFFICIAL_FUNDAMENTALS_SOURCES = [
  {
    title: "SEC EDGAR Company Facts (XBRL)",
    agency: "U.S. Securities and Exchange Commission",
    url: "https://www.sec.gov/edgar/sec-api-documentation",
    description:
      "Official machine-readable XBRL GAAP revenue, net income, and balance sheet facts filed on Form 10-K and 10-Q.",
  },
  {
    title: "SEC EDGAR Full-Text Search",
    agency: "SEC EDGAR",
    url: "https://www.sec.gov/edgar/search/",
    description:
      "Inspect audited annual 10-K income statements and segment revenue disclosures directly from primary issuer filings.",
  },
];

export const FinancialRankings: React.FC = () => {
  return (
    <div className="w-full space-y-5 font-mono text-cyan-100 pb-12" data-testid="financial-rankings-panel">
      <div className="sb-terminal-card sb-accent-amber alien-block-cut p-5 sm:p-6 bg-[#020b14]/95 border border-amber-500/35 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-amber-500/15 text-amber-300 border border-amber-500/40 shrink-0">
            <Trophy className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider">
              <span className="text-amber-300 bg-amber-500/10 px-2 py-0.5 border border-amber-500/35 inline-flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-amber-400" />
                <span>Unavailable</span>
              </span>
              <span className="text-slate-300 bg-[#04141d] px-2 py-0.5 border border-slate-700">
                No Live Feed Timestamp
              </span>
            </div>
            <h2 className="text-lg sm:text-2xl font-black text-white uppercase tracking-wider">
              Company Financial Rankings
            </h2>
            <p className="text-xs text-slate-300 font-sans leading-relaxed max-w-3xl">
              Live cross-company revenue, net profit, margin, and YoY growth rankings are currently unavailable. Static editorial leaderboards have been removed so only verified SEC XBRL statements with live timestamps are ever ranked.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2">
          {[
            "Annual Revenue Rank",
            "Net Profit Rank",
            "Net Margin Rank",
            "YoY Revenue Growth",
          ].map((label) => (
            <div key={label} className="p-3.5 bg-[#020608]/90 border border-amber-500/20 space-y-1">
              <span className="text-[10px] text-amber-300 font-bold uppercase tracking-wider block">
                {label}
              </span>
              <span className="text-sm font-black text-amber-300 uppercase block">
                Unavailable
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="sb-terminal-card sb-accent-amber alien-block-cut p-5 bg-[#020b14]/90 border border-amber-500/25 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <h3 className="text-sm font-black text-white uppercase tracking-wider">
            Official Audited Financial Statement Sources
          </h3>
          <span className="text-[10px] font-bold text-slate-400 uppercase">
            SEC EDGAR Primary Data
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {OFFICIAL_FUNDAMENTALS_SOURCES.map((src) => (
            <a
              key={src.url}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 bg-[#020608]/90 border border-amber-500/20 hover:border-amber-400/60 transition-colors flex flex-col justify-between gap-2 group"
            >
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase text-amber-300 block">
                  {src.agency}
                </span>
                <h4 className="text-xs sm:text-sm font-black text-white group-hover:text-amber-300 transition-colors flex items-center gap-1.5">
                  <span>{src.title}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" />
                </h4>
                <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
                  {src.description}
                </p>
              </div>
              <span className="text-[10px] font-bold uppercase text-amber-300">
                Ranking Feed: Unavailable
              </span>
            </a>
          ))}
        </div>
      </div>

      <div className="sb-terminal-card alien-block-cut p-4 bg-[#020608]/85 border border-amber-500/20 text-xs text-slate-400 space-y-1">
        <div className="flex items-center gap-2 text-amber-300 font-bold">
          <ShieldCheck className="w-4 h-4 text-amber-300" />
          <span>DATA HONESTY POLICY</span>
        </div>
        <p className="font-sans text-[11px] text-slate-400 leading-relaxed">
          No company rankings or financial statement figures are fabricated or cached from editorial tables.
        </p>
      </div>
    </div>
  );
};
