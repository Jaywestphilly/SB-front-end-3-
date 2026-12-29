import React from "react";
import { ArrowLeft, FlaskConical } from "lucide-react";
import { ViewTab } from "../../types";
import { LABS_MODULES, LABS_NOTE } from "./labsCatalog";
import { triggerHaptic } from "../../utils/haptics";

interface LabsChromeProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  children: React.ReactNode;
}

export const LabsChrome: React.FC<LabsChromeProps> = ({
  activeTab,
  onSelectTab,
  children,
}) => {
  const handleAnchorNav = (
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
    <div className="w-full">
      <div className="border-b border-[#00f5d4]/20 bg-[#030b14]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <a
                href="/labs"
                onClick={(e) => handleAnchorNav(e, "labs")}
                className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4] hover:text-white transition-colors"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Stock Bloc Labs</span>
              </a>
              <span className="text-slate-600 text-xs">/</span>
              <span className="text-xs font-sans text-slate-400">
                {LABS_NOTE}
              </span>
            </div>

            <a
              href="/"
              onClick={(e) => handleAnchorNav(e, "what_changed")}
              className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-300 hover:text-[#00f5d4] transition-colors"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Core Terminal</span>
            </a>
          </div>

          <nav
            aria-label="Labs modules"
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            <a
              href="/labs"
              onClick={(e) => handleAnchorNav(e, "labs")}
              aria-current={activeTab === "labs" ? "page" : undefined}
              className={`min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-mono border whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4] ${
                activeTab === "labs"
                  ? "bg-[#00f5d4]/15 text-[#00f5d4] border-[#00f5d4]/60 font-bold"
                  : "bg-[#04141d]/70 text-slate-300 border-[#00f5d4]/20 hover:border-[#00f5d4]/50 hover:text-white"
              }`}
            >
              All Labs
            </a>
            {LABS_MODULES.map((mod) => {
              const isCurrent = activeTab === mod.tab;
              return (
                <a
                  key={mod.id}
                  href={mod.path}
                  onClick={(e) => handleAnchorNav(e, mod.tab)}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-mono border whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4] ${
                    isCurrent
                      ? "bg-[#00f5d4]/15 text-[#00f5d4] border-[#00f5d4]/60 font-bold"
                      : "bg-[#04141d]/70 text-slate-300 border-[#00f5d4]/20 hover:border-[#00f5d4]/50 hover:text-white"
                  }`}
                >
                  {mod.shortTitle}
                </a>
              );
            })}
          </nav>
        </div>
      </div>

      <div>{children}</div>
    </div>
  );
};
