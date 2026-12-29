import React, { useEffect, useState } from "react";
import { Starlink3DGlobe } from "../../components/Starlink3DGlobe";
import { GlobalInfrastructureMap } from "../../components/GlobalInfrastructureMap";
import { Orbit, Server, ArrowUpRight, FileJson } from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";
import { StockTicker, ViewTab } from "../../types";

interface SatelliteMapHubProps {
  onNavigateTab?: (tab: ViewTab) => void;
  onSelectStock?: (stock: StockTicker) => void;
}

interface StarlinkRadarSummary {
  operationalCount: number | null;
  totalInOrbitCount: number | null;
  latestLaunchDate: string | null;
}

export const SatelliteMapHub: React.FC<SatelliteMapHubProps> = ({
  onNavigateTab,
  onSelectStock,
}) => {
  const [activeMapMode, setActiveMapMode] = useState<"infrastructure" | "orbital">("infrastructure");
  const [satSummary, setSatSummary] = useState<StarlinkRadarSummary>({
    operationalCount: null,
    totalInOrbitCount: null,
    latestLaunchDate: null,
  });

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch("/api/space/starlink-status", {
          credentials: "same-origin",
        });
        if (!res.ok) return;
        const json = await res.json();
        if (!active) return;
        setSatSummary({
          operationalCount:
            typeof json?.operationalCount === "number" && json.operationalCount > 0
              ? json.operationalCount
              : null,
          totalInOrbitCount:
            typeof json?.totalInOrbit === "number" && json.totalInOrbit > 0
              ? json.totalInOrbit
              : null,
          latestLaunchDate:
            typeof json?.latestLaunchDate === "string" ? json.latestLaunchDate : null,
        });
      } catch {
        // Honest fallback: leave counts as null -> "—"
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex flex-col h-full bg-[#030712] text-white overflow-x-clip font-mono">
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        <div className="max-w-7xl mx-auto space-y-6">
          <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-cyan-950 pb-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/35 font-bold uppercase tracking-wider">
                  ● QUANT GEOLOCATION MATRIX
                </span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white font-orbitron">
                Physical Constraints &amp; Satellite Radar
              </h1>
              <p className="mt-2 text-xs sm:text-sm font-sans text-slate-300 max-w-3xl">
                Explore real-time data center megawatts, nuclear SMR baseload contracts, semiconductor fabs, and orbital Starlink satellite coverage.
              </p>
            </div>

            {/* MAP MODE SWITCHER */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#04141d] border border-[#00f5d4]/30 shrink-0">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setActiveMapMode("infrastructure");
                }}
                className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                  activeMapMode === "infrastructure"
                    ? "bg-[#00f5d4] text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                <span>Capital &amp; Grid Radar</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setActiveMapMode("orbital");
                }}
                className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                  activeMapMode === "orbital"
                    ? "bg-[#00f5d4] text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Orbit className="w-3.5 h-3.5" />
                <span>3D Starlink Globe</span>
              </button>
            </div>
          </header>

          {/* Compact Live CelesTrak Telemetry & Quick Actions Strip */}
          <section
            aria-label="Live orbital telemetry summary"
            className="rounded-2xl border border-[#00f5d4]/25 bg-[#04141d]/75 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="grid grid-cols-3 gap-4 tabular-nums">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Operational (+)
                </div>
                <div className="text-base sm:text-lg font-black text-[#00f5d4]">
                  {satSummary.operationalCount !== null
                    ? satSummary.operationalCount.toLocaleString()
                    : "—"}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Total In Orbit
                </div>
                <div className="text-base sm:text-lg font-black text-white">
                  {satSummary.totalInOrbitCount !== null
                    ? satSummary.totalInOrbitCount.toLocaleString()
                    : "—"}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Latest Launch
                </div>
                <div className="text-xs sm:text-sm font-bold text-slate-200 mt-1">
                  {satSummary.latestLaunchDate || "—"}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    onNavigateTab("dyson_swarm");
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#020810] border border-[#00f5d4]/40 hover:border-[#00f5d4] text-xs font-bold text-[#00f5d4] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Dyson Swarm Hub</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
              <a
                href="/api/v1/space/telemetry/sample"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#020810] border border-white/15 hover:border-[#00f5d4]/60 text-xs text-slate-200 hover:text-white inline-flex items-center gap-1.5"
              >
                <FileJson className="w-3.5 h-3.5 text-[#00f5d4]" />
                <span>Free Telemetry JSON</span>
              </a>
            </div>
          </section>

          <section className="w-full">
            {activeMapMode === "infrastructure" ? (
              <GlobalInfrastructureMap onSelectStock={onSelectStock} />
            ) : (
              <div className="w-full min-h-[620px] rounded-2xl overflow-hidden border border-[#00f5d4]/30">
                <Starlink3DGlobe />
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};

