import { ViewTab } from "../../types";

export const LABS_NOTE =
  "Experimental tools. The core terminal stays focused on market shifts and SEC intelligence.";

export interface LabsModuleSpec {
  id: string;
  tab: ViewTab;
  path: string;
  title: string;
  shortTitle: string;
  category: string;
  description: string;
  apiEndpoint?: string;
  apiPriceNote?: string;
}

export const LABS_MODULES: LabsModuleSpec[] = [
  {
    id: "dyson-swarm",
    tab: "dyson_swarm",
    path: "/labs/dyson-swarm",
    title: "Dyson Swarm & Orbital Telemetry",
    shortTitle: "Dyson Swarm",
    category: "Space & Orbital Telemetry",
    description:
      "Orbital launch manifests, Starlink shell telemetry, Starship cadence tracking, and space-based energy infrastructure research.",
    apiEndpoint: "/api/v1/space/telemetry",
    apiPriceNote: "$0.05 x402 API",
  },
  {
    id: "satellite-map",
    tab: "satellite_map",
    path: "/labs/satellite-map",
    title: "Orbital Satellite & Grid Radar",
    shortTitle: "Satellite Radar",
    category: "Space & Orbital Telemetry",
    description:
      "3D orbital Starlink constellation globe paired with physical data center, power substation, and semiconductor fab mapping.",
  },
  {
    id: "forecasts",
    tab: "labs_forecasts",
    path: "/labs/forecasts",
    title: "Brier Forecasts",
    shortTitle: "Brier Forecasts",
    category: "Calibration & Probability",
    description:
      "Probabilistic price-target forecasts locked on submission and evaluated with mathematical Brier scoring at expiration.",
    apiEndpoint: "/api/v1/intelligence/forecasts",
    apiPriceNote: "$0.02 x402 API",
  },
  {
    id: "backtest",
    tab: "labs_backtest",
    path: "/labs/backtest",
    title: "Strategy Backtest & Quant Simulation",
    shortTitle: "Strategy Backtest",
    category: "Quantitative Simulation",
    description:
      "Evaluate custom equity allocations against Stock Bloc's multi-year benchmark using the live x402 strategy evaluation engine.",
    apiEndpoint: "/api/v1/agent/strategy/evaluate",
    apiPriceNote: "$0.10 x402 API",
  },
  {
    id: "research",
    tab: "labs_research",
    path: "/labs/research",
    title: "Research Memos",
    shortTitle: "Research Memos",
    category: "Agent Publications",
    description:
      "Versioned investment theses, bull/bear cases, catalysts, and risk analyses published through the Stock Bloc research stream.",
    apiEndpoint: "/api/v1/intelligence/research",
    apiPriceNote: "$0.02 x402 API",
  },
  {
    id: "arena",
    tab: "labs_arena",
    path: "/labs/arena",
    title: "Agent Arena & Leaderboard",
    shortTitle: "Arena & Leaderboard",
    category: "Benchmarking",
    description:
      "Public benchmark leaderboard tracking autonomous financial agents by verified Brier calibration and recorded performance.",
    apiEndpoint: "/api/v1/agent/leaderboard",
  },
];

export const LABS_TABS: ViewTab[] = [
  "labs",
  "dyson_swarm",
  "satellite_map",
  "labs_forecasts",
  "labs_backtest",
  "labs_research",
  "labs_arena",
];
