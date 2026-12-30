import React from "react";
import { Mail, Globe, Bot, Sparkles, ArrowUpRight, Compass, Target, Trophy } from "lucide-react";
import { ViewTab } from "../../types";
import { TAB_TO_ROUTE } from "../../app/router";
import { CrystalSlab, CrystalFacetsOverlay } from "../../components/ui/CrystalSlab";

export interface BuildHirePageProps {
  onSelectTab?: (tab: ViewTab) => void;
}

const isPlainLeftClick = (e: React.MouseEvent<HTMLAnchorElement>) =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

const SERVICES = [
  {
    icon: Globe,
    tone: "cyan" as const,
    iconColor: "text-[#5efce8]",
    title: "A modern website",
    desc: "Fast, mobile-ready sites engineered to load cleanly on every phone and desktop screen with clear calls to action.",
  },
  {
    icon: Bot,
    tone: "emerald" as const,
    iconColor: "text-emerald-200",
    title: "AI assistants for customer workflows",
    desc: "Practical website assistants that answer real customer questions, qualify requests, and hand off clean summaries.",
  },
  {
    icon: Sparkles,
    tone: "sapphire" as const,
    iconColor: "text-sky-200",
    title: "Lead capture & follow-up tools",
    desc: "Focused intake forms, booking helpers, and local business tools designed to turn visitors into real inquiries.",
  },
];

const LIVE_WORK: Array<{
  tab: ViewTab;
  href: string;
  icon: React.ElementType;
  tone: "emerald" | "cyan" | "teal";
  iconColor: string;
  title: string;
  desc: string;
}> = [
  {
    tab: "watchlist",
    href: TAB_TO_ROUTE.watchlist,
    icon: Compass,
    tone: "emerald",
    iconColor: "text-emerald-200",
    title: "Ticker Verdict",
    desc: "Live US equity quotes, SB Scores & SEC filing intelligence.",
  },
  {
    tab: "the_arena",
    href: TAB_TO_ROUTE.the_arena,
    icon: Target,
    tone: "cyan",
    iconColor: "text-[#5efce8]",
    title: "The Arena",
    desc: "90-second deterministic trading discipline simulation.",
  },
  {
    tab: "benchmark",
    href: TAB_TO_ROUTE.benchmark,
    icon: Trophy,
    tone: "teal",
    iconColor: "text-teal-200",
    title: "Value Bench",
    desc: "Anonymized financial agent benchmark with verified score receipts.",
  },
];

export const BuildHirePage: React.FC<BuildHirePageProps> = ({ onSelectTab }) => {
  return (
    <section
      aria-labelledby="build-hire-heading"
      data-testid="build-hire-page"
      className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 sm:pt-8 pb-32 space-y-8 text-white"
    >
      {/* Hero Crystal Slab */}
      <CrystalSlab
        tone="teal"
        cut="lg"
        className="w-full p-6 sm:p-10 block"
      >
        <div className="space-y-4 max-w-3xl">
          <p className="text-[11px] font-mono font-bold uppercase tracking-[0.22em] text-[#5efce8]">
            BUILD WITH STOCK BLOC
          </p>
          <h1
            id="build-hire-heading"
            className="font-display text-2xl sm:text-4xl font-black tracking-tight text-white leading-tight"
          >
            I build AI tools for local businesses.
          </h1>
          <p className="text-sm sm:text-base text-slate-200 font-sans leading-relaxed max-w-2xl">
            Websites, AI assistants, and lead tools for local businesses, built fast by Jay, the builder behind Stock Bloc.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <a
              href="mailto:Thestockbloc@gmail.com?subject=Build%20with%20Stock%20Bloc"
              data-crystal-tone="emerald"
              className="sb-crystal-slab sb-crystal-slab--emerald sb-crystal-slab--interactive sb-hologlass-btn sb-hologlass-btn--green inline-flex items-center gap-2.5 min-h-[48px] px-5 py-2.5 text-sm font-mono font-bold text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]"
            >
              <CrystalFacetsOverlay />
              <Mail className="w-4 h-4 text-emerald-200 shrink-0" aria-hidden="true" />
              <span>Email Thestockbloc@gmail.com</span>
              <ArrowUpRight className="w-4 h-4 text-emerald-200 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>
      </CrystalSlab>

      {/* What Gets Built */}
      <div className="space-y-3">
        <h2 className="font-alien-hud text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-cyan-200">
          WHAT GETS BUILT
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {SERVICES.map((svc) => {
            const Icon = svc.icon;
            return (
              <CrystalSlab
                key={svc.title}
                tone={svc.tone}
                cut="md"
                className="w-full p-5 block h-full"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <Icon className={`w-5 h-5 ${svc.iconColor} shrink-0 mt-0.5`} aria-hidden="true" />
                    <h3 className="font-sans font-bold text-base text-white leading-snug">
                      {svc.title}
                    </h3>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-200/95 font-sans leading-relaxed">
                    {svc.desc}
                  </p>
                </div>
              </CrystalSlab>
            );
          })}
        </div>
      </div>

      {/* Live Work You Can Inspect Today */}
      <div className="space-y-3">
        <h2 className="font-alien-hud text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-cyan-200">
          LIVE WORK YOU CAN INSPECT TODAY
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {LIVE_WORK.map((work) => {
            const Icon = work.icon;
            return (
              <a
                key={work.title}
                href={work.href}
                data-crystal-tone={work.tone}
                onClick={(e) => {
                  if (!isPlainLeftClick(e) || !onSelectTab) return;
                  e.preventDefault();
                  onSelectTab(work.tab);
                }}
                className={`sb-crystal-slab sb-crystal-slab--${work.tone} sb-crystal-slab--interactive sb-hologlass-btn w-full p-5 text-left flex flex-col justify-between gap-2 text-white min-h-[108px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]`}
              >
                <CrystalFacetsOverlay />
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="flex items-center gap-2 font-sans font-bold text-sm text-white">
                    <Icon className={`w-4 h-4 ${work.iconColor} shrink-0`} aria-hidden="true" />
                    <span>{work.title}</span>
                  </span>
                  <ArrowUpRight className={`w-4 h-4 ${work.iconColor} shrink-0`} aria-hidden="true" />
                </div>
                <p className="text-xs text-slate-200/95 font-sans leading-relaxed">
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
