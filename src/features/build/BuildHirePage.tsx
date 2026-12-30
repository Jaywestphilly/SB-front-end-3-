import React from "react";
import { ArrowRight, Code2, Cpu, Gamepad2, Mail, ShieldCheck } from "lucide-react";
import type { ViewTab } from "../../types";

interface BuildHirePageProps {
  onSelectTab?: (tab: ViewTab) => void;
}

const CAPABILITIES = [
  {
    icon: Cpu,
    title: "Market Data & SEC Pipelines",
    summary:
      "Direct EDGAR filing parsers, Form 4 / 13F trackers, real-time quote ingestion, and deterministic scoring engines built without mock fallbacks.",
  },
  {
    icon: Code2,
    title: "x402 Agent & Pay-Per-Call APIs",
    summary:
      "USDC-metered HTTP 402 endpoints on Base with verifiable receipts, machine-readable OpenAPI discovery, and zero-key developer onboarding.",
  },
  {
    icon: Gamepad2,
    title: "Interactive Financial Simulations",
    summary:
      "High-craft React, TypeScript, and Canvas market terminals, playable trading drills, and responsive dark-mode HUD interfaces.",
  },
];

export const BuildHirePage: React.FC<BuildHirePageProps> = ({ onSelectTab }) => {
  const handleInternalNav = (
    e: React.MouseEvent<HTMLAnchorElement>,
    tab: ViewTab
  ) => {
    if (!onSelectTab || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onSelectTab(tab);
  };

  return (
    <section
      data-testid="build-hire-page"
      className="max-w-4xl mx-auto px-4 sm:px-6 pt-8 pb-32 text-white font-sans"
    >
      <div className="sb-crystal-cut sb-crystal-cut--cyan p-6 sm:p-8 space-y-6">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-[0.18em] text-[#5efce8]">
            <ShieldCheck className="w-4 h-4 text-[#00f5d4]" aria-hidden="true" />
            <span>Build With Stock Bloc</span>
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-black tracking-tight text-white">
            Custom Financial Software, Data Pipelines &amp; Agent APIs.
          </h1>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
            Stock Bloc is built by founder Jumanne Carter (Jay West Philly). If you need a
            focused financial terminal, SEC filings workflow, x402 pay-per-call API, or
            interactive market simulation built with the same engineering standards powering
            this site, reach out directly by email.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <a
            href="mailto:Thestockbloc@gmail.com?subject=Build%20Inquiry%20%E2%80%94%20Stock%20Bloc"
            className="sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive sb-x-cta inline-flex items-center gap-2 px-5 text-xs sm:text-sm font-alien-hud font-bold tracking-wider text-white"
          >
            <Mail className="w-4 h-4 text-[#5efce8] shrink-0" aria-hidden="true" />
            <span>Email Thestockbloc@gmail.com</span>
            <ArrowRight className="w-4 h-4 text-[#5efce8] shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
        {CAPABILITIES.map((cap) => {
          const Icon = cap.icon;
          return (
            <article
              key={cap.title}
              className="sb-crystal-cut sb-crystal-cut--diamond p-5 space-y-2.5"
            >
              <Icon className="w-5 h-5 text-[#5efce8]" aria-hidden="true" />
              <h2 className="font-display text-sm font-extrabold tracking-wide text-white uppercase">
                {cap.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {cap.summary}
              </p>
            </article>
          );
        })}
      </div>

      <div className="sb-crystal-cut sb-crystal-cut--teal p-6 mt-6 space-y-4">
        <h2 className="font-display text-sm sm:text-base font-black uppercase tracking-[0.14em] text-[#5efce8]">
          Live Production Proof on Stock Bloc
        </h2>
        <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
          Inspect our live production systems directly before sending a brief:
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <a
            href="/developers"
            onClick={(e) => handleInternalNav(e, "developers")}
            className="sb-crystal-cut sb-crystal-cut--sapphire p-4 flex items-center justify-between gap-2 text-white hover:brightness-110 transition-all"
          >
            <div>
              <div className="font-display text-xs font-bold uppercase tracking-wider text-white">
                x402 Developer API
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                Live paid endpoints &amp; schemas
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
          </a>

          <a
            href="/the-arena"
            onClick={(e) => handleInternalNav(e, "the_arena")}
            className="sb-crystal-cut sb-crystal-cut--cyan p-4 flex items-center justify-between gap-2 text-white hover:brightness-110 transition-all"
          >
            <div>
              <div className="font-display text-xs font-bold uppercase tracking-wider text-white">
                The Arena
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                Interactive 90s market simulator
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#5efce8] shrink-0" aria-hidden="true" />
          </a>

          <a
            href="/benchmark"
            onClick={(e) => handleInternalNav(e, "benchmark")}
            className="sb-crystal-cut sb-crystal-cut--emerald p-4 flex items-center justify-between gap-2 text-white hover:brightness-110 transition-all"
          >
            <div>
              <div className="font-display text-xs font-bold uppercase tracking-wider text-white">
                Value Bench
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                Live scoring &amp; transparency audit
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>

      <p className="mt-6 text-xs text-slate-400 font-mono">
        Scope, timeline, and fit are discussed directly via email at{" "}
        <a
          href="mailto:Thestockbloc@gmail.com"
          className="text-[#5efce8] hover:underline"
        >
          Thestockbloc@gmail.com
        </a>
        . No third-party agency handoffs.
      </p>
    </section>
  );
};

export default BuildHirePage;
