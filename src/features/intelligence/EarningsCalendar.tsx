import React from "react";
import { Calendar, AlertTriangle, ExternalLink, ShieldCheck } from "lucide-react";

interface OfficialEarningsSource {
  title: string;
  agency: string;
  url: string;
  description: string;
}

const OFFICIAL_EARNINGS_SOURCES: OfficialEarningsSource[] = [
  {
    title: "SEC EDGAR Form 8-K & 10-Q Search",
    agency: "U.S. Securities and Exchange Commission",
    url: "https://www.sec.gov/edgar/search/",
    description:
      "Primary regulatory filings for Item 2.02 results of operations, quarterly 10-Q statements, and annual 10-K disclosures.",
  },
  {
    title: "Nasdaq Official Earnings Calendar",
    agency: "Nasdaq Market Activity",
    url: "https://www.nasdaq.com/market-activity/earnings",
    description:
      "Public release schedule and reported EPS figures directly from exchange market activity records.",
  },
  {
    title: "SEC EDGAR Company Search",
    agency: "SEC EDGAR",
    url: "https://www.sec.gov/edgar/searchedgar/companysearch",
    description:
      "Look up audited financial statements and XBRL facts directly by company name or ticker symbol.",
  },
];

export const EarningsCalendar: React.FC = () => {
  return (
    <div className="w-full space-y-5 font-mono text-cyan-100 pb-12" data-testid="earnings-calendar-panel">
      <div className="sb-terminal-card sb-accent-teal alien-block-cut p-5 sm:p-6 bg-[#020b14]/95 border border-[#00f5d4]/35 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-[#00f5d4]/15 text-[#00f5d4] border border-[#00f5d4]/40 shrink-0">
              <Calendar className="w-6 h-6" />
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
                Corporate Earnings Calendar
              </h2>
              <p className="text-xs text-slate-300 font-sans leading-relaxed max-w-3xl">
                Live earnings schedules, EPS consensus estimates, reported actuals, and management guidance are currently unavailable because no live earnings feed is connected. Stock Bloc does not display static or estimated financial tables.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="p-3.5 bg-[#020608]/90 border border-[#00f5d4]/20 space-y-1">
            <span className="text-[10px] text-cyan-300 font-bold uppercase tracking-wider block">
              EPS Actual vs Estimate
            </span>
            <span className="text-sm font-black text-amber-300 uppercase block">
              Unavailable
            </span>
          </div>
          <div className="p-3.5 bg-[#020608]/90 border border-[#00f5d4]/20 space-y-1">
            <span className="text-[10px] text-cyan-300 font-bold uppercase tracking-wider block">
              Revenue Actual vs Estimate
            </span>
            <span className="text-sm font-black text-amber-300 uppercase block">
              Unavailable
            </span>
          </div>
          <div className="p-3.5 bg-[#020608]/90 border border-[#00f5d4]/20 space-y-1">
            <span className="text-[10px] text-cyan-300 font-bold uppercase tracking-wider block">
              Release Schedule
            </span>
            <span className="text-sm font-black text-amber-300 uppercase block">
              Unavailable
            </span>
          </div>
        </div>
      </div>

      <div className="sb-terminal-card alien-block-cut p-5 bg-[#020b14]/90 border border-[#00f5d4]/25 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <h3 className="text-sm font-black text-white uppercase tracking-wider">
            Official Primary Filing Sources
          </h3>
          <span className="text-[10px] font-bold text-slate-400 uppercase">
            Verified External Portals
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {OFFICIAL_EARNINGS_SOURCES.map((src) => (
            <a
              key={src.url}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 bg-[#020608]/90 border border-[#00f5d4]/20 hover:border-[#00f5d4]/60 transition-colors flex flex-col justify-between gap-2 group"
            >
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase text-[#00f5d4] block">
                  {src.agency}
                </span>
                <h4 className="text-xs sm:text-sm font-black text-white group-hover:text-[#00f5d4] transition-colors flex items-center gap-1.5">
                  <span>{src.title}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" />
                </h4>
                <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
                  {src.description}
                </p>
              </div>
              <span className="text-[10px] font-bold uppercase text-amber-300">
                Live Feed: Unavailable
              </span>
            </a>
          ))}
        </div>
      </div>

      <div className="sb-terminal-card alien-block-cut p-4 bg-[#020608]/85 border border-[#00f5d4]/20 text-xs text-slate-400 space-y-1">
        <div className="flex items-center gap-2 text-[#00f5d4] font-bold">
          <ShieldCheck className="w-4 h-4 text-[#00f5d4]" />
          <span>DATA HONESTY POLICY</span>
        </div>
        <p className="font-sans text-[11px] text-slate-400 leading-relaxed">
          Earnings figures, consensus expectations, and guidance summaries are rendered only when fetched live from a verified source with a timestamp.
        </p>
      </div>
    </div>
  );
};
