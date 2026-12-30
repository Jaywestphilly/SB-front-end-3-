import React from "react";
import { ArrowUpRight, Mail, Sparkles, Terminal, Trophy, BarChart3 } from "lucide-react";
import { ViewTab } from "../../types";
import { TAB_TO_ROUTE } from "../../app/router";
import { CrystalFacetsOverlay, CrystalSlab } from "../../components/ui/CrystalSlab";

interface BuildHirePageProps {
  onSelectTab?: (tab: ViewTab) => void;
}

const isPlainLeftClick = (e: React.MouseEvent<HTMLAnchorElement>) =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

const DELIVERABLES = [
  {
    title: "A modern website",
    detail: "Fast, mobile-ready sites built cleanly for local businesses without bloated agency templates.",
    tone: "cyan" as const,
  },
  {
    title: "An AI assistant that answers customer questions",
    detail: "Trained on your services, hours, and FAQs so visitors get clear answers right away.",
    tone: "teal" as const,
  },
  {
    title: "A lead capture form that emails you new leads",
    detail: "Direct email delivery with structured inquiry details so every prospect reaches your inbox.",
    tone: "emerald" as const,
  },
];

const WORK_EXAMPLES: Array<{
  title: string;
  desc: string;
  tab: ViewTab;
  href: string;
  tone: "cyan" | "emerald" | "sapphire";
  icon: React.ElementType;
}> = [
  {
    title: "The Arena",
    desc: "90-second trading simulation with live scoring and deterministic after-action reports.",
    tab: "the_arena",
    href: TAB_TO_ROUTE.the_arena,
    tone: "cyan",
    icon: Trophy,
  },
  {
    title: "Value Bench",
    desc: "Public benchmark comparing Stock Bloc outputs and latency with clear verifiable criteria.",
    tab: "benchmark",
    href: TAB_TO_ROUTE.benchmark,
    tone: "emerald",
    icon: BarChart3,
  },
  {
    title: "Developers & Ticker Verdict",
    desc: "SEC-backed ticker intelligence endpoints and x402 pay-per-call developer tools.",
    tab: "developers",
    href: TAB_TO_ROUTE.developers,
    tone: "sapphire",
    icon: Terminal,
  },
];

export const BuildHirePage: React.FC<BuildHirePageProps> = ({ onSelectTab }) => {
  const handleInternalNav = (
    e: React.MouseEvent<HTMLAnchorElement>,
    tab: ViewTab
  ) => {
    if (!onSelectTab || !isPlainLeftClick(e)) return;
    e.preventDefault();
    onSelectTab(tab);
  };

  return (
    <section
      data-testid="build-hire-page"
      className="w-full max-w-4xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 pb-12 space-y-6 text-white"
    >
      <div className="sb-crystal-cut sb-crystal-cut--cyan p-5 sm:p-7 space-y-4">
        <div className="inline-flex items-center gap-2">
          <CrystalSlab
            tone="cyan"
            variant="slab"
            className="inline-flex items-center gap-1.5 px-3 py-1 text-[10px] font-mono font-bold uppercase tracking-[0.14em]"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-200" aria-hidden="true" />
            <span>BUILD WITH STOCK BLOC</span>
          </CrystalSlab>
        </div>

        <h1 className="font-display font-black text-2xl sm:text-4xl tracking-tight text-white leading-tight">
          I build AI tools for local businesses.
        </h1>

        <p className="font-sans text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed">
          Websites, AI assistants, and lead tools, built fast by Jay, the builder behind Stock Bloc.
        </p>

        <div className="pt-1 flex flex-wrap items-center gap-3">
          <a
            href="mailto:Thestockbloc@gmail.com?subject=Build%20Inquiry%20-%20Stock%20Bloc"
            data-crystal-tone="emerald"
            className="sb-crystal-slab sb-crystal-slab--emerald sb-crystal-slab--interactive sb-x-cta inline-flex items-center gap-2 px-5 min-h-[44px] font-mono text-xs sm:text-sm font-bold uppercase tracking-[0.08em] text-white"
          >
            <CrystalFacetsOverlay variant="slab" />
            <Mail className="w-4 h-4 text-emerald-200 shrink-0" aria-hidden="true" />
            <span>Email Thestockbloc@gmail.com</span>
          </a>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="font-display text-xs sm:text-sm font-bold uppercase tracking-[0.14em] text-cyan-200 px-1">
          What I Build
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {DELIVERABLES.map((item) => (
            <div
              key={item.title}
              className={`sb-crystal-cut sb-crystal-cut--${item.tone} p-4 space-y-2`}
            >
              <h3 className="font-display font-bold text-sm text-white leading-snug">
                {item.title}
              </h3>
              <p className="font-sans text-xs text-slate-200/90 leading-relaxed">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="font-display text-xs sm:text-sm font-bold uppercase tracking-[0.14em] text-cyan-200 px-1">
          Live Work on Stock Bloc
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {WORK_EXAMPLES.map((work) => {
            const Icon = work.icon;
            return (
              <a
                key={work.title}
                href={work.href}
                onClick={(e) => handleInternalNav(e, work.tab)}
                data-crystal-tone={work.tone}
                className={`sb-crystal-slab sb-crystal-slab--${work.tone} sb-crystal-slab--interactive p-4 min-h-[112px] flex flex-col justify-between gap-2 text-left text-white`}
              >
                <CrystalFacetsOverlay variant="slab" />
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-display font-bold text-sm text-white">
                    <Icon className="w-4 h-4 text-cyan-200 shrink-0" aria-hidden="true" />
                    <span>{work.title}</span>
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-cyan-200 shrink-0" aria-hidden="true" />
                </div>
                <p className="font-sans text-xs text-slate-200/90 leading-relaxed">
                  {work.desc}
                </p>
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default BuildHirePage;
