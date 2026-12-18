import React from "react";
import {
  Globe,
  AlertTriangle,
  ArrowUpRight,
  ExternalLink,
  ShieldCheck,
  Calendar,
} from "lucide-react";
import { StockTicker } from "../../types";

interface MacroBriefingHubProps {
  onSelectTicker?: (symbol: string) => void;
  stocks?: StockTicker[];
}

const MACRO_SLOTS = [
  {
    id: "fed_rate",
    label: "Federal Funds Target Rate",
    source: "Federal Reserve (FOMC)",
    url: "https://www.federalreserve.gov/monetarypolicy/openmarket.htm",
  },
  {
    id: "cpi",
    label: "U.S. CPI Inflation (YoY)",
    source: "Bureau of Labor Statistics (BLS)",
    url: "https://www.bls.gov/cpi/",
  },
  {
    id: "bond_yield",
    label: "10Y U.S. Treasury Yield",
    source: "U.S. Treasury / FRED (DGS10)",
    url: "https://fred.stlouisfed.org/series/DGS10",
  },
  {
    id: "yield_spread",
    label: "10Y – 2Y Treasury Spread",
    source: "FRED (T10Y2Y)",
    url: "https://fred.stlouisfed.org/series/T10Y2Y",
  },
  {
    id: "net_liquidity",
    label: "Federal Reserve Net Liquidity",
    source: "FRED (WALCL, WTREGEN, RRPONTSYD)",
    url: "https://fred.stlouisfed.org/series/WALCL",
  },
  {
    id: "dollar_index",
    label: "Broad U.S. Dollar Index",
    source: "Federal Reserve / FRED (DTWEXBGS)",
    url: "https://fred.stlouisfed.org/series/DTWEXBGS",
  },
];

export const MacroBriefingHub: React.FC<MacroBriefingHubProps> = ({
  onSelectTicker,
}) => {
  return (
    <div className="w-full space-y-5 font-mono p-3 sm:p-4 pb-20 max-w-4xl mx-auto" data-testid="macro-briefing-hub">
      {/* HEADER BANNER */}
      <div className="sb-terminal-card sb-accent-teal p-5 sm:p-6 bg-[#020b14]/95 border border-[#00f5d4]/40 shadow-2xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="p-2.5 bg-[#00f5d4]/15 text-[#00f5d4] border border-[#00f5d4]/40 shrink-0">
              <Globe className="w-6 h-6" />
            </span>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-2xl font-black text-white uppercase tracking-wider">
                  Macro Briefing Hub
                </h1>
                <span className="px-2 py-0.5 text-[10px] font-black uppercase bg-amber-500/15 text-amber-300 border border-amber-400/40 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  LIVE MACRO FEED UNAVAILABLE
                </span>
              </div>
              <p className="text-xs text-slate-300 font-sans leading-relaxed">
                Live macroeconomic indicators (FOMC rates, CPI/PCE, Treasury yields, yield spreads, and FedWatch probabilities) require a connected live Treasury/FRED feed. Unavailable series are shown without synthetic or stale numbers.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* MONITORED MACRO SERIES — HONEST UNAVAILABLE STATUS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {MACRO_SLOTS.map((item) => (
          <a
            key={item.id}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="sb-terminal-card p-4 bg-[#020608]/90 border border-[#00f5d4]/25 hover:border-[#00f5d4]/60 transition-colors space-y-2 flex flex-col justify-between group"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase text-cyan-300 tracking-wider">
                  {item.label}
                </span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#00f5d4] shrink-0" />
              </div>
              <div className="text-base font-black text-amber-300 uppercase">Unavailable</div>
            </div>
            <p className="text-[10px] text-slate-400 font-sans pt-1 border-t border-white/10">
              Official Source: {item.source}
            </p>
          </a>
        ))}
      </div>

      {/* OFFICIAL CALENDAR & FEDWATCH STATUS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="sb-terminal-card p-5 bg-[#020b14]/90 border border-[#00f5d4]/25 space-y-3">
          <div className="flex items-center gap-2 text-[#00f5d4] font-black text-xs uppercase tracking-wider border-b border-white/10 pb-2">
            <Calendar className="w-4 h-4" />
            <span>Macro Release Calendar</span>
          </div>
          <p className="text-xs text-slate-300 font-sans leading-relaxed">
            Live macro release schedules and consensus prints are currently unavailable without a connected BLS/BEA/FOMC calendar feed.
          </p>
          <a
            href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#00f5d4] hover:underline"
          >
            <span>Open Official FOMC Calendar</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="sb-terminal-card p-5 bg-[#020b14]/90 border border-[#00f5d4]/25 space-y-3">
          <div className="flex items-center gap-2 text-[#00f5d4] font-black text-xs uppercase tracking-wider border-b border-white/10 pb-2">
            <ShieldCheck className="w-4 h-4" />
            <span>Rate-Implied Probabilities</span>
          </div>
          <p className="text-xs text-slate-300 font-sans leading-relaxed">
            Fed Funds futures implied probabilities are unavailable without a live CME FedWatch feed. No static probabilities are displayed.
          </p>
          {onSelectTicker && (
            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">
                Live Tracked Tickers:
              </span>
              {["SPY", "QQQ", "NVDA", "BTC", "GLD"].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => onSelectTicker(sym)}
                  className="px-2 py-1 bg-[#04141d] hover:bg-[#00f5d4]/20 border border-[#00f5d4]/35 text-[#00f5d4] text-[10px] font-black uppercase flex items-center gap-0.5 cursor-pointer"
                >
                  <span>${sym}</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
