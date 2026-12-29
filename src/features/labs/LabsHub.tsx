import React, { useEffect, useState } from "react";
import {
  FlaskConical,
  Orbit,
  Globe,
  Target,
  Activity,
  FileText,
  Trophy,
  ArrowUpRight,
  Terminal,
  Copy,
  Check,
  Users,
  Cpu,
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

const AGENT_DISCOVERY_CURL = `curl -s "https://stockbloc.ai.studio/.well-known/x402" | jq '.labsExperimental'`;

interface LiveLabsPulse {
  operationalStarlink: number | null;
  forecastsCount: number | null;
  memosCount: number | null;
}

export const LabsHub: React.FC<LabsHubProps> = ({ onSelectTab }) => {
  const [pulse, setPulse] = useState<LiveLabsPulse>({
    operationalStarlink: null,
    forecastsCount: null,
    memosCount: null,
  });
  const [copiedCurl, setCopiedCurl] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [satRes, fcRes, rmRes] = await Promise.allSettled([
        fetch("/api/space/starlink-status", { credentials: "same-origin" }),
        fetch("/api/v1/intelligence/forecasts?limit=50", { credentials: "same-origin" }),
        fetch("/api/v1/intelligence/research?limit=50", { credentials: "same-origin" }),
      ]);
      if (!active) return;

      let operationalStarlink: number | null = null;
      if (satRes.status === "fulfilled" && satRes.value.ok) {
        try {
          const satJson = await satRes.value.json();
          if (typeof satJson?.operationalCount === "number" && satJson.operationalCount > 0) {
            operationalStarlink = satJson.operationalCount;
          }
        } catch {
          // ignore parse error
        }
      }

      let forecastsCount: number | null = null;
      if (fcRes.status === "fulfilled" && fcRes.value.ok) {
        try {
          const fcJson = await fcRes.value.json();
          const list = Array.isArray(fcJson)
            ? fcJson
            : Array.isArray(fcJson?.forecasts)
              ? fcJson.forecasts
              : null;
          if (list) forecastsCount = list.length;
        } catch {
          // ignore parse error
        }
      }

      let memosCount: number | null = null;
      if (rmRes.status === "fulfilled" && rmRes.value.ok) {
        try {
          const rmJson = await rmRes.value.json();
          const list = Array.isArray(rmJson)
            ? rmJson
            : Array.isArray(rmJson?.research)
              ? rmJson.research
              : null;
          if (list) memosCount = list.length;
        } catch {
          // ignore parse error
        }
      }

      if (
        active &&
        (operationalStarlink !== null || forecastsCount !== null || memosCount !== null)
      ) {
        setPulse({ operationalStarlink, forecastsCount, memosCount });
      }
    })();

    return () => {
      active = false;
    };
  }, []);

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

  const handleCopyDiscovery = () => {
    triggerHaptic("selection");
    navigator.clipboard?.writeText(AGENT_DISCOVERY_CURL).catch(() => {});
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 2000);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8 min-w-0 overflow-x-clip">
      <header className="border-b border-[#00f5d4]/20 pb-6 space-y-4 min-w-0">
        <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.16em] text-[#00f5d4]">
          <FlaskConical className="w-4 h-4 shrink-0" />
          <span>Stock Bloc Labs</span>
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-display font-black text-white tracking-tight break-words">
            Labs
          </h1>
          <p className="text-sm sm:text-base font-sans text-slate-300 max-w-2xl leading-relaxed break-words">
            {LABS_NOTE}
          </p>
        </div>

        {/* Live Telemetry Pulse Strip */}
        <div
          data-testid="labs-live-pulse"
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 font-mono tabular-nums"
        >
          <div className="rounded-xl border border-[#00f5d4]/25 bg-[#04141d]/75 px-4 py-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              CelesTrak Starlink Active
            </div>
            <div className="text-lg font-black text-[#00f5d4] mt-0.5">
              {pulse.operationalStarlink !== null
                ? pulse.operationalStarlink.toLocaleString()
                : "—"}
            </div>
            <div className="text-[10.5px] text-slate-400">Live SATCAT orbital poll</div>
          </div>

          <div className="rounded-xl border border-[#00f5d4]/25 bg-[#04141d]/75 px-4 py-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Live Brier Forecasts
            </div>
            <div className="text-lg font-black text-white mt-0.5">
              {pulse.forecastsCount !== null ? pulse.forecastsCount.toLocaleString() : "—"}
            </div>
            <div className="text-[10.5px] text-slate-400">Probabilistic target registry</div>
          </div>

          <div className="rounded-xl border border-[#00f5d4]/25 bg-[#04141d]/75 px-4 py-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Published Research Memos
            </div>
            <div className="text-lg font-black text-white mt-0.5">
              {pulse.memosCount !== null ? pulse.memosCount.toLocaleString() : "—"}
            </div>
            <div className="text-[10.5px] text-slate-400">Versioned theses &amp; catalysts</div>
          </div>
        </div>
      </header>

      {/* For Investors & For AI Agents Dual-Value Bar */}
      <section
        aria-label="How investors and AI agents use Stock Bloc Labs"
        className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0"
      >
        <div className="rounded-2xl border border-[#00f5d4]/25 bg-[#04141d]/75 p-5 space-y-3 min-w-0">
          <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
            <Users className="w-4 h-4 shrink-0" />
            <span>For Investors &amp; Analysts</span>
          </div>
          <p className="text-xs sm:text-sm font-sans text-slate-200 leading-relaxed">
            Track physical AI bottlenecks—orbital launch cadence, Starlink shells, and grid power—click directly into public equity dossiers, test custom allocations, and explore probability calibration.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href="/benchmark"
              onClick={(e) => handleCardClick(e, "benchmark")}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#00f5d4]/40 bg-[#020810] hover:border-[#00f5d4] text-xs font-mono font-bold text-[#00f5d4] inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Value Bench (AI Benchmark)</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
            <a
              href="/the-arena"
              onClick={(e) => handleCardClick(e, "the_arena")}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-white/15 bg-[#020810] hover:border-[#00f5d4]/60 text-xs font-mono text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <span>The Arena (Simulation)</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <div className="rounded-2xl border border-[#00f5d4]/25 bg-[#04141d]/75 p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
              <Cpu className="w-4 h-4 shrink-0" />
              <span>For Autonomous AI Agents</span>
            </div>
            <button
              type="button"
              data-testid="labs-copy-discovery-btn"
              onClick={handleCopyDiscovery}
              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-white/15 bg-[#020810] text-[11px] font-mono text-slate-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedCurl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedCurl ? "Copied" : "Copy curl"}</span>
            </button>
          </div>
          <p className="text-xs sm:text-sm font-sans text-slate-200 leading-relaxed">
            Every priced Labs endpoint settles per call via x402 USDC on Base with signed Ed25519 receipts—no accounts or API keys. Inspect free JSON samples first:
          </p>
          <pre className="p-2.5 rounded-xl bg-[#020810] border border-[#00f5d4]/20 text-[11px] font-mono text-cyan-200 overflow-x-auto">
            {AGENT_DISCOVERY_CURL}
          </pre>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
            <a
              href="/developers"
              onClick={(e) => handleCardClick(e, "developers")}
              className="text-[#00f5d4] hover:underline inline-flex items-center gap-1"
            >
              <Terminal className="w-3 h-3" />
              <span>Full x402 &amp; MCP Portal</span>
            </a>
            <a
              href="/api/v1/space/telemetry/sample"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-300 hover:text-[#00f5d4] hover:underline"
            >
              Space Telemetry Sample
            </a>
            <a
              href="/api/v1/intelligence/forecasts/sample"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-300 hover:text-[#00f5d4] hover:underline"
            >
              Forecasts Sample
            </a>
          </div>
        </div>
      </section>

      <section aria-label="Experimental modules" className="min-w-0">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {LABS_MODULES.map((mod) => {
            const Icon = MODULE_ICONS[mod.id] || FlaskConical;
            return (
              <a
                key={mod.id}
                href={mod.path}
                onClick={(e) => handleCardClick(e, mod.tab)}
                className="sb-terminal-card sb-terminal-card-interactive sb-accent-teal group block p-5 space-y-3 min-w-0"
              >
                <div className="flex items-start justify-between gap-3 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 bg-[#020810] border border-[#00f5d4]/35 flex items-center justify-center text-[#00f5d4] shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-mono uppercase tracking-wider text-cyan-300/80 break-words">
                        {mod.category}
                      </span>
                      <h2 className="text-base font-sans font-bold text-white group-hover:text-[#00f5d4] transition-colors break-words">
                        {mod.title}
                      </h2>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#00f5d4] shrink-0 mt-1 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>

                <p className="text-xs sm:text-sm font-sans text-slate-300 leading-relaxed break-words">
                  {mod.description}
                </p>

                <div className="pt-2 border-t border-[#00f5d4]/15 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-[#00f5d4] break-words">{mod.path}</span>
                  {mod.apiEndpoint && (
                    <span className="text-slate-400 break-words">
                      <span className="break-all">{mod.apiEndpoint}</span>
                      {mod.apiPriceNote ? (
                        <span className="whitespace-nowrap">{` · ${mod.apiPriceNote}`}</span>
                      ) : null}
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
