import React, { useState } from "react";
import {
  Globe,
  Landmark,
  ShieldCheck,
  BarChart3,
  Scale,
  AlertTriangle,
  ExternalLink,
  Calendar,
} from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";

type MacroTabId = "LIQUIDITY" | "YIELD_CURVE" | "INTERMARKET" | "CENTRAL_BANKS";

interface OfficialSourceLink {
  label: string;
  seriesCode: string;
  agency: string;
  url: string;
  description: string;
}

const OFFICIAL_MACRO_SOURCES: Record<MacroTabId, OfficialSourceLink[]> = {
  LIQUIDITY: [
    {
      label: "Federal Reserve Total Assets",
      seriesCode: "WALCL",
      agency: "Board of Governors / FRED",
      url: "https://fred.stlouisfed.org/series/WALCL",
      description: "Weekly H.4.1 release of total Federal Reserve System assets.",
    },
    {
      label: "Treasury General Account (TGA)",
      seriesCode: "WTREGEN",
      agency: "U.S. Treasury / FRED",
      url: "https://fred.stlouisfed.org/series/WTREGEN",
      description: "Weekly U.S. Treasury operating cash balance held at Federal Reserve Banks.",
    },
    {
      label: "Overnight Reverse Repo Facility (ON RRP)",
      seriesCode: "RRPONTSYD",
      agency: "FRBNY / FRED",
      url: "https://fred.stlouisfed.org/series/RRPONTSYD",
      description: "Daily overnight reverse repurchase agreements accepted by the NY Fed.",
    },
  ],
  YIELD_CURVE: [
    {
      label: "Daily Treasury Par Yield Curve Rates (1M–30Y)",
      seriesCode: "Treasury.gov",
      agency: "U.S. Department of the Treasury",
      url: "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve",
      description: "Official daily constant maturity Treasury yields across all tenors.",
    },
    {
      label: "10-Year Minus 2-Year Treasury Spread",
      seriesCode: "T10Y2Y",
      agency: "FRED",
      url: "https://fred.stlouisfed.org/series/T10Y2Y",
      description: "Official 10Y–2Y constant maturity spread series.",
    },
    {
      label: "10-Year Minus 3-Month Treasury Spread",
      seriesCode: "T10Y3M",
      agency: "FRED",
      url: "https://fred.stlouisfed.org/series/T10Y3M",
      description: "Official 10Y–3M yield curve spread series.",
    },
    {
      label: "10-Year TIPS Real Yield",
      seriesCode: "DFII10",
      agency: "FRED",
      url: "https://fred.stlouisfed.org/series/DFII10",
      description: "Market yield on U.S. Treasury inflation-indexed securities at 10-year constant maturity.",
    },
  ],
  INTERMARKET: [
    {
      label: "ICE BofA US High Yield Index OAS",
      seriesCode: "BAMLH0A0HYM2",
      agency: "ICE Data Indices / FRED",
      url: "https://fred.stlouisfed.org/series/BAMLH0A0HYM2",
      description: "Option-adjusted spread of U.S. high-yield corporate bonds over Treasuries.",
    },
    {
      label: "Nominal Broad U.S. Dollar Index",
      seriesCode: "DTWEXBGS",
      agency: "Federal Reserve / FRED",
      url: "https://fred.stlouisfed.org/series/DTWEXBGS",
      description: "Trade-weighted U.S. dollar index against broad foreign currencies.",
    },
    {
      label: "Consumer Price Index (CPI) & PCE Releases",
      seriesCode: "BLS / BEA",
      agency: "Bureau of Labor Statistics",
      url: "https://www.bls.gov/cpi/",
      description: "Official U.S. inflation release schedule and archived CPI series.",
    },
  ],
  CENTRAL_BANKS: [
    {
      label: "Federal Reserve FOMC Policy Rate",
      seriesCode: "FEDFUNDS / FOMC",
      agency: "Federal Reserve",
      url: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
      description: "Official FOMC calendar, policy statements, and target range announcements.",
    },
    {
      label: "European Central Bank Key Rates",
      seriesCode: "ECB",
      agency: "European Central Bank",
      url: "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html",
      description: "Official ECB main refinancing, deposit, and marginal lending rates.",
    },
    {
      label: "Bank of Japan Monetary Policy",
      seriesCode: "BOJ",
      agency: "Bank of Japan",
      url: "https://www.boj.or.jp/en/mopo/index.htm",
      description: "Official Bank of Japan policy rate announcements and balance sheet statements.",
    },
  ],
};

const MONITORED_METRICS = [
  {
    label: "Net Fed Liquidity",
    formula: "WALCL - (WTREGEN + RRPONTSYD)",
    source: "Federal Reserve H.4.1 / FRED",
  },
  {
    label: "U.S. 2Y / 10Y Treasury Spread",
    formula: "DGS10 - DGS2 (T10Y2Y)",
    source: "U.S. Treasury / FRED",
  },
  {
    label: "U.S. 10Y Treasury Constant Maturity",
    formula: "DGS10",
    source: "U.S. Treasury / FRED",
  },
  {
    label: "High Yield Credit Spread (OAS)",
    formula: "BAMLH0A0HYM2",
    source: "ICE BofA / FRED",
  },
];

export const MacroEconomicsBriefing: React.FC = () => {
  const [selectedRegimeTab, setSelectedRegimeTab] = useState<MacroTabId>("LIQUIDITY");

  const activeSources = OFFICIAL_MACRO_SOURCES[selectedRegimeTab];

  return (
    <div className="space-y-5 font-mono text-cyan-100 pb-10" data-testid="macro-economics-briefing">
      {/* Main Header Banner */}
      <div className="sb-terminal-card sb-accent-teal p-5 sm:p-6 bg-[#020b14]/95 border border-[#00f5d4]/35 relative overflow-hidden shadow-2xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-3 bg-[#00f5d4]/15 text-[#00f5d4] border border-[#00f5d4]/40 shrink-0">
              <Globe className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase text-amber-300 bg-amber-500/10 px-2 py-0.5 border border-amber-500/35 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 text-amber-400" />
                  LIVE MACRO FEED UNAVAILABLE
                </span>
                <span className="text-[10px] text-slate-300 font-bold bg-[#04141d] px-2 py-0.5 border border-slate-700">
                  ZERO SYNTHETIC SERIES
                </span>
              </div>
              <h1 className="text-lg sm:text-2xl font-black text-white uppercase tracking-wider">
                Macro Economics &amp; Liquidity Monitor
              </h1>
              <p className="text-xs text-slate-300 max-w-3xl font-sans leading-relaxed">
                Stock Bloc displays macroeconomic rates, Treasury yields, yield spreads, and Federal Reserve net liquidity only when sourced live with a verified timestamp. No static arrays, cached figures, or formula-estimated macro values are rendered.
              </p>
            </div>
          </div>
        </div>

        {/* Monitored Macro Metric Slots — Strictly Unavailable (No Fabricated Numbers) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          {MONITORED_METRICS.map((metric) => (
            <div
              key={metric.label}
              className="p-3.5 bg-[#020608]/90 border border-[#00f5d4]/20 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] text-cyan-300 font-bold uppercase tracking-wider">
                <span>{metric.label}</span>
              </div>
              <div className="text-sm font-black text-amber-300 uppercase">Unavailable</div>
              <div className="text-[10px] text-slate-400 font-mono truncate">{metric.formula}</div>
              <div className="text-[10px] text-slate-500 font-sans">Source: {metric.source}</div>
            </div>
          ))}
        </div>

        {/* Section Navigation Switcher */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-[#00f5d4]/20 font-mono text-xs">
          {(
            [
              { id: "LIQUIDITY", label: "Fed Net Liquidity", icon: Landmark },
              { id: "YIELD_CURVE", label: "Yield Curve & Spreads", icon: Scale },
              { id: "INTERMARKET", label: "Intermarket & Credit", icon: BarChart3 },
              { id: "CENTRAL_BANKS", label: "Central Banks", icon: Globe },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = selectedRegimeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setSelectedRegimeTab(tab.id);
                }}
                className={`p-2.5 text-center font-bold flex items-center justify-center gap-2 transition-all cursor-pointer border uppercase ${
                  isActive
                    ? "bg-[#00f5d4] text-slate-950 border-[#00f5d4] font-black"
                    : "bg-[#020810] text-cyan-300 border-[#00f5d4]/25 hover:border-[#00f5d4]/60 hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Honest Unavailable Status + Direct Official Primary Source Links */}
      <div className="sb-terminal-card p-5 bg-[#020b14]/90 border border-[#00f5d4]/25 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="space-y-1">
            <h2 className="text-sm sm:text-base font-black text-white uppercase flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-400" />
              <span>Live Series Status: Unavailable</span>
            </h2>
            <p className="text-xs text-slate-300 font-sans">
              No live FRED, U.S. Treasury, or central bank API feed is currently linked to this panel. Use the official primary sources below for verified releases.
            </p>
          </div>
          <span className="px-2.5 py-1 text-[10px] font-mono font-bold uppercase border border-amber-400/40 bg-amber-500/10 text-amber-300 shrink-0 self-start sm:self-center">
            No Live Timestamp
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {activeSources.map((src) => (
            <a
              key={src.seriesCode}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 bg-[#020608]/90 border border-[#00f5d4]/20 hover:border-[#00f5d4]/60 transition-colors flex flex-col justify-between gap-2 group"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-[#04141d] text-[#00f5d4] border border-[#00f5d4]/30">
                    {src.seriesCode}
                  </span>
                  <span className="text-[10px] font-mono uppercase text-amber-300">
                    Live Value: Unavailable
                  </span>
                </div>
                <h3 className="text-xs sm:text-sm font-black text-white group-hover:text-[#00f5d4] transition-colors flex items-center gap-1.5">
                  <span>{src.label}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" />
                </h3>
                <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
                  {src.description}
                </p>
              </div>
              <div className="text-[10px] text-slate-500 font-mono uppercase">
                Primary Agency: {src.agency}
              </div>
            </a>
          ))}
        </div>
      </div>

      {/* Provenance Note */}
      <div className="sb-terminal-card p-4 bg-[#020608]/85 border border-[#00f5d4]/20 text-xs text-slate-400 space-y-1">
        <div className="flex items-center gap-2 text-[#00f5d4] font-bold">
          <ShieldCheck className="w-4 h-4 text-[#00f5d4]" />
          <span>DATA HONESTY POLICY</span>
        </div>
        <p className="font-sans text-[11px] text-slate-400 leading-relaxed">
          Macroeconomic figures (yield curves, Treasury spreads, Fed H.4.1 liquidity reserves, policy rates, and CPI/PCE prints) are only shown when fetched live with a verified timestamp. Missing feeds are explicitly marked Unavailable rather than populated with static or estimated values.
        </p>
      </div>
    </div>
  );
};
