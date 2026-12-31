import React, { useState } from "react";
import {
  ArrowRight,
  Bot,
  Globe,
  Layers,
  Mail,
  Send,
  Terminal,
  Wrench,
} from "lucide-react";
import type { ViewTab } from "../../types";
import { TAB_TO_ROUTE } from "../../app/router";
import { CrystalFacetsOverlay } from "../../components/ui/CrystalSlab";
import { triggerHaptic } from "../../utils/haptics";

export interface BuildHirePageProps {
  onSelectTab?: (tab: ViewTab) => void;
}

const CONTACT_EMAIL = "thestockbloc@gmail.com";

const SERVICE_SLABS = [
  {
    id: "websites",
    icon: Globe,
    tone: "cyan" as const,
    title: "Business Websites & Web Apps",
    description:
      "Fast, mobile-ready websites and interactive web applications built to load cleanly on phones and desktops.",
  },
  {
    id: "assistants",
    icon: Bot,
    tone: "teal" as const,
    title: "AI Assistants & Workflows",
    description:
      "Practical AI tools, customer intake helpers, and internal workflows tailored to real day-to-day operations.",
  },
  {
    id: "lead-tools",
    icon: Wrench,
    tone: "emerald" as const,
    title: "Lead Capture & Local Tools",
    description:
      "Quote calculators, booking flows, inquiry routing, and custom utilities designed for local service businesses.",
  },
  {
    id: "data-apis",
    icon: Terminal,
    tone: "diamond" as const,
    title: "Data Dashboards & Agent APIs",
    description:
      "Structured dashboards, public data integrations, and clean machine-readable API or MCP endpoints.",
  },
] as const;

const LIVE_WORK_LINKS: Array<{
  id: string;
  label: string;
  detail: string;
  tab: ViewTab;
}> = [
  {
    id: "watchlist",
    label: "Live Market Watchlist",
    detail: "Real-time equity tracking, sparklines, and ticker dossiers.",
    tab: "watchlist",
  },
  {
    id: "arena",
    label: "The Arena Simulation",
    detail: "90-second interactive paper trading simulation with replay scoring.",
    tab: "the_arena",
  },
  {
    id: "benchmark",
    label: "Value Bench",
    detail: "Public AI financial reasoning benchmark with verifiable score receipts.",
    tab: "benchmark",
  },
  {
    id: "developers",
    label: "Developers & x402 API",
    detail: "Pay-per-call HTTP and MCP data endpoints settled on Base.",
    tab: "developers",
  },
];

const isPlainLeftClick = (e: React.MouseEvent<HTMLAnchorElement>) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

export const BuildHirePage: React.FC<BuildHirePageProps> = ({ onSelectTab }) => {
  const [name, setName] = useState("");
  const [business, setBusiness] = useState("");
  const [projectType, setProjectType] = useState("Business Website or Web App");
  const [details, setDetails] = useState("");
  const [preparedMailto, setPreparedMailto] = useState<string | null>(null);

  const buildMailtoHref = () => {
    const subject = encodeURIComponent(
      `[Build with Stock Bloc] ${projectType}${business.trim() ? ` — ${business.trim()}` : ""}`
    );
    const bodyLines = [
      `Name: ${name.trim() || "(not provided)"}`,
      `Business / Project: ${business.trim() || "(not provided)"}`,
      `Need: ${projectType}`,
      "",
      "Project details:",
      details.trim() || "(describe what you want to build)",
    ];
    return `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${encodeURIComponent(bodyLines.join("\n"))}`;
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    triggerHaptic("selection");
    const href = buildMailtoHref();
    setPreparedMailto(href);
    window.location.href = href;
  };

  const handleNavigate = (e: React.MouseEvent<HTMLAnchorElement>, tab: ViewTab) => {
    if (!onSelectTab || !isPlainLeftClick(e)) return;
    e.preventDefault();
    triggerHaptic("selection");
    onSelectTab(tab);
  };

  return (
    <div
      data-testid="build-hire-page"
      className="w-full max-w-5xl mx-auto px-3 sm:px-6 py-6 sm:py-10 pb-36 space-y-8 min-w-0"
    >
      {/* Hero Crystal Slab */}
      <section className="sb-arena-crystal-panel relative p-5 sm:p-8 space-y-5 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span className="sb-crystal-cut inline-flex items-center gap-1.5 px-3 py-1 bg-cyan-500/15 border border-cyan-400/40 text-[11px] font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
            <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Build with Stock Bloc</span>
          </span>
          <span className="sb-crystal-cut inline-flex items-center gap-1.5 px-3 py-1 bg-teal-500/12 border border-teal-400/35 text-[11px] font-mono text-teal-200">
            <span>/build</span>
          </span>
        </div>

        <div className="space-y-3 max-w-3xl">
          <h1 className="text-2xl sm:text-4xl font-display font-black tracking-tight text-white leading-tight">
            Hire Stock Bloc to build it.
          </h1>
          <p className="text-sm sm:text-base font-sans text-slate-200 leading-relaxed">
            Websites, AI assistants, and lead tools for local businesses, built fast by Jay, the
            builder behind Stock Bloc. Tell me what you need and we can scope it directly over
            email.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <a
            href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Build inquiry — Stock Bloc")}`}
            data-testid="build-direct-mailto"
            onClick={() => triggerHaptic("selection")}
            className="sb-crystal-cut min-h-[48px] px-5 py-3 bg-cyan-400/20 hover:bg-cyan-400/30 border border-cyan-300/65 text-white font-mono font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-all"
          >
            <Mail className="w-4 h-4 text-[#00f5d4] shrink-0" aria-hidden="true" />
            <span>Email {CONTACT_EMAIL}</span>
          </a>
          <a
            href="#build-inquiry-form"
            className="sb-crystal-cut min-h-[48px] px-5 py-3 bg-[#030f18]/90 hover:bg-cyan-950/60 border border-cyan-400/35 hover:border-cyan-300 text-cyan-200 hover:text-white font-mono font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-all"
          >
            <span>Send Project Scope</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* What Can Be Built — Crystal Service Slabs */}
      <section aria-labelledby="build-services-heading" className="space-y-4">
        <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.18em] text-[#00f5d4]">
          <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
          <h2 id="build-services-heading">What Jay Builds</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {SERVICE_SLABS.map((service) => {
            const Icon = service.icon;
            return (
              <article
                key={service.id}
                className={`sb-crystal-slab sb-crystal-slab--${service.tone} relative p-5 space-y-2.5 overflow-hidden`}
              >
                <CrystalFacetsOverlay />
                <div className="relative z-10 flex items-center gap-2.5">
                  <div className="sb-crystal-cut w-9 h-9 bg-[#03101d]/90 border border-cyan-400/40 flex items-center justify-center text-[#00f5d4] shrink-0">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-display font-bold text-white leading-snug">
                    {service.title}
                  </h3>
                </div>
                <p className="relative z-10 text-xs sm:text-sm font-sans text-slate-200 leading-relaxed">
                  {service.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Live Work You Can Inspect Right Now */}
      <section aria-labelledby="build-live-work-heading" className="space-y-4">
        <div className="space-y-1">
          <h2
            id="build-live-work-heading"
            className="text-xs font-mono font-bold uppercase tracking-[0.18em] text-[#00f5d4]"
          >
            Live Work Inside Stock Bloc
          </h2>
          <p className="text-xs sm:text-sm font-sans text-slate-300">
            Inspect working production features running live on this site right now.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {LIVE_WORK_LINKS.map((item) => (
            <a
              key={item.id}
              href={TAB_TO_ROUTE[item.tab]}
              onClick={(e) => handleNavigate(e, item.tab)}
              className="sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive group relative p-4 flex items-center justify-between gap-3 overflow-hidden"
            >
              <CrystalFacetsOverlay />
              <div className="relative z-10 min-w-0 space-y-1">
                <div className="text-sm font-mono font-bold text-white group-hover:text-[#00f5d4] transition-colors">
                  {item.label}
                </div>
                <p className="text-xs font-sans text-slate-300 leading-relaxed">
                  {item.detail}
                </p>
              </div>
              <ArrowRight
                className="relative z-10 w-4 h-4 text-cyan-300 group-hover:translate-x-0.5 transition-transform shrink-0"
                aria-hidden="true"
              />
            </a>
          ))}
        </div>
      </section>

      {/* Direct Email Inquiry Form */}
      <section
        id="build-inquiry-form"
        aria-labelledby="build-form-heading"
        className="sb-arena-crystal-panel p-5 sm:p-7 space-y-5"
      >
        <div className="space-y-1">
          <h2
            id="build-form-heading"
            className="text-lg sm:text-xl font-display font-black text-white"
          >
            Start a Project Inquiry
          </h2>
          <p className="text-xs sm:text-sm font-sans text-slate-300">
            Fill out the brief below to open a pre-filled email directly to{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="text-[#00f5d4] underline underline-offset-2 hover:text-white font-mono"
            >
              {CONTACT_EMAIL}
            </a>
            .
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-200">
                Your Name
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="sb-crystal-cut w-full min-h-[44px] px-3.5 py-2 bg-[#030f18]/90 border border-cyan-400/30 text-sm font-sans text-white placeholder-slate-400 focus:outline-none focus:border-[#00f5d4]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-200">
                Business or Project
              </span>
              <input
                type="text"
                value={business}
                onChange={(e) => setBusiness(e.target.value)}
                placeholder="Business name or idea"
                className="sb-crystal-cut w-full min-h-[44px] px-3.5 py-2 bg-[#030f18]/90 border border-cyan-400/30 text-sm font-sans text-white placeholder-slate-400 focus:outline-none focus:border-[#00f5d4]"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-200">
              What You Need
            </span>
            <select
              value={projectType}
              onChange={(e) => setProjectType(e.target.value)}
              className="sb-crystal-cut w-full min-h-[44px] px-3.5 py-2 bg-[#030f18]/90 border border-cyan-400/30 text-sm font-sans text-white focus:outline-none focus:border-[#00f5d4]"
            >
              <option value="Business Website or Web App">Business Website or Web App</option>
              <option value="AI Assistant or Workflow">AI Assistant or Workflow</option>
              <option value="Lead Capture or Local Business Tool">
                Lead Capture or Local Business Tool
              </option>
              <option value="Data Dashboard or Agent API">Data Dashboard or Agent API</option>
              <option value="Other Custom Build">Other Custom Build</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-200">
              Project Summary
            </span>
            <textarea
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share what you want to build, your goals, and any links to existing pages or tools."
              className="sb-crystal-cut w-full px-3.5 py-2.5 bg-[#030f18]/90 border border-cyan-400/30 text-sm font-sans text-white placeholder-slate-400 focus:outline-none focus:border-[#00f5d4]"
            />
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              className="sb-crystal-cut min-h-[48px] px-6 py-3 bg-cyan-400/20 hover:bg-cyan-400/30 border border-cyan-300/65 text-white font-mono font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-all"
            >
              <Send className="w-4 h-4 text-[#00f5d4]" aria-hidden="true" />
              <span>Open Email Draft</span>
            </button>

            {preparedMailto && (
              <a
                href={preparedMailto}
                className="text-xs font-mono text-[#00f5d4] underline underline-offset-2 hover:text-white"
              >
                Click here if your mail client did not open
              </a>
            )}
          </div>
        </form>
      </section>
    </div>
  );
};

export default BuildHirePage;
