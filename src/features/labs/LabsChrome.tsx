import React from "react";
import { ArrowLeft, FlaskConical } from "lucide-react";
import { ViewTab } from "../../types";
import { LABS_MODULES, LABS_NOTE } from "./labsCatalog";
import { triggerHaptic } from "../../utils/haptics";
import { CrystalFacetsOverlay } from "../../components/ui/CrystalSlab";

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
    <div className="w-full space-y-4">
      <div className="sb-arena-crystal-panel sb-accent-teal mx-auto max-w-[1440px] mt-2">
        <div className="px-4 sm:px-6 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <a
                href="/labs"
                onClick={(e) => handleAnchorNav(e, "labs")}
                className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-[#5efce8] hover:text-white transition-colors"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Stock Bloc Labs</span>
              </a>
              <span className="text-cyan-400/50 text-xs">/</span>
              <span className="text-xs font-sans text-cyan-100/80">
                {LABS_NOTE}
              </span>
            </div>

            <a
              href="/"
              onClick={(e) => handleAnchorNav(e, "what_changed")}
              className="inline-flex items-center gap-1.5 text-[11px] font-mono text-cyan-100/85 hover:text-[#5efce8] transition-colors"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Core Terminal</span>
            </a>
          </div>

          <nav
            aria-label="Labs modules"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
          >
            <a
              href="/labs"
              onClick={(e) => handleAnchorNav(e, "labs")}
              aria-current={activeTab === "labs" ? "page" : undefined}
              className={`sb-crystal-slab sb-crystal-slab--cut-sm sb-crystal-slab--interactive min-h-[40px] inline-flex items-center px-3.5 py-1.5 text-xs font-mono whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4] ${
                activeTab === "labs"
                  ? "sb-crystal-slab--cyan sb-crystal-slab--active text-white font-bold"
                  : "sb-crystal-slab--diamond text-cyan-100/85 hover:text-white"
              }`}
            >
              <CrystalFacetsOverlay />
              <span>All Labs</span>
            </a>
            {LABS_MODULES.map((mod) => {
              const isCurrent = activeTab === mod.tab;
              return (
                <a
                  key={mod.id}
                  href={mod.path}
                  onClick={(e) => handleAnchorNav(e, mod.tab)}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`sb-crystal-slab sb-crystal-slab--cut-sm sb-crystal-slab--interactive min-h-[40px] inline-flex items-center px-3.5 py-1.5 text-xs font-mono whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4] ${
                    isCurrent
                      ? "sb-crystal-slab--cyan sb-crystal-slab--active text-white font-bold"
                      : "sb-crystal-slab--diamond text-cyan-100/85 hover:text-white"
                  }`}
                >
                  <CrystalFacetsOverlay />
                  <span>{mod.shortTitle}</span>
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
