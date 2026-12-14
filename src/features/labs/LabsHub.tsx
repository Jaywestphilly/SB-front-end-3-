import React from "react";
import {
  FlaskConical,
  Orbit,
  Globe,
  Target,
  Activity,
  FileText,
  Trophy,
  ArrowUpRight,
} from "lucide-react";
import { ViewTab } from "../../types";
import { LABS_MODULES, LABS_NOTE } from "./labsCatalog";
import { triggerHaptic } from "../../utils/haptics";

interface LabsHubProps {
  onSelectTab: (tab: ViewTab) => void;
}

const MODULE_ICONS: Record<string, React.ElementType> = {
  "dyson-swarm": Orbit,
  "satellite-map": Globe,
  forecasts: Target,
  backtest: Activity,
  research: FileText,
  arena: Trophy,
};

export const LabsHub: React.FC<LabsHubProps> = ({ onSelectTab }) => {
  const handleCardClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    tab: ViewTab
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    triggerHaptic("selection");
    onSelectTab(tab);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <header className="border-b border-[#00f5d4]/20 pb-6 space-y-3">
        <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.16em] text-[#00f5d4]">
          <FlaskConical className="w-4 h-4" />
          <span>Stock Bloc Labs</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-display font-black text-white tracking-tight">
          Labs
        </h1>
        <p className="text-sm sm:text-base font-sans text-slate-300 max-w-2xl leading-relaxed">
          {LABS_NOTE}
        </p>
      </header>

      <section aria-label="Experimental modules">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {LABS_MODULES.map((mod) => {
            const Icon = MODULE_ICONS[mod.id] || FlaskConical;
            return (
              <a
                key={mod.id}
                href={mod.path}
                onClick={(e) => handleCardClick(e, mod.tab)}
                className="group block p-5 bg-[#04141d]/80 hover:bg-[#061e2b] border border-[#00f5d4]/25 hover:border-[#00f5d4]/70 transition-all space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 bg-[#020810] border border-[#00f5d4]/30 flex items-center justify-center text-[#00f5d4] shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div>
                      <span className="block text-[10px] font-mono uppercase tracking-wider text-cyan-300/80">
                        {mod.category}
                      </span>
                      <h2 className="text-base font-sans font-bold text-white group-hover:text-[#00f5d4] transition-colors">
                        {mod.title}
                      </h2>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#00f5d4] shrink-0 mt-1 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>

                <p className="text-xs sm:text-sm font-sans text-slate-300 leading-relaxed">
                  {mod.description}
                </p>

                <div className="pt-2 border-t border-[#00f5d4]/12 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-[#00f5d4]">{mod.path}</span>
                  {mod.apiEndpoint && (
                    <span className="text-slate-400">
                      {mod.apiEndpoint}
                      {mod.apiPriceNote ? ` · ${mod.apiPriceNote}` : ""}
                    </span>
                  )}
                </div>
              </a>
            );
          })}
        </div>
      </section>
    </div>
  );
};
