import React from "react";
import { Rocket, AlertTriangle, ExternalLink, ShieldCheck } from "lucide-react";

const OFFICIAL_IPO_SOURCES = [
  {
    title: "SEC EDGAR Form S-1 & F-1 Registration Filings",
    agency: "U.S. Securities and Exchange Commission",
    url: "https://www.sec.gov/edgar/search/#/q=S-1",
    description:
      "Primary public registration statements, prospectus pricing amendments (424B4), and S-1/A updates.",
  },
  {
    title: "Nasdaq Upcoming IPOs & New Listings",
    agency: "Nasdaq Market Activity",
    url: "https://www.nasdaq.com/market-activity/ipos",
    description:
      "Exchange calendar of priced, filed, and upcoming initial public offerings.",
  },
];

export const IpoTracker: React.FC = () => {
  return (
    <div className="w-full space-y-5 font-mono text-cyan-100 pb-12" data-testid="ipo-tracker-panel">
      <div className="sb-terminal-card sb-accent-teal alien-block-cut p-5 sm:p-6 bg-[#020b14]/95 border border-[#00f5d4]/35 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-[#00f5d4]/15 text-[#00f5d4] border border-[#00f5d4]/40 shrink-0">
            <Rocket className="w-6 h-6" />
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
              IPO Pipeline &amp; S-1 Filing Monitor
            </h2>
            <p className="text-xs text-slate-300 font-sans leading-relaxed max-w-3xl">
              Live pre-IPO valuation estimates, pipeline dollar totals, and active Form S-1 tracking are currently unavailable because no live registration feed is connected.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          {["Pipeline Deal Count", "Implied Pipeline Value", "Pre-IPO Valuations"].map((label) => (
            <div key={label} className="p-3.5 bg-[#020608]/90 border border-[#00f5d4]/20 space-y-1">
              <span className="text-[10px] text-cyan-300 font-bold uppercase tracking-wider block">
                {label}
              </span>
              <span className="text-sm font-black text-amber-300 uppercase block">
                Unavailable
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="sb-terminal-card alien-block-cut p-5 bg-[#020b14]/90 border border-[#00f5d4]/25 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <h3 className="text-sm font-black text-white uppercase tracking-wider">
            Official Registration &amp; Exchange Sources
          </h3>
          <span className="text-[10px] font-bold text-slate-400 uppercase">
            SEC EDGAR &amp; Exchange Records
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {OFFICIAL_IPO_SOURCES.map((src) => (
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
                IPO Feed: Unavailable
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
          Rumored private valuations, underwriter rosters, and unverified IPO timelines are omitted unless backed by a live feed with timestamp attribution.
        </p>
      </div>
    </div>
  );
};
