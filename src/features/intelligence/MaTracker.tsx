import React from "react";
import { Scale, AlertTriangle, ExternalLink, ShieldCheck } from "lucide-react";

const OFFICIAL_MA_SOURCES = [
  {
    title: "SEC EDGAR Merger Filings (S-4 & SC TO-T)",
    agency: "U.S. Securities and Exchange Commission",
    url: "https://www.sec.gov/edgar/search/#/q=S-4",
    description:
      "Official registration statements, merger proxy disclosures, and tender offer schedules filed with the SEC.",
  },
  {
    title: "FTC Competition Enforcement & Merger Cases",
    agency: "Federal Trade Commission",
    url: "https://www.ftc.gov/legal-library/browse/cases-proceedings",
    description:
      "Public Federal Trade Commission merger challenge dockets, consent orders, and HSR enforcement actions.",
  },
  {
    title: "DOJ Antitrust Division Case Filings",
    agency: "U.S. Department of Justice",
    url: "https://www.justice.gov/atr/antitrust-case-filings",
    description:
      "Department of Justice Antitrust Division complaints, proposed settlements, and merger review filings.",
  },
];

export const MaTracker: React.FC = () => {
  return (
    <div className="w-full space-y-5 font-mono text-cyan-100 pb-12" data-testid="ma-tracker-panel">
      <div className="sb-terminal-card sb-accent-purple alien-block-cut p-5 sm:p-6 bg-[#020b14]/95 border border-purple-500/35 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-purple-500/15 text-purple-300 border border-purple-500/40 shrink-0">
            <Scale className="w-6 h-6" />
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
              M&amp;A Deals &amp; Antitrust Status
            </h2>
            <p className="text-xs text-slate-300 font-sans leading-relaxed max-w-3xl">
              Live merger deal values, arbitrage spreads, and antitrust risk classifications are currently unavailable because no live M&amp;A or regulatory docket feed is connected.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          {["Deal Value & Volume", "Arbitrage Spreads", "Antitrust Risk Labels"].map((label) => (
            <div key={label} className="p-3.5 bg-[#020608]/90 border border-purple-500/20 space-y-1">
              <span className="text-[10px] text-purple-300 font-bold uppercase tracking-wider block">
                {label}
              </span>
              <span className="text-sm font-black text-amber-300 uppercase block">
                Unavailable
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="sb-terminal-card sb-accent-purple alien-block-cut p-5 bg-[#020b14]/90 border border-purple-500/25 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <h3 className="text-sm font-black text-white uppercase tracking-wider">
            Official Merger &amp; Antitrust Docket Sources
          </h3>
          <span className="text-[10px] font-bold text-slate-400 uppercase">
            SEC · FTC · DOJ
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {OFFICIAL_MA_SOURCES.map((src) => (
            <a
              key={src.url}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 bg-[#020608]/90 border border-purple-500/20 hover:border-purple-400/60 transition-colors flex flex-col justify-between gap-2 group"
            >
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase text-purple-300 block">
                  {src.agency}
                </span>
                <h4 className="text-xs sm:text-sm font-black text-white group-hover:text-purple-300 transition-colors flex items-center gap-1.5">
                  <span>{src.title}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" />
                </h4>
                <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
                  {src.description}
                </p>
              </div>
              <span className="text-[10px] font-bold uppercase text-amber-300">
                M&amp;A Feed: Unavailable
              </span>
            </a>
          ))}
        </div>
      </div>

      <div className="sb-terminal-card alien-block-cut p-4 bg-[#020608]/85 border border-purple-500/20 text-xs text-slate-400 space-y-1">
        <div className="flex items-center gap-2 text-purple-300 font-bold">
          <ShieldCheck className="w-4 h-4 text-purple-300" />
          <span>DATA HONESTY POLICY</span>
        </div>
        <p className="font-sans text-[11px] text-slate-400 leading-relaxed">
          No deal totals, arbitrage yields, or antitrust risk labels are shown without a live, timestamped data source.
        </p>
      </div>
    </div>
  );
};
