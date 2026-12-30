import React, { useEffect, useState } from "react";
import { Starlink3DGlobe } from "../../components/Starlink3DGlobe";
import { GlobalInfrastructureMap } from "../../components/GlobalInfrastructureMap";
import { Orbit, Server, ArrowUpRight, FileJson } from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";
import { StockTicker, ViewTab } from "../../types";
import { CrystalFacetsOverlay } from "../../components/ui/CrystalSlab";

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
    <div className="flex flex-col h-full bg-transparent text-white overflow-x-clip font-mono">
      <div className="flex-1 p-3 sm:p-6">
        <div className="max-w-7xl mx-auto space-y-5">
          <header className="sb-arena-crystal-panel sb-accent-teal p-5 sm:p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="sb-crystal-gem-pill inline-flex items-center px-3 bg-[#052334]/95 text-[10px] text-[#5efce8] font-bold uppercase tracking-wider">
                  QUANT GEOLOCATION MATRIX
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white font-display">
                Physical Constraints &amp; Satellite Radar
              </h1>
              <p className="text-xs sm:text-sm font-sans text-cyan-50/80 max-w-3xl">
                Explore real-time data center megawatts, nuclear SMR baseload contracts, semiconductor fabs, and orbital Starlink satellite coverage.
              </p>
            </div>

            {/* MAP MODE SWITCHER */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setActiveMapMode("infrastructure");
                }}
                className={`sb-crystal-slab sb-crystal-slab--interactive min-h-[48px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer ${
                  activeMapMode === "infrastructure"
                    ? "sb-crystal-slab--cyan sb-crystal-slab--active text-white"
                    : "sb-crystal-slab--diamond text-cyan-100/85 hover:text-white"
                }`}
              >
                <CrystalFacetsOverlay />
                <Server className="w-3.5 h-3.5 text-[#5efce8]" />
                <span>Capital &amp; Grid Radar</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setActiveMapMode("orbital");
                }}
                className={`sb-crystal-slab sb-crystal-slab--interactive min-h-[48px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer ${
                  activeMapMode === "orbital"
                    ? "sb-crystal-slab--cyan sb-crystal-slab--active text-white"
                    : "sb-crystal-slab--diamond text-cyan-100/85 hover:text-white"
                }`}
              >
                <CrystalFacetsOverlay />
                <Orbit className="w-3.5 h-3.5 text-[#5efce8]" />
                <span>3D Starlink Globe</span>
              </button>
            </div>
          </header>

          {/* Compact Live CelesTrak Telemetry & Quick Actions Strip */}
          <section
            aria-label="Live orbital telemetry summary"
            className="sb-crystal-cut sb-crystal-cut--cyan p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="grid grid-cols-3 gap-4 tabular-nums">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-cyan-200/75">
                  Operational (+)
                </div>
                <div className="text-base sm:text-lg font-black text-[#5efce8]">
                  {satSummary.operationalCount !== null
                    ? satSummary.operationalCount.toLocaleString()
                    : "—"}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-cyan-200/75">
                  Total In Orbit
                </div>
                <div className="text-base sm:text-lg font-black text-white">
                  {satSummary.totalInOrbitCount !== null
                    ? satSummary.totalInOrbitCount.toLocaleString()
                    : "—"}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-cyan-200/75">
                  Latest Launch
                </div>
                <div className="text-xs sm:text-sm font-bold text-cyan-50 mt-1">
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
                  className="sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[44px] px-3.5 py-2 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CrystalFacetsOverlay />
                  <span>Dyson Swarm Hub</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5efce8]" />
                </button>
              )}
              <a
                href="/api/v1/space/telemetry/sample"
                target="_blank"
                rel="noopener noreferrer"
                className="sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive min-h-[44px] px-3.5 py-2 text-xs font-bold text-white inline-flex items-center gap-1.5"
              >
                <CrystalFacetsOverlay />
                <FileJson className="w-3.5 h-3.5 text-[#5efce8]" />
                <span>Free Telemetry JSON</span>
              </a>
            </div>
          </section>

          <section className="w-full">
            {activeMapMode === "infrastructure" ? (
              <GlobalInfrastructureMap onSelectStock={onSelectStock} />
            ) : (
              <div className="sb-arena-crystal-panel sb-accent-teal w-full min-h-[620px] overflow-hidden">
                <Starlink3DGlobe />
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
