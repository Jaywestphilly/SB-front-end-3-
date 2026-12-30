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
import { CrystalFacetsOverlay } from "../../components/ui/CrystalSlab";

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
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-6 min-w-0 overflow-x-clip">
      <header className="sb-arena-crystal-panel sb-accent-teal p-5 sm:p-6 space-y-4 min-w-0">
        <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.16em] text-[#5efce8]">
          <FlaskConical className="w-4 h-4 shrink-0" />
          <span>Stock Bloc Labs</span>
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-display font-black text-white tracking-tight break-words">
            Labs
          </h1>
          <p className="text-sm sm:text-base font-sans text-cyan-50/85 max-w-2xl leading-relaxed break-words">
            {LABS_NOTE}
          </p>
        </div>

        {/* Live Telemetry Pulse Strip */}
        <div
          data-testid="labs-live-pulse"
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 font-mono tabular-nums"
        >
          <div className="sb-crystal-cut sb-crystal-cut--cyan px-4 py-3">
            <div className="text-[10px] uppercase tracking-wider text-cyan-200/75">
              CelesTrak Starlink Active
            </div>
            <div className="text-lg font-black text-[#5efce8] mt-0.5">
              {pulse.operationalStarlink !== null
                ? pulse.operationalStarlink.toLocaleString()
                : "—"}
            </div>
            <div className="text-[10.5px] text-cyan-100/70">Live SATCAT orbital poll</div>
          </div>

          <div className="sb-crystal-cut sb-crystal-cut--emerald px-4 py-3">
            <div className="text-[10px] uppercase tracking-wider text-cyan-200/75">
              Live Brier Forecasts
            </div>
            <div className="text-lg font-black text-white mt-0.5">
              {pulse.forecastsCount !== null ? pulse.forecastsCount.toLocaleString() : "—"}
            </div>
            <div className="text-[10.5px] text-cyan-100/70">Probabilistic target registry</div>
          </div>

          <div className="sb-crystal-cut sb-crystal-cut--sapphire px-4 py-3">
            <div className="text-[10px] uppercase tracking-wider text-cyan-200/75">
              Published Research Memos
            </div>
            <div className="text-lg font-black text-white mt-0.5">
              {pulse.memosCount !== null ? pulse.memosCount.toLocaleString() : "—"}
            </div>
            <div className="text-[10.5px] text-cyan-100/70">Versioned theses &amp; catalysts</div>
          </div>
        </div>
      </header>

      {/* For Investors & For AI Agents Dual-Value Bar */}
      <section
        aria-label="How investors and AI agents use Stock Bloc Labs"
        className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0"
      >
        <div className="sb-crystal-cut sb-crystal-cut--emerald p-5 space-y-3 min-w-0">
          <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#5efce8]">
            <Users className="w-4 h-4 shrink-0" />
            <span>For Investors &amp; Analysts</span>
          </div>
          <p className="text-xs sm:text-sm font-sans text-cyan-50/85 leading-relaxed">
            Track physical AI bottlenecks—orbital launch cadence, Starlink shells, and grid power—click directly into public equity dossiers, test custom allocations, and explore probability calibration.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href="/benchmark"
              onClick={(e) => handleCardClick(e, "benchmark")}
              className="sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[48px] px-4 py-2 text-xs font-mono font-bold text-white inline-flex items-center gap-1.5"
            >
              <CrystalFacetsOverlay />
              <span>Value Bench (AI Benchmark)</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#5efce8]" />
            </a>
            <a
              href="/the-arena"
              onClick={(e) => handleCardClick(e, "the_arena")}
              className="sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive min-h-[48px] px-4 py-2 text-xs font-mono font-bold text-white inline-flex items-center gap-1.5"
            >
              <CrystalFacetsOverlay />
              <span>The Arena (Simulation)</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-cyan-200" />
            </a>
          </div>
        </div>

        <div className="sb-crystal-cut sb-crystal-cut--sapphire p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#5efce8]">
              <Cpu className="w-4 h-4 shrink-0" />
              <span>For Autonomous AI Agents</span>
            </div>
            <button
              type="button"
              data-testid="labs-copy-discovery-btn"
              onClick={handleCopyDiscovery}
              className="sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive min-h-[38px] px-3 py-1 text-[11px] font-mono font-bold text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              {copiedCurl ? <Check className="w-3 h-3 text-[#00ff9d]" /> : <Copy className="w-3 h-3 text-[#5efce8]" />}
              <span>{copiedCurl ? "Copied" : "Copy curl"}</span>
            </button>
          </div>
          <p className="text-xs sm:text-sm font-sans text-cyan-50/85 leading-relaxed">
            Every priced Labs endpoint settles per call via x402 USDC on Base with signed Ed25519 receipts—no accounts or API keys. Inspect free JSON samples first:
          </p>
          <pre className="p-2.5 bg-[#030d19]/90 border border-[#88eeff]/25 text-[11px] font-mono text-cyan-100 overflow-x-auto">
            {AGENT_DISCOVERY_CURL}
          </pre>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
            <a
              href="/developers"
              onClick={(e) => handleCardClick(e, "developers")}
              className="text-[#5efce8] hover:underline inline-flex items-center gap-1"
            >
              <Terminal className="w-3 h-3" />
              <span>Full x402 &amp; MCP Portal</span>
            </a>
            <a
              href="/api/v1/space/telemetry/sample"
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-100/85 hover:text-[#5efce8] hover:underline"
            >
              Space Telemetry Sample
            </a>
            <a
              href="/api/v1/intelligence/forecasts/sample"
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-100/85 hover:text-[#5efce8] hover:underline"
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
                className="sb-crystal-cut sb-crystal-cut--cyan sb-terminal-card sb-terminal-card-interactive sb-accent-teal group block p-5 space-y-3 min-w-0 transition-transform hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between gap-3 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 bg-[#041726]/95 border border-[#88eeff]/35 flex items-center justify-center text-[#5efce8] shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-mono uppercase tracking-wider text-cyan-200/80 break-words">
                        {mod.category}
                      </span>
                      <h2 className="text-base font-display font-bold text-white group-hover:text-[#5efce8] transition-colors break-words">
                        {mod.title}
                      </h2>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-cyan-200/70 group-hover:text-[#5efce8] shrink-0 mt-1 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>

                <p className="text-xs sm:text-sm font-sans text-cyan-50/80 leading-relaxed break-words">
                  {mod.description}
                </p>

                <div className="pt-2 border-t border-[#88eeff]/20 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-[#5efce8] break-words">{mod.path}</span>
                  {mod.apiEndpoint && (
                    <span className="text-cyan-100/75 break-words">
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
