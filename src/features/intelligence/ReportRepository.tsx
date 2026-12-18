import React, { useState } from "react";
import {
  FileText,
  Building2,
  Briefcase,
  ExternalLink,
  Zap,
  BarChart3,
  Globe,
  Database,
  ShieldCheck,
  Users,
  Landmark,
  AlertTriangle,
} from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";
import { LiveSecIntelSection } from "../../components/LiveSecIntelSection";
import { MacroEconomicsBriefing } from "./MacroEconomicsBriefing";
import { WhaleConsensusMatrix } from "./WhaleConsensusMatrix";

export type ReportCategory =
  | "ALL"
  | "LIVE_SEC_INTEL"
  | "WHALE_CONSENSUS"
  | "MACRO_BRIEFING"
  | "SEC_EXTERNAL_LINKS";

export interface ExternalResource {
  id: string;
  name: string;
  description: string;
  url: string;
  icon: React.ElementType;
  badge: string;
  features: string[];
}

const EXTERNAL_RESOURCES: ExternalResource[] = [
  {
    id: "sec-edgar-search",
    name: "SEC EDGAR Official Search Portal",
    description:
      "Search official SEC filings including Form 10-K (Annual), Form 10-Q (Quarterly), Form 8-K (Current Reports), and Form 13F filings across public issuers.",
    url: "https://www.sec.gov/edgar/search/",
    icon: Database,
    badge: "10-K & 10-Q ARCHIVE",
    features: ["Official SEC Database", "Full-Text Search", "Primary Filings"],
  },
  {
    id: "sec-13f-datasets",
    name: "SEC Form 13F Official Data Sets",
    description:
      "Official SEC datasets containing Form 13F-HR and 13F-NT filings submitted by institutional investment managers over $100M AUM.",
    url: "https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets",
    icon: Building2,
    badge: "OFFICIAL SEC DATA",
    features: ["Raw Quarterly Data", "Institutional Managers", "Public Archive"],
  },
  {
    id: "whalewisdom-latest",
    name: "WhaleWisdom 13F Latest Filings",
    description:
      "Public archive of quarterly Form 13F filings submitted by institutional asset managers.",
    url: "https://whalewisdom.com/filing/latest_filings",
    icon: Briefcase,
    badge: "13F ARCHIVE",
    features: ["Hedge Fund Filings", "Latest 13F Releases"],
  },
  {
    id: "13f-info",
    name: "13F.info Institutional Database",
    description:
      "Searchable directory of quarterly SEC Form 13F filings by institutional manager or ticker symbol.",
    url: "https://13f.info/",
    icon: BarChart3,
    badge: "HOLDINGS DIRECTORY",
    features: ["Search by Fund or Ticker", "Filing History"],
  },
];

export const ReportRepository: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<ReportCategory>("ALL");

  return (
    <div className="space-y-6 font-mono text-cyan-100 select-none pb-12" data-testid="report-repository-panel">
      {/* Header Banner */}
      <div className="sb-terminal-card sb-accent-teal alien-block-cut p-4 sm:p-6 bg-[#020b14]/95 border border-cyan-500/40 relative overflow-hidden shadow-2xl space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-cyan-400 text-black alien-block-cut-sm font-black shrink-0">
              <FileText className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider">
                <span className="text-amber-300 bg-amber-500/10 px-2 py-0.5 border border-amber-500/30 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-amber-400" />
                  LIVE SEC 13F PREVIEW &amp; OFFICIAL LINKS
                </span>
                <span className="text-slate-300 bg-[#04141d] px-2 py-0.5 border border-slate-700">
                  Static Dossiers Purged
                </span>
              </div>
              <h1 className="text-lg sm:text-2xl font-black text-white uppercase tracking-wider">
                SEC Filing &amp; Institutional Repository
              </h1>
              <p className="text-xs text-slate-300 max-w-2xl font-sans leading-relaxed">
                Displays live-sourced SEC Form 13F preview filings (with source and timestamp) alongside official SEC EDGAR portals. Static editorial dossiers and hardcoded earnings or valuation tables have been removed.
              </p>
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="pt-4 border-t border-cyan-500/20 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: "ALL", label: "Live 13F & Portals", icon: Globe },
            { id: "LIVE_SEC_INTEL", label: "Live SEC Intel", icon: Database },
            { id: "WHALE_CONSENSUS", label: "Whale Overlap", icon: Users },
            { id: "MACRO_BRIEFING", label: "Macro Monitor", icon: Landmark },
            { id: "SEC_EXTERNAL_LINKS", label: "Official SEC.gov Portals", icon: ExternalLink },
          ].map((cat) => {
            const Icon = cat.icon;
            const isActive = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setSelectedCategory(cat.id as ReportCategory);
                }}
                className={`px-3 py-2 alien-block-cut-sm text-xs font-black flex items-center gap-1.5 shrink-0 transition-all cursor-pointer border uppercase ${
                  isActive
                    ? "bg-cyan-400 text-black border-cyan-300 shadow-md shadow-cyan-400/20"
                    : "bg-black/60 text-cyan-300 border-cyan-500/30 hover:border-cyan-400 hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {selectedCategory === "MACRO_BRIEFING" ? (
        <MacroEconomicsBriefing />
      ) : selectedCategory === "WHALE_CONSENSUS" ? (
        <WhaleConsensusMatrix />
      ) : selectedCategory === "LIVE_SEC_INTEL" ? (
        <LiveSecIntelSection />
      ) : (
        <div className="space-y-6">
          {selectedCategory === "ALL" && (
            <>
              <div className="sb-terminal-card alien-block-cut p-4 bg-[#020608]/90 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs font-sans text-slate-300">
                    <span className="font-mono font-bold text-amber-300 uppercase mr-2">
                      Static Research Dossiers: Unavailable
                    </span>
                    Hardcoded private valuations, forward ARR targets, and editorial EPS summaries are omitted. Live SEC EDGAR 13F filings appear below when connected.
                  </div>
                </div>
              </div>
              <LiveSecIntelSection />
            </>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {EXTERNAL_RESOURCES.map((resource) => {
              const Icon = resource.icon;
              return (
                <a
                  key={resource.id}
                  href={resource.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sb-terminal-card alien-block-cut p-5 bg-[#020b14]/90 border border-cyan-500/30 hover:border-cyan-400 transition-all flex flex-col justify-between group space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 bg-cyan-950 text-cyan-300 border border-cyan-500/40 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1">
                        <Zap className="w-3 h-3 text-amber-400" />
                        {resource.badge}
                      </span>
                      <ExternalLink className="w-4 h-4 text-cyan-400 shrink-0" />
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="p-2.5 bg-cyan-900/40 border border-cyan-500/30 shrink-0">
                        <Icon className="w-5 h-5 text-cyan-400" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-white group-hover:text-cyan-300 transition-colors uppercase tracking-wide">
                          {resource.name}
                        </h3>
                        <p className="text-xs text-slate-400 font-sans mt-1 leading-relaxed">
                          {resource.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] text-cyan-300/80">
                      {resource.features.map((feature, idx) => (
                        <span
                          key={`${resource.id}-feat-${idx}`}
                          className="px-2 py-0.5 bg-cyan-500/10 border border-cyan-500/25 uppercase"
                        >
                          {feature}
                        </span>
                      ))}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
