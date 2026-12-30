import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Code2,
  Cpu,
  Database,
  ExternalLink,
  Layers,
  Mail,
  Send,
  Terminal,
} from "lucide-react";
import type { ViewTab } from "../../types";
import { TAB_TO_ROUTE } from "../../app/router";
import { CrystalFacetsOverlay } from "../../components/ui/CrystalSlab";

export interface BuildHirePageProps {
  onSelectTab?: (tab: ViewTab) => void;
}

const CONTACT_EMAIL = "thestockbloc@gmail.com";

interface ServiceItem {
  id: string;
  title: string;
  description: string;
  tone: "cyan" | "emerald" | "teal" | "sapphire";
  icon: React.ElementType;
}

const SERVICES: ServiceItem[] = [
  {
    id: "web-apps",
    title: "Web Apps & Interactive Terminals",
    description:
      "React, TypeScript, and Vite interfaces engineered for fast charting, structured data exploration, and mobile-to-desktop responsiveness.",
    tone: "cyan",
    icon: Layers,
  },
  {
    id: "data-pipelines",
    title: "Market Data & SEC Filing Pipelines",
    description:
      "Structured EDGAR ingestion, Form 13F / Form 4 parsing, real-time quote relays, and transparent data freshness tracking.",
    tone: "emerald",
    icon: Database,
  },
  {
    id: "simulations",
    title: "Simulations & Interactive Engines",
    description:
      "Deterministic browser simulations, scoring engines, replayable telemetry charts, and custom visual systems built in SVG and Canvas.",
    tone: "teal",
    icon: Cpu,
  },
  {
    id: "api-agents",
    title: "API Endpoints & Agent Integrations",
    description:
      "Machine-readable endpoints, verifiable receipts, x402 pay-per-request flows, and clean developer documentation.",
    tone: "sapphire",
    icon: Terminal,
  },
];

interface LiveWorkItem {
  id: string;
  title: string;
  subtitle: string;
  tab: ViewTab;
  href: string;
  tone: "emerald" | "cyan" | "sapphire" | "teal";
}

const LIVE_WORK: LiveWorkItem[] = [
  {
    id: "watchlist",
    title: "Stock Bloc Watchlist",
    subtitle: "Live market grid, SB Scores, laser sparklines, and Ticker Dossiers.",
    tab: "watchlist",
    href: TAB_TO_ROUTE.watchlist,
    tone: "emerald",
  },
  {
    id: "arena",
    title: "The Arena",
    subtitle: "Paper-trading simulation engine with verifiable runs and leaderboard.",
    tab: "the_arena",
    href: TAB_TO_ROUTE.the_arena,
    tone: "cyan",
  },
  {
    id: "developers",
    title: "Developer & x402 API Portal",
    subtitle: "Live programmatic market, filing, and receipt attestation endpoints.",
    tab: "developers",
    href: TAB_TO_ROUTE.developers,
    tone: "sapphire",
  },
  {
    id: "benchmark",
    title: "Stock Bloc Benchmark",
    subtitle: "Deterministic scoring harness and verifiable evaluation ledger.",
    tab: "benchmark",
    href: TAB_TO_ROUTE.benchmark,
    tone: "teal",
  },
];

export const BuildHirePage: React.FC<BuildHirePageProps> = ({ onSelectTab }) => {
  const [senderName, setSenderName] = useState("");
  const [senderEmail, setSenderEmail] = useState("");
  const [projectScope, setProjectScope] = useState("Web App / Terminal");
  const [projectNotes, setProjectNotes] = useState("");
  const [submittedNotice, setSubmittedNotice] = useState(false);

  const mailtoHref = useMemo(() => {
    const subjectParts = ["Build Inquiry", projectScope.trim() || "Stock Bloc"];
    if (senderName.trim()) {
      subjectParts.push(`(${senderName.trim()})`);
    }
    const subject = subjectParts.join(" — ");
    const bodyLines = [
      "Hi Jay,",
      "",
      `Name: ${senderName.trim() || "(not provided)"}`,
      `Reply Email: ${senderEmail.trim() || "(not provided)"}`,
      `Scope: ${projectScope.trim() || "General build inquiry"}`,
      "",
      "Project Details:",
      projectNotes.trim() || "(Describe what you want to build here.)",
    ];
    return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(bodyLines.join("\n"))}`;
  }, [senderName, senderEmail, projectScope, projectNotes]);

  const directMailtoHref = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
    "Build with Stock Bloc — Project Inquiry"
  )}`;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmittedNotice(true);
    if (typeof window !== "undefined") {
      window.location.href = mailtoHref;
    }
  };

  return (
    <div
      data-testid="build-hire-page"
      className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-6 pb-10"
    >
      {/* Hero Crystal Slab */}
      <section className="sb-arena-crystal-panel sb-accent-teal relative p-5 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="sb-crystal-gem-pill inline-flex items-center px-3 bg-[#052334]/95 text-[10.5px] font-mono font-bold uppercase tracking-[0.16em] text-[#5efce8]">
            Stock Bloc Engineering
          </span>
          <span className="text-xs font-mono text-cyan-200/80">
            /build · Direct inquiry
          </span>
        </div>

        <div className="space-y-3 max-w-3xl">
          <h1 className="text-2xl sm:text-4xl font-display font-black tracking-tight text-white leading-tight">
            Build with Stock Bloc
          </h1>
          <p className="text-sm sm:text-base font-sans text-cyan-50/85 leading-relaxed">
            Custom web applications, market data pipelines, interactive simulations, and
            developer tooling built with the same engineering stack powering Stock Bloc.
            Send a direct note with your project scope and goals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <a
            href={directMailtoHref}
            data-testid="build-direct-mailto-cta"
            data-crystal-tone="cyan"
            className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[48px] px-5 py-2.5 inline-flex items-center justify-center gap-2 text-xs font-mono font-extrabold uppercase tracking-wider text-white"
          >
            <CrystalFacetsOverlay />
            <Mail className="w-4 h-4 text-[#5efce8]" aria-hidden="true" />
            <span>Email {CONTACT_EMAIL}</span>
          </a>

          <a
            href="#build-inquiry-form"
            data-crystal-tone="diamond"
            className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive min-h-[48px] px-5 py-2.5 inline-flex items-center justify-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-white"
          >
            <CrystalFacetsOverlay />
            <Code2 className="w-4 h-4 text-cyan-200" aria-hidden="true" />
            <span>Draft Inquiry</span>
          </a>
        </div>
      </section>

      {/* Capabilities / Service Crystal Slabs */}
      <section aria-labelledby="build-services-heading" className="space-y-4">
        <div className="flex items-baseline justify-between gap-3 flex-wrap px-1">
          <h2
            id="build-services-heading"
            className="text-base sm:text-lg font-display font-bold uppercase tracking-wider text-white"
          >
            What We Build
          </h2>
          <span className="text-xs font-mono text-cyan-200/75">
            Direct technical collaboration
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SERVICES.map((service) => {
            const Icon = service.icon;
            return (
              <article
                key={service.id}
                data-testid={`build-service-${service.id}`}
                className={`sb-crystal-cut sb-crystal-cut--${service.tone} p-5 space-y-2.5`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center justify-center w-9 h-9 border border-[#88eeff]/35 bg-[#051a2a]/90 text-[#5efce8] shrink-0">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <h3 className="text-sm sm:text-base font-display font-bold text-white leading-snug">
                    {service.title}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm font-sans text-cyan-50/80 leading-relaxed">
                  {service.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Live Work Links (Inspectable Directly on Stock Bloc) */}
      <section
        aria-labelledby="build-live-work-heading"
        className="sb-arena-crystal-panel sb-accent-teal p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1">
          <h2
            id="build-live-work-heading"
            className="text-base sm:text-lg font-display font-bold uppercase tracking-wider text-white"
          >
            Live Work on Stock Bloc
          </h2>
          <p className="text-xs sm:text-sm font-sans text-cyan-100/80">
            Inspect running production systems directly inside this platform.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {LIVE_WORK.map((work) => (
            <a
              key={work.id}
              href={work.href}
              data-testid={`build-live-work-${work.id}`}
              onClick={(e) => {
                if (onSelectTab && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
                  e.preventDefault();
                  onSelectTab(work.tab);
                }
              }}
              className={`sb-crystal-cut sb-crystal-cut--${work.tone} group p-4 flex items-center justify-between gap-3 transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]`}
            >
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-display font-bold text-white group-hover:text-[#5efce8] transition-colors">
                  {work.title}
                </div>
                <p className="text-xs font-sans text-cyan-100/75 leading-snug">
                  {work.subtitle}
                </p>
              </div>
              <ArrowRight
                className="w-4 h-4 text-[#5efce8] shrink-0 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </a>
          ))}
        </div>
      </section>

      {/* Hire Inquiry Crystal Form (mailto preserved) */}
      <section
        id="build-inquiry-form"
        aria-labelledby="build-form-heading"
        className="sb-arena-crystal-panel sb-accent-teal p-5 sm:p-7 space-y-5 scroll-mt-28"
      >
        <div className="space-y-1">
          <h2
            id="build-form-heading"
            className="text-base sm:text-lg font-display font-bold uppercase tracking-wider text-white"
          >
            Start a Conversation
          </h2>
          <p className="text-xs sm:text-sm font-sans text-cyan-100/80">
            Fill out the brief below to open a pre-addressed email to{" "}
            <a
              href={directMailtoHref}
              className="text-[#5efce8] underline underline-offset-4 hover:text-white"
            >
              {CONTACT_EMAIL}
            </a>{" "}
            in your mail client.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-100/85">
                Your Name
              </span>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Jane Doe"
                className="w-full min-h-[48px] px-3.5 py-2.5 bg-[#04111f]/90 border border-[#88eeff]/30 text-sm text-white placeholder:text-cyan-200/40 focus:outline-none focus:border-[#00f5d4]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-100/85">
                Your Email
              </span>
              <input
                type="email"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full min-h-[48px] px-3.5 py-2.5 bg-[#04111f]/90 border border-[#88eeff]/30 text-sm text-white placeholder:text-cyan-200/40 focus:outline-none focus:border-[#00f5d4]"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-100/85">
              Project Area
            </span>
            <select
              value={projectScope}
              onChange={(e) => setProjectScope(e.target.value)}
              className="w-full min-h-[48px] px-3.5 py-2.5 bg-[#04111f]/95 border border-[#88eeff]/30 text-sm text-white focus:outline-none focus:border-[#00f5d4]"
            >
              <option value="Web App / Terminal">Web App / Terminal</option>
              <option value="Market Data / SEC Pipeline">Market Data / SEC Pipeline</option>
              <option value="Interactive Simulation / Engine">
                Interactive Simulation / Engine
              </option>
              <option value="API / Agent Integration">API / Agent Integration</option>
              <option value="Other Technical Build">Other Technical Build</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-100/85">
              What Are You Building?
            </span>
            <textarea
              rows={4}
              value={projectNotes}
              onChange={(e) => setProjectNotes(e.target.value)}
              placeholder="Share key goals, target users, data sources, or links to existing specs..."
              className="w-full px-3.5 py-2.5 bg-[#04111f]/90 border border-[#88eeff]/30 text-sm text-white placeholder:text-cyan-200/40 focus:outline-none focus:border-[#00f5d4]"
            />
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              data-testid="build-inquiry-submit-btn"
              data-crystal-tone="emerald"
              className="sb-hologlass-btn sb-hologlass-btn--green sb-crystal-slab sb-crystal-slab--emerald sb-crystal-slab--interactive min-h-[48px] px-5 py-2.5 inline-flex items-center justify-center gap-2 text-xs font-mono font-extrabold uppercase tracking-wider text-white cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <Send className="w-4 h-4 text-emerald-200" aria-hidden="true" />
              <span>Open Email Draft</span>
            </button>

            <a
              href={mailtoHref}
              data-testid="build-inquiry-mailto-link"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[#5efce8] hover:text-white underline underline-offset-4"
            >
              <span>Direct mailto link</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          {submittedNotice && (
            <div
              role="status"
              className="sb-crystal-cut sb-crystal-cut--cyan px-4 py-3 text-xs font-sans text-cyan-100"
            >
              Your email draft for <strong>{CONTACT_EMAIL}</strong> has been prepared. If
              your mail app did not open automatically, use the direct mailto link above.
            </div>
          )}
        </form>
      </section>
    </div>
  );
};

export default BuildHirePage;
