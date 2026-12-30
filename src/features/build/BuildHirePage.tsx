import React from "react";
import { Mail, ArrowRight, Terminal, LineChart, Gamepad2 } from "lucide-react";
import { CrystalSlab } from "../../components/ui/CrystalSlab";
import { ViewTab } from "../../types";
import { TAB_TO_ROUTE } from "../../app/router";

interface BuildHirePageProps {
  onSelectTab?: (tab: ViewTab) => void;
}

export const BuildHirePage: React.FC<BuildHirePageProps> = ({ onSelectTab }) => {
  const handleNavigate = (
    e: React.MouseEvent<HTMLAnchorElement>,
    tab: ViewTab
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    if (!onSelectTab) return;
    e.preventDefault();
    onSelectTab(tab);
  };

  return (
    <section
      data-testid="build-hire-page"
      className="w-full max-w-4xl mx-auto px-3 sm:px-4 pt-4 pb-8 space-y-5 font-mono text-white"
    >
      <CrystalSlab
        tone="cyan"
        cut="lg"
        className="w-full p-5 sm:p-7 space-y-4"
      >
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#5efce8]">
            BUILD WITH STOCK BLOC
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white leading-tight">
            I build AI tools for local businesses.
          </h1>
          <p className="font-sans text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
            Websites, AI assistants, and lead tools built by Jay, the builder
            behind Stock Bloc.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <CrystalSlab
            tone="diamond"
            cut="md"
            className="p-3.5 text-left space-y-1"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-200">
              Websites
            </p>
            <p className="font-sans text-xs text-slate-200/90 leading-snug">
              Fast, mobile-ready websites built for real local customers.
            </p>
          </CrystalSlab>

          <CrystalSlab
            tone="teal"
            cut="md"
            className="p-3.5 text-left space-y-1"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-[#5efce8]">
              AI Assistants
            </p>
            <p className="font-sans text-xs text-slate-200/90 leading-snug">
              An AI assistant that answers customer questions clearly.
            </p>
          </CrystalSlab>

          <CrystalSlab
            tone="emerald"
            cut="md"
            className="p-3.5 text-left space-y-1"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              Lead Tools
            </p>
            <p className="font-sans text-xs text-slate-200/90 leading-snug">
              A lead capture form that emails you new leads directly.
            </p>
          </CrystalSlab>
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <CrystalSlab tone="emerald" interactive cut="md" className="w-full sm:w-auto">
            <a
              href="mailto:Thestockbloc@gmail.com"
              data-testid="build-hire-mailto"
              className="sb-x-cta flex items-center justify-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-wider text-white cursor-pointer"
            >
              <Mail className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>Email Thestockbloc@gmail.com</span>
              <ArrowRight className="w-4 h-4 text-emerald-300 shrink-0" />
            </a>
          </CrystalSlab>
        </div>
      </CrystalSlab>

      <CrystalSlab tone="sapphire" cut="md" className="w-full p-4 sm:p-5 space-y-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-300">
          Live Stock Bloc Products
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <CrystalSlab tone="cyan" interactive cut="sm">
            <a
              href={TAB_TO_ROUTE.the_arena}
              onClick={(e) => handleNavigate(e, "the_arena")}
              className="min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-white cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Gamepad2 className="w-4 h-4 text-[#5efce8] shrink-0" />
                <span>The Arena</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-cyan-200 shrink-0" />
            </a>
          </CrystalSlab>

          <CrystalSlab tone="teal" interactive cut="sm">
            <a
              href={TAB_TO_ROUTE.benchmark}
              onClick={(e) => handleNavigate(e, "benchmark")}
              className="min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-white cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <LineChart className="w-4 h-4 text-teal-300 shrink-0" />
                <span>Value Bench</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-teal-200 shrink-0" />
            </a>
          </CrystalSlab>

          <CrystalSlab tone="sapphire" interactive cut="sm">
            <a
              href={TAB_TO_ROUTE.developers}
              onClick={(e) => handleNavigate(e, "developers")}
              className="min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-white cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Developers</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-sky-200 shrink-0" />
            </a>
          </CrystalSlab>
        </div>
      </CrystalSlab>
    </section>
  );
};

export default BuildHirePage;
