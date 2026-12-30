import React from "react";
import { ArrowRight, Code2, Cpu, Mail, ShieldCheck, Sparkles, Terminal } from "lucide-react";
import type { ViewTab } from "../../types";

export interface BuildHirePageProps {
  onSelectTab?: (tab: ViewTab) => void;
}

const CAPABILITIES = [
  {
    icon: Terminal,
    title: "Market & SEC Intelligence Terminals",
    description:
      "Real-time watchlists, EDGAR filing parsers, institutional 13F tracking, and deterministic scoring pipelines built with full provenance.",
  },
  {
    icon: Cpu,
    title: "Agent-Ready APIs & x402 Metering",
    description:
      "Machine-readable endpoints, verifiable JSON receipts, OpenAPI/MCP discovery, and pay-per-call USDC settlement with zero subscriptions.",
  },
  {
    icon: Sparkles,
    title: "Interactive Web Apps & Training Arenas",
    description:
      "High-contrast responsive UI systems, mobile-first workflows, and interactive educational simulations built in TypeScript and React.",
  },
  {
    icon: ShieldCheck,
    title: "Hardened Full-Stack Shipping",
    description:
      "Clean authentication, automated test suites, strict validation, and production deployment engineered for real traffic.",
  },
] as const;

export const BuildHirePage: React.FC<BuildHirePageProps> = ({ onSelectTab }) => {
  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, tab: ViewTab) => {
    if (!onSelectTab || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onSelectTab(tab);
  };

  return (
    <div
      data-testid="build-hire-page"
      className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 pb-28 text-slate-100 space-y-8"
    >
      <section className="rounded-2xl border border-cyan-400/25 bg-[#061324]/85 p-6 sm:p-10 shadow-[0_18px_48px_rgba(1,8,18,0.68)] space-y-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-400/35 bg-cyan-500/10 text-[11px] font-mono uppercase tracking-[0.18em] text-cyan-200">
          <Code2 className="w-3.5 h-3.5 text-[#00f5d4]" />
          Build With Stock Bloc
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-black tracking-tight text-white">
          Commission custom financial terminals, SEC data tools, and agent APIs.
        </h1>

        <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
          Everything running on Stock Bloc — from live SEC filing intelligence and The Arena to
          verifiable x402 paid API endpoints and Value Bench — is engineered in-house. If you want
          similar software built for your product or research workflow, reach out directly.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <a
            href="mailto:Thestockbloc@gmail.com?subject=Build%20Inquiry%20%E2%80%94%20Stock%20Bloc"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#00f5d4]/60 bg-[#082235] hover:bg-[#0c3048] text-white font-mono text-xs font-bold uppercase tracking-[0.12em] transition-colors"
          >
            <Mail className="w-4 h-4 text-[#00f5d4]" />
            Email Thestockbloc@gmail.com
          </a>

          <a
            href="/developers"
            onClick={(e) => handleNav(e, "developers")}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-sky-400/35 bg-[#07192d] hover:bg-[#0b233e] text-sky-100 font-mono text-xs font-bold uppercase tracking-[0.1em] transition-colors"
          >
            Inspect Live APIs
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {CAPABILITIES.map(({ icon: Icon, title, description }) => (
          <div
            key={title}
            className="rounded-xl border border-cyan-300/20 bg-[#051020]/80 p-5 space-y-2.5"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg border border-cyan-400/30 bg-cyan-500/10 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-[#00f5d4]" />
              </div>
              <h2 className="font-display text-base font-bold text-white">{title}</h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{description}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-emerald-400/25 bg-[#051222]/85 p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-white">Live Work You Can Test Right Now</h2>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
          Explore production systems live on this site before reaching out:
        </p>
        <div className="flex flex-wrap gap-3">
          <a
            href="/the-arena"
            onClick={(e) => handleNav(e, "the_arena")}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-cyan-400/35 bg-[#071c30] hover:bg-[#0b2844] text-cyan-100 font-mono text-xs font-bold uppercase tracking-[0.08em] transition-colors"
          >
            The Arena
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
          <a
            href="/benchmark"
            onClick={(e) => handleNav(e, "benchmark")}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-emerald-400/35 bg-[#061f24] hover:bg-[#0a2d33] text-emerald-100 font-mono text-xs font-bold uppercase tracking-[0.08em] transition-colors"
          >
            Value Bench
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>
    </div>
  );
};

export default BuildHirePage;
