import { StockTicker, StockNews } from "../types";

/**
 * Ticker metadata catalog ONLY.
 * All quotes, deltas, sparklines, histories, market caps, and volumes are intentionally
 * pending until populated by the unified live /api/data/market feed.
 * Never store hardcoded seed prices in this client catalog.
 */
export const INITIAL_STOCKS: StockTicker[] = [
  {
    "symbol": "ANT",
    "name": "Anthropic",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Anthropic (Nasdaq: ANT) — Frontier AI research lab and creator of Claude. Live on Nasdaq since Nov 19, 2026 ($83.00 IPO price; closed $97.17 on first day, +17.07%). Live price and sparkline telemetry populate strictly from live market feeds.",
    "tags": [
      "AI & Tech",
      "Frontier AI",
      "Super Sonic Tsunami",
      "Nasdaq IPO"
    ],
    "isPinned": false,
    "bloc": "tsunami"
  },
  {
    "symbol": "MSFT",
    "name": "Microsoft Corporation",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Hyperscaler Titan: Azure AI cloud platform powering OpenAI frontier models and Enterprise Copilot deployments.",
    "tags": [
      "Super sonic Tsunami",
      "Hyperscalers & Neo-Clouds",
      "Stack Level 1"
    ],
    "isPinned": true
  },
  {
    "symbol": "GOOGL",
    "name": "Alphabet Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Hyperscaler Titan: Google Cloud, custom Trillium TPU v6 silicon, and Gemini model multimodal inference engine.",
    "tags": [
      "Super sonic Tsunami",
      "Hyperscalers & Neo-Clouds",
      "Stack Level 1"
    ],
    "isPinned": true
  },
  {
    "symbol": "AMZN",
    "name": "Amazon.com, Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Hyperscaler Titan: AWS Bedrock, Trainium2 / Inferentia2 custom AI ASICs, and world-leading datacenter footprint.",
    "tags": [
      "Super sonic Tsunami",
      "Hyperscalers & Neo-Clouds",
      "Stack Level 1"
    ],
    "isPinned": true
  },
  {
    "symbol": "META",
    "name": "Meta Platforms, Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Hyperscaler Titan: Llama open-weights open-source AI ecosystem, MTIA v2 silicon, and recommendation compute.",
    "tags": [
      "Super sonic Tsunami",
      "Hyperscalers & Neo-Clouds",
      "Stack Level 1"
    ],
    "isPinned": true
  },
  {
    "symbol": "ORCL",
    "name": "Oracle Corporation",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Hyperscale AI Cloud: OCI GPU Superclusters powering OpenAI, Microsoft, xAI, and sovereign compute pipelines.",
    "tags": [
      "Super sonic Tsunami",
      "Hyperscalers & Neo-Clouds",
      "Stack Level 1"
    ],
    "isPinned": true
  },
  {
    "symbol": "BABA",
    "name": "Alibaba Group Holding Limited",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Asian Hyperscaler: Alibaba Cloud and Tongyi Qianwen LLMs leading Asian enterprise AI adoption.",
    "tags": [
      "Infrastructure & Cloud",
      "Hyperscalers & Neo-Clouds",
      "Stack Level 1"
    ],
    "isPinned": true
  },
  {
    "symbol": "TCEHY",
    "name": "Tencent Holdings Limited",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Asian Hyperscaler: Tencent Cloud, Hunyuan model architectures, and enterprise gaming/media AI.",
    "tags": [
      "Infrastructure & Cloud",
      "Hyperscalers & Neo-Clouds",
      "Stack Level 1"
    ],
    "isPinned": true
  },
  {
    "symbol": "CRWV",
    "name": "CoreWeave Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Premier GPU Neo-Cloud: Purpose-built NVIDIA H100/Blackwell infrastructure for high-throughput AI workloads.",
    "tags": [
      "Super sonic Tsunami",
      "Hyperscalers & Neo-Clouds",
      "Stack Level 1"
    ],
    "isPinned": true
  },
  {
    "symbol": "AAPL",
    "name": "Apple Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Edge AI Monopoly: Apple Intelligence on 2B+ active devices backed by Private Cloud Compute Apple Silicon.",
    "tags": [
      "Super sonic Tsunami",
      "Hyperscalers & Edge AI",
      "Stack Level 1"
    ],
    "isPinned": true
  },
  {
    "symbol": "TSLA",
    "name": "Tesla, Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Physical AI Titan: FSD Full Self-Driving neural networks, Dojo AI supercomputing, and Optimus humanoid robot.",
    "tags": [
      "Super sonic Tsunami",
      "Hyperscalers & Autonomous Compute",
      "Robotics & Self-Driving",
      "Autonomous Robotaxi",
      "Humanoid Robotics",
      "Physical AI",
      "Stack Level 1"
    ],
    "isPinned": true
  },
  {
    "symbol": "SPCX",
    "name": "SpaceX Tracking Index",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Frontier Orbital Infrastructure: Starlink satellite constellation and Starship orbital heavy-lift vehicle.",
    "tags": [
      "Super sonic Tsunami",
      "Frontier Space & Orbit Compute",
      "Stack Level 1"
    ],
    "isPinned": true
  },
  {
    "symbol": "STRIP",
    "name": "Stripe, Inc. (Pre-IPO Index)",
    "category": "credit_fin",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Global Financial Infrastructure & Agentic Payments Titan: Powering internet commerce, global payments, billing, stablecoins (Bridge acquisition), Agentic AI toolkits (Stripe Agent Toolkit for LLM automated payments), and merchant treasury.",
    "tags": [
      "Super sonic Tsunami",
      "Financial Infrastructure",
      "Fintech & Payments",
      "Agentic AI Payments",
      "Credit Cards & FinTech",
      "Pre-IPO Secondary Market",
      "Stack Level 6"
    ],
    "isPinned": true
  },
  {
    "symbol": "CEG",
    "name": "Constellation Energy Corporation",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Nuclear Baseload: Crane Clean Energy Center 20-year Microsoft PPA for 835MW 24/7 carbon-free nuclear power.",
    "tags": [
      "Energy, Grid & Power",
      "Baseload Power & Nuclear",
      "Stack Level 2"
    ],
    "isPinned": true
  },
  {
    "symbol": "VST",
    "name": "Vistra Corp.",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Independent Power Producer: 41GW generation portfolio including Comanche Peak nuclear powering AI loads.",
    "tags": [
      "Energy, Grid & Power",
      "Baseload Power & Nuclear",
      "Stack Level 2"
    ],
    "isPinned": true
  },
  {
    "symbol": "TLN",
    "name": "Talen Energy Corporation",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Behind-the-Meter Nuclear: 2.5GW Susquehanna nuclear station directly powering AWS Cumulus datacenter.",
    "tags": [
      "Energy, Grid & Power",
      "Baseload Power & Nuclear",
      "Stack Level 2"
    ],
    "isPinned": true
  },
  {
    "symbol": "BE",
    "name": "Bloom Energy Corporation",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "On-Site Solid Oxide Fuel Cells: Rapid-deployment 50MW+ behind-the-meter power bypassing grid queue delays.",
    "tags": [
      "Energy, Grid & Power",
      "On-Site Fuel Cells & Microgrids",
      "Stack Level 2"
    ],
    "isPinned": true
  },
  {
    "symbol": "SMR",
    "name": "NuScale Power Corporation",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Small Modular Reactor Pioneer: NRC-approved modular nuclear reactor designs for dedicated AI cluster power.",
    "tags": [
      "Energy, Grid & Power",
      "Small Modular Reactors (SMR)",
      "Stack Level 2"
    ],
    "isPinned": true
  },
  {
    "symbol": "OKLO",
    "name": "Oklo Inc.",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Fast Fission Nuclear: Developing micro-reactors (Aurora) to deliver 15MW-50MW clean power to datacenter sites.",
    "tags": [
      "Energy, Grid & Power",
      "Fast Fission Clean Tech",
      "Stack Level 2"
    ],
    "isPinned": true
  },
  {
    "symbol": "NEE",
    "name": "NextEra Energy, Inc.",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Utility Titan: Largest US renewable and battery storage pipeline contracting multi-gigawatts to hyperscalers.",
    "tags": [
      "Energy, Grid & Power",
      "Renewable & Utility Power",
      "Stack Level 2"
    ],
    "isPinned": true
  },
  {
    "symbol": "ETN",
    "name": "Eaton Corporation plc",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Datacenter Electrification: Medium/low voltage switchgear, uninterruptible power supplies (UPS), and PDUs.",
    "tags": [
      "Energy, Grid & Power",
      "Grid Switchgear & Transformers",
      "Stack Level 3"
    ],
    "isPinned": false
  },
  {
    "symbol": "GEV",
    "name": "GE Vernova Inc.",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Grid Modernization & Turbines: High-voltage transformers, switchgear, and aeroderivative gas peaking units.",
    "tags": [
      "Energy, Grid & Power",
      "Gas Turbines & Grid Modernization",
      "Stack Level 3"
    ],
    "isPinned": false
  },
  {
    "symbol": "PWR",
    "name": "Quanta Services, Inc.",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Utility Infrastructure Contractor: Builds 500kV+ transmission lines, substations, and datacenter grid ties.",
    "tags": [
      "Energy, Grid & Power",
      "Transmission & Substation Contracting",
      "Stack Level 3"
    ],
    "isPinned": false
  },
  {
    "symbol": "EME",
    "name": "EMCOR Group, Inc.",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Specialty Electrical & Mechanical Contractor: Leading builder of complex electrical and HVAC datacenter shells.",
    "tags": [
      "Energy, Grid & Power",
      "Electrical & Mechanical Construction",
      "Stack Level 3"
    ],
    "isPinned": false
  },
  {
    "symbol": "FIX",
    "name": "Comfort Systems USA, Inc.",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Modular Mechanical Engineering: Prefabricated electrical and cooling skids for hyperscale datacenters.",
    "tags": [
      "Energy, Grid & Power",
      "Modular Piping & HVAC Systems",
      "Stack Level 3"
    ],
    "isPinned": false
  },
  {
    "symbol": "HUBB",
    "name": "Hubbell Incorporated",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Utility Components: Insulators, connectors, arresters, and metering hardware for utility grid expansion.",
    "tags": [
      "Energy, Grid & Power",
      "Grid Transmission Components",
      "Stack Level 3"
    ],
    "isPinned": false
  },
  {
    "symbol": "POWL",
    "name": "Powell Industries, Inc.",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Custom Electrical Substations: Integrated power control rooms and switchgear for high-demand industrial power.",
    "tags": [
      "Energy, Grid & Power",
      "Custom Switchgear & Substations",
      "Stack Level 3"
    ],
    "isPinned": false
  },
  {
    "symbol": "CAT",
    "name": "Caterpillar Inc.",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Standby Megawatt Power: Diesel and natural gas generators providing 99.999% uptime backup for AI facilities.",
    "tags": [
      "Energy, Grid & Power",
      "Datacenter Backup Generators",
      "Stack Level 3"
    ],
    "isPinned": false
  },
  {
    "symbol": "CMI",
    "name": "Cummins Inc.",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Mission-Critical Power: Heavy-duty generator sets and fuel cell systems backing up hyperscale AI campuses.",
    "tags": [
      "Energy, Grid & Power",
      "Standby Power Generator Sets",
      "Stack Level 3"
    ],
    "isPinned": false
  },
  {
    "symbol": "VRT",
    "name": "Vertiv Holdings Co",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Liquid Cooling Monopoly: Coolant Distribution Units (CDUs), direct-to-chip cold plates, and thermal chillers.",
    "tags": [
      "Infrastructure & Cloud",
      "Liquid Cooling CDUs & Thermal",
      "Stack Level 4"
    ],
    "isPinned": true
  },
  {
    "symbol": "MOD",
    "name": "Modine Manufacturing Company",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Airedale Thermal Systems: Advanced liquid chillers and fan arrays purpose-built for high-density compute rooms.",
    "tags": [
      "Infrastructure & Cloud",
      "Liquid Chillers & Heat Exchangers",
      "Stack Level 4"
    ],
    "isPinned": false
  },
  {
    "symbol": "NVT",
    "name": "nVent Electric plc",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Enclosures & Liquid Manifolds: Rack-level liquid cooling manifolds and electrical connection hardware.",
    "tags": [
      "Infrastructure & Cloud",
      "Liquid Manifolds & Enclosures",
      "Stack Level 4"
    ],
    "isPinned": false
  },
  {
    "symbol": "SMCI",
    "name": "Super Micro Computer, Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Modular AI Server Racks: High-density liquid-cooled server rack architectures and plug-and-play clusters.",
    "tags": [
      "Infrastructure & Cloud",
      "Liquid-Cooled AI Server Racks",
      "Stack Level 4"
    ],
    "isPinned": false
  },
  {
    "symbol": "ANET",
    "name": "Arista Networks, Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "AI Ethernet Spine Leader: 800G / 1.6T CloudVision switching fabrics interconnecting massive GPU clusters.",
    "tags": [
      "Infrastructure & Cloud",
      "Hyperscale AI Ethernet Switches",
      "Stack Level 5"
    ],
    "isPinned": true
  },
  {
    "symbol": "AVGO",
    "name": "Broadcom Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Custom Silicon & Switching: Tomahawk 5 / Jericho3-AI switches and custom AI XPUs for Google and Meta.",
    "tags": [
      "Infrastructure & Cloud",
      "Custom XPUs & Switching ASICs",
      "Stack Level 5"
    ],
    "isPinned": false
  },
  {
    "symbol": "MRVL",
    "name": "Marvell Technology, Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Optical DSP & Custom ASIC: PAM4 electro-optic DSPs and custom compute accelerators for cloud titans.",
    "tags": [
      "Infrastructure & Cloud",
      "Optical PAM4 DSPs & Custom Silicon",
      "Stack Level 5"
    ],
    "isPinned": false
  },
  {
    "symbol": "COHR",
    "name": "Coherent Corp.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Optical Transceivers & InP Lasers: 800G/1.6T optical modules converting electronic GPU signals into light.",
    "tags": [
      "Infrastructure & Cloud",
      "800G/1.6T Optical Transceivers",
      "Stack Level 5"
    ],
    "isPinned": false
  },
  {
    "symbol": "CRDO",
    "name": "Credo Technology Group Holding Ltd",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "HiWire Active Electrical Cables: High-speed, low-power AECs connecting intra-rack servers to switches.",
    "tags": [
      "Infrastructure & Cloud",
      "Active Electrical Cables & DSPs",
      "Stack Level 5"
    ],
    "isPinned": false
  },
  {
    "symbol": "IPGP",
    "name": "IPG Photonics Corporation",
    "category": "memory",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "High-Power Fiber Lasers: Precision fiber laser tools for optical components and advanced semi processing.",
    "tags": [
      "Memory Chips & Hardware",
      "Fiber Lasers & Optical Amplifiers",
      "Stack Level 5"
    ],
    "isPinned": false
  },
  {
    "symbol": "LITE",
    "name": "Lumentum Holdings Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "EML & CW Lasers: Continuous wave laser sources required for silicon photonics and co-packaged optics (CPO).",
    "tags": [
      "Infrastructure & Cloud",
      "Cloud Optical Transceivers & Lasers",
      "Stack Level 5"
    ],
    "isPinned": false
  },
  {
    "symbol": "AAOI",
    "name": "Applied Optoelectronics, Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Datacenter Transceivers: 400G and 800G optical transceivers manufactured for major cloud titan networks.",
    "tags": [
      "Infrastructure & Cloud",
      "High-Speed Transceivers & Laser Diodes",
      "Stack Level 5"
    ],
    "isPinned": false
  },
  {
    "symbol": "POET",
    "name": "POET Technologies Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Optical Interposer: Monolithic integration of optics and electronics for 1.6T/3.2T co-packaged optics.",
    "tags": [
      "Infrastructure & Cloud",
      "Optical Interposers & CPO",
      "Stack Level 5"
    ],
    "isPinned": false
  },
  {
    "symbol": "LWLG",
    "name": "Lightwave Logic, Inc.",
    "category": "asymmetry",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Polymer Photonics: Perkinamine chromophores enabling ultra-low-power, ultra-high-speed electro-optic modulators.",
    "tags": [
      "Maximum Asymmetry",
      "Electro-Optic Polymers & Modulators",
      "Stack Level 5"
    ],
    "isPinned": false
  },
  {
    "symbol": "CSCO",
    "name": "Cisco Systems, Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Enterprise & Hyperscale Routing: Silicon One ASICs and 800G optical networking switches for cloud fabrics.",
    "tags": [
      "Infrastructure & Cloud",
      "Optical Routing & Silicon One",
      "Stack Level 5"
    ],
    "isPinned": false
  },
  {
    "symbol": "CIEN",
    "name": "Ciena Corporation",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Data Center Interconnect (DCI): WaveLogic coherent optical networking linking geographically dispersed campuses.",
    "tags": [
      "Infrastructure & Cloud",
      "Coherent Data Center Interconnect",
      "Stack Level 5"
    ],
    "isPinned": false
  },
  {
    "symbol": "NVDA",
    "name": "NVIDIA Corporation",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "AI Computing Monopoly: Blackwell B200 / GB200 NVL72 architectures, CUDA software moat, and InfiniBand fabrics.",
    "tags": [
      "Super sonic Tsunami",
      "Dominant AI Training & Inference GPUs",
      "Stack Level 6"
    ],
    "isPinned": true
  },
  {
    "symbol": "AMD",
    "name": "Advanced Micro Devices, Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "AI Silicon Challenger: Instinct MI300X/MI325X accelerators and EPYC datacenter server processors.",
    "tags": [
      "Super sonic Tsunami",
      "Instinct GPUs & EPYC CPUs",
      "Stack Level 6"
    ],
    "isPinned": false
  },
  {
    "symbol": "TSM",
    "name": "Taiwan Semiconductor Manufacturing Co.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Leading-Edge Foundry Monopoly: 3nm/2nm wafer fabrication and CoWoS advanced packaging for all leading AI chips.",
    "tags": [
      "Super sonic Tsunami",
      "Leading-Edge Foundry & CoWoS Packaging",
      "Stack Level 6"
    ],
    "isPinned": true
  },
  {
    "symbol": "ASML",
    "name": "ASML Holding N.V.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Lithography Monopoly: Sole manufacturer of Extreme Ultraviolet (EUV) and High-NA lithography scanners.",
    "tags": [
      "Infrastructure & Cloud",
      "EUV & High-NA Lithography Systems",
      "Stack Level 6"
    ],
    "isPinned": false
  },
  {
    "symbol": "AMAT",
    "name": "Applied Materials, Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Semiconductor Equipment: Deposition, CMP, and etch equipment critical for Gate-All-Around (GAA) logic and HBM.",
    "tags": [
      "Infrastructure & Cloud",
      "Wafer Fab Deposition & CMP Tools",
      "Stack Level 6"
    ],
    "isPinned": false
  },
  {
    "symbol": "LRCX",
    "name": "Lam Research Corporation",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Cryogenic Etch Monopoly: High-aspect ratio etching indispensable for 3D NAND and next-generation HBM stacking.",
    "tags": [
      "Infrastructure & Cloud",
      "Cryogenic Etch & Memory Tools",
      "Stack Level 6"
    ],
    "isPinned": false
  },
  {
    "symbol": "KLAC",
    "name": "KLA Corporation",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Process Control Monopoly: Wafer defect inspection and metrology tools ensuring viable yield on 2nm chips.",
    "tags": [
      "Infrastructure & Cloud",
      "Process Control & Wafer Metrology",
      "Stack Level 6"
    ],
    "isPinned": false
  },
  {
    "symbol": "AEHR",
    "name": "Aehr Test Systems",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Wafer-Level Burn-In: FOX systems testing silicon carbide power devices and co-packaged optical silicon.",
    "tags": [
      "Super sonic Tsunami",
      "Wafer-Level Burn-In Test Systems",
      "Stack Level 6"
    ],
    "isPinned": false
  },
  {
    "symbol": "DELL",
    "name": "Dell Technologies Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "AI Factory Server Leader: Dell PowerEdge XE9680 liquid-cooled AI servers deployed across Tier-2 clouds.",
    "tags": [
      "Infrastructure & Cloud",
      "PowerEdge XE9680 AI Server OEM",
      "Stack Level 6"
    ],
    "isPinned": false
  },
  {
    "symbol": "ARM",
    "name": "Arm Holdings plc",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Architecture Monopoly: Arm Neoverse compute subsystems power AWS Graviton, Google Axion, and NVIDIA Grace.",
    "tags": [
      "Infrastructure & Cloud",
      "Neoverse Compute Subsystems & IP",
      "Stack Level 6"
    ],
    "isPinned": false
  },
  {
    "symbol": "CDNS",
    "name": "Cadence Design Systems, Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "EDA Software Monopoly: Electronic design automation tools for designing complex 3nm/2nm logic and 3D-IC chips.",
    "tags": [
      "Infrastructure & Cloud",
      "EDA Software & Multi-Die 3D-IC",
      "Stack Level 6"
    ],
    "isPinned": false
  },
  {
    "symbol": "SNPS",
    "name": "Synopsys, Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "EDA Synthesis & IP: Co-monopoly in chip design automation and supplier of PCIe Gen6 and HBM3/4 silicon IP.",
    "tags": [
      "Infrastructure & Cloud",
      "EDA Synthesis & Silicon Interface IP",
      "Stack Level 6"
    ],
    "isPinned": false
  },
  {
    "symbol": "PLTR",
    "name": "Palantir Technologies Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Enterprise AI Operating System: Palantir AIP deploying operational ontology models across defense and commercial giants.",
    "tags": [
      "Super sonic Tsunami",
      "Enterprise AI Ontology & AIP",
      "Stack Level 6"
    ],
    "isPinned": false
  },
  {
    "symbol": "MU",
    "name": "Micron Technology, Inc.",
    "category": "memory",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "HBM3e Leader: 24GB/36GB 8-high and 12-high HBM3e memory stacks powering NVIDIA Blackwell GPUs.",
    "tags": [
      "Memory Chips & Hardware",
      "HBM3e/4 Stacks & Server DRAM",
      "Stack Level 7"
    ],
    "isPinned": false
  },
  {
    "symbol": "WDC",
    "name": "Western Digital Corporation",
    "category": "memory",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Nearline Mass Storage: 28TB/32TB ePMR and UltraSMR enterprise hard drives storing vast AI training lakes.",
    "tags": [
      "Memory Chips & Hardware",
      "Nearline UltraSMR Hard Drives",
      "Stack Level 7"
    ],
    "isPinned": false
  },
  {
    "symbol": "SNDK",
    "name": "SanDisk Storage Solutions",
    "category": "memory",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Enterprise NVMe Flash: High-IOPS enterprise solid state drives handling fast AI inference queries.",
    "tags": [
      "Memory Chips & Hardware",
      "Enterprise NVMe Flash Memory",
      "Stack Level 7"
    ],
    "isPinned": false
  },
  {
    "symbol": "PSTG",
    "name": "Pure Storage, Inc.",
    "category": "memory",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "All-Flash AI Architecture: FlashBlade//S direct-to-flash storage eliminating GPU starvation during training.",
    "tags": [
      "Memory Chips & Hardware",
      "All-Flash DirectFlash Storage",
      "Stack Level 7"
    ],
    "isPinned": false
  },
  {
    "symbol": "STX",
    "name": "Seagate Technology Holdings plc",
    "category": "memory",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Mozaic HAMR Drives: Heat-Assisted Magnetic Recording delivering 30TB+ mass capacity for hyperscale archives.",
    "tags": [
      "Memory Chips & Hardware",
      "HAMR High-Capacity Nearline HDDs",
      "Stack Level 7"
    ],
    "isPinned": false
  },
  {
    "symbol": "GOLD",
    "name": "Barrick Gold Corporation",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Precious Metals Producer: Tier-one gold and expanding copper production with high free-cash-flow yield.",
    "tags": [
      "Energy, Grid & Power",
      "Tier-One Gold & Copper Miner",
      "Stack Level 8"
    ],
    "isPinned": false
  },
  {
    "symbol": "FCX",
    "name": "Freeport-McMoRan Inc.",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Global Copper Titan: Premier copper producer poised for historic supply deficits as datacenter grid demands surge.",
    "tags": [
      "Energy, Grid & Power",
      "Pure-Play Global Copper Titan",
      "Stack Level 8"
    ],
    "isPinned": false
  },
  {
    "symbol": "RKLB",
    "name": "Rocket Lab USA, Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Orbital Launch Leader: Electron small launch vehicle and developing Neutron medium-lift rocket for mega-constellations.",
    "tags": [
      "Super sonic Tsunami",
      "Orbital Launch & Space Systems",
      "Stack Level 8"
    ],
    "isPinned": false
  },
  {
    "symbol": "ASTS",
    "name": "AST SpaceMobile, Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Direct-to-Cell Satellite: BlueBird space constellation delivering broadband cellular connectivity directly to smartphones.",
    "tags": [
      "Super sonic Tsunami",
      "Direct-to-Cell Space Constellation",
      "Stack Level 8"
    ],
    "isPinned": false
  },
  {
    "symbol": "CORZ",
    "name": "Core Scientific, Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Gigawatt Power Infrastructure: Multi-billion dollar 12-year contract with CoreWeave to host 500MW+ of GPU compute.",
    "tags": [
      "Super sonic Tsunami",
      "Gigawatt HPC Hosting & CoreWeave",
      "Stack Level 8"
    ],
    "isPinned": false
  },
  {
    "symbol": "IREN",
    "name": "Iris Energy Limited",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Next-Gen AI Datacenters: 100% renewable-powered high-density campuses converting gigawatt power pipeline to AI cloud.",
    "tags": [
      "Super sonic Tsunami",
      "Renewable Power Conversion to AI",
      "Stack Level 8"
    ],
    "isPinned": false
  },
  {
    "symbol": "APLD",
    "name": "Applied Digital Corporation",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Hyperscale Datacenter Developer: Building 100MW-400MW high-density compute facilities with locked-in power queues.",
    "tags": [
      "Super sonic Tsunami",
      "High-Power AI Datacenter Campuses",
      "Stack Level 8"
    ],
    "isPinned": false
  },
  {
    "symbol": "WULF",
    "name": "TeraWulf Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Zero-Carbon Compute: Nautilus nuclear and Lake Mariner hydro-powered sites converting power to AI/HPC hosting.",
    "tags": [
      "Super sonic Tsunami",
      "Nuclear & Hydro Powered HPC Hosting",
      "Stack Level 8"
    ],
    "isPinned": false
  },
  {
    "symbol": "MARA",
    "name": "MARA Holdings, Inc.",
    "category": "tsunami",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Secured Power Capacity: Massive utility interconnect footprint across North America diversifying into high-density AI.",
    "tags": [
      "Super sonic Tsunami",
      "Gigawatt Power Allocation Pivot",
      "Stack Level 8"
    ],
    "isPinned": false
  },
  {
    "symbol": "BTC-USD",
    "name": "Bitcoin Benchmark",
    "category": "indexes",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Decentralized Settlement Network: Digital gold monetary asset and dynamic economic buyer of stranded electrical power.",
    "tags": [
      "Major Indexes & Crypto",
      "Digital Gold & Power Arbitrage",
      "Stack Level 8"
    ],
    "isPinned": false,
    "theme": "orange",
    "cardColor": "orange",
    "color": "orange"
  },
  {
    "symbol": "DOT-USD",
    "name": "Polkadot Multi-Chain Protocol",
    "category": "indexes",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Heterogeneous Multi-Chain Protocol: Scalable multi-chain architecture, Polkadot 2.0 Agile Coretime, Elastic Scaling, and Gavin Wood JAM (Join-Accumulate Machine) protocol.",
    "tags": [
      "Major Indexes & Crypto",
      "Heterogeneous Multi-Chain & Shared Security",
      "Stack Level 9"
    ],
    "isPinned": false,
    "theme": "purple",
    "cardColor": "purple",
    "color": "purple"
  },
  {
    "symbol": "GLD",
    "name": "SPDR Gold Shares (Gold Benchmark)",
    "category": "indexes",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Physical Gold Bullion Benchmark: Premier sovereign safe-haven store of value, monetary liquidity hedge, and central bank reserve accumulator.",
    "tags": [
      "Major Indexes & Commodities",
      "Physical Gold Bullion",
      "Stack Level 8"
    ],
    "isPinned": false,
    "theme": "gold",
    "cardColor": "gold",
    "color": "gold"
  },
  {
    "symbol": "SLV",
    "name": "iShares Silver Trust (Silver Benchmark)",
    "category": "indexes",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Physical Silver Bullion Benchmark: Critical dual-use industrial precious metal driving solar PV cells, high-density AI electronics, and EV battery grids.",
    "tags": [
      "Major Indexes & Commodities",
      "Physical Silver Bullion",
      "Stack Level 8"
    ],
    "isPinned": false,
    "theme": "silver",
    "cardColor": "silver",
    "color": "silver"
  },
  {
    "symbol": "CPER",
    "name": "United States Copper Fund (Copper Benchmark)",
    "category": "indexes",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Physical Copper Benchmark: The cornerstone conductor of AI datacenter electrical grid infrastructure, global electrification, and clean power transition.",
    "tags": [
      "Major Indexes & Commodities",
      "Physical Copper Conductor",
      "Stack Level 8"
    ],
    "isPinned": false,
    "theme": "copper",
    "cardColor": "copper",
    "color": "copper"
  },
  {
    "symbol": "EQIX",
    "name": "Equinix, Inc.",
    "category": "reits",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Interconnection Colocation REIT: 260+ global datacenters forming the physical interconnection hubs of the cloud.",
    "tags": [
      "Real Estate Investment Trusts",
      "Carrier-Neutral Colocation REIT",
      "Stack Level 8"
    ],
    "isPinned": false
  },
  {
    "symbol": "DLR",
    "name": "Digital Realty Trust, Inc.",
    "category": "reits",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Wholesale Datacenter REIT: Massive hyperscale datacenter campuses with multi-gigawatt utility power allocations.",
    "tags": [
      "Real Estate Investment Trusts",
      "Hyperscale Datacenter Campus REIT",
      "Stack Level 8"
    ],
    "isPinned": false
  },
  {
    "symbol": "AUR",
    "name": "Aurora Innovation, Inc.",
    "category": "robotics",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Autonomous Heavy Trucking: Aurora Driver commercial driverless Class-8 freight transport across the Texas triangle logistics corridor.",
    "tags": [
      "Robotics & Self-Driving",
      "Autonomous Trucking",
      "L4 Commercial Logistics"
    ],
    "isPinned": false
  },
  {
    "symbol": "MBLY",
    "name": "Mobileye Global Inc.",
    "category": "robotics",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Autonomous Vehicle Silicon & ADAS: EyeQ6 System-on-Chips, SuperVision hands-free driving, and Chauffeur L3 autonomous architectures.",
    "tags": [
      "Robotics & Self-Driving",
      "Automotive Silicon",
      "ADAS & L3 Platforms"
    ],
    "isPinned": false
  },
  {
    "symbol": "ISRG",
    "name": "Intuitive Surgical, Inc.",
    "category": "robotics",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Surgical Robotics Global Monopoly: da Vinci 5 robotic multi-quadrant tele-manipulation platform featuring force-sensing instruments and 10,000x compute increase.",
    "tags": [
      "Robotics & Self-Driving",
      "Medical Robotics",
      "Precision Manipulation"
    ],
    "isPinned": false
  },
  {
    "symbol": "SYM",
    "name": "Symbotic Inc.",
    "category": "robotics",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Warehouse & Logistics Automation: High-speed autonomous mobile robots and AI vision systems rebuilding supply chains for Walmart, Target, and SoftBank.",
    "tags": [
      "Robotics & Self-Driving",
      "Warehouse Automation",
      "Autonomous Mobile Bots"
    ],
    "isPinned": false
  },
  {
    "symbol": "TER",
    "name": "Teradyne, Inc.",
    "category": "robotics",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Collaborative Robots (Cobots): Parent company of Universal Robots (UR) and Mobile Industrial Robots (MiR) dominating factory human-robot collaboration.",
    "tags": [
      "Robotics & Self-Driving",
      "Collaborative Cobots",
      "Industrial Automation"
    ],
    "isPinned": false
  },
  {
    "symbol": "CGNX",
    "name": "Cognex Corporation",
    "category": "robotics",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Machine Vision & Perception: 2D/3D machine vision sensors, barcode readers, and automated visual inspection systems for robotics assembly.",
    "tags": [
      "Robotics & Self-Driving",
      "Machine Vision",
      "Industrial Sensors"
    ],
    "isPinned": false
  },
  {
    "symbol": "OUST",
    "name": "Ouster, Inc.",
    "category": "robotics",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Digital Flash LiDAR: High-resolution solid-state digital LiDAR sensors deployed in robotics, warehouse mobile robots, smart infrastructure, and autonomous vehicles.",
    "tags": [
      "Robotics & Self-Driving",
      "Digital LiDAR",
      "Robotics Sensors"
    ],
    "isPinned": false
  },
  {
    "symbol": "HOOD",
    "name": "Robinhood Markets, Inc.",
    "category": "credit_fin",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Retail & Algorithmic FinTech Powerhouse: Next-gen retail brokerage, 24-hour global equity trading, crypto exchange, Robinhood Gold credit cards (3% cash back), and automated trader APIs.",
    "tags": [
      "Credit Cards & FinTech",
      "Retail Brokerage",
      "Crypto Trading",
      "Super sonic Tsunami",
      "Agentic Finance"
    ],
    "isPinned": true
  },
  {
    "symbol": "COIN",
    "name": "Coinbase Global, Inc.",
    "category": "credit_fin",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "On-Chain Economy & Agentic Settlement Infrastructure: Dominant US crypto exchange, custodian for spot Bitcoin ETFs, creator of Base Ethereum Layer-2 network, Coinbase AgentKit (LLM on-chain wallets), and USDC co-issuer.",
    "tags": [
      "Credit Cards & FinTech",
      "Agentic AI Payments",
      "Crypto Infrastructure",
      "Base L2",
      "Super sonic Tsunami",
      "Stack Level 6"
    ],
    "isPinned": true
  },
  {
    "symbol": "SQ",
    "name": "Block, Inc.",
    "category": "credit_fin",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Dual Ecosystem Fintech Super-App: Powering Square merchant point-of-sale commerce, Cash App peer-to-peer payments & banking, Afterpay BNPL, and decentralized Bitcoin infrastructure.",
    "tags": [
      "Credit Cards & FinTech",
      "Merchant Payments",
      "Cash App",
      "Super sonic Tsunami"
    ],
    "isPinned": false
  },
  {
    "symbol": "AFRM",
    "name": "Affirm Holdings, Inc.",
    "category": "credit_fin",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "AI Buy Now Pay Later (BNPL) & Point-of-Sale Underwriting Pioneer: Proprietary credit risk machine learning models integrated with Amazon, Apple Pay, Shopify, and Walmart for transparent installment loans.",
    "tags": [
      "Credit Cards & FinTech",
      "BNPL",
      "AI Underwriting",
      "Consumer Credit"
    ],
    "isPinned": false
  },
  {
    "symbol": "SOFI",
    "name": "SoFi Technologies, Inc.",
    "category": "credit_fin",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Full-Stack Digital Bank & Galileo API Infrastructure: National banking charter offering high-yield checking, student refinancing, personal loans, and Galileo B2B payments engine powering over 150M consumer accounts.",
    "tags": [
      "Credit Cards & FinTech",
      "Digital Banking",
      "Galileo Core",
      "Consumer Lending"
    ],
    "isPinned": false
  },
  {
    "symbol": "UPST",
    "name": "Upstart Holdings, Inc.",
    "category": "credit_fin",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "AI Credit Underwriting Marketplace: Replacing traditional FICO scores with 1,600+ variable deep learning credit risk models connecting retail borrowers with 100+ partner banks and credit unions.",
    "tags": [
      "Credit Cards & FinTech",
      "AI Underwriting",
      "Lending Marketplace",
      "Maximum Asymmetry"
    ],
    "isPinned": false
  },
  {
    "symbol": "CRCL",
    "name": "Circle Internet Financial (Pre-IPO)",
    "category": "credit_fin",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "USDC Global Stablecoin Sovereign Issuer: Issuer of USDC ($50B+ circulation backed 1:1 with US Treasuries and cash), powering on-chain programmable settlement and Agentic AI micro-transactions.",
    "tags": [
      "Credit Cards & FinTech",
      "USDC Stablecoin",
      "Pre-IPO Secondary Market",
      "Agentic AI Payments"
    ],
    "isPinned": false
  },
  {
    "symbol": "MP",
    "name": "MP Materials Corp.",
    "category": "energy",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Sole Western producer and processor of critical Rare Earth Elements (NdPr) at Mountain Pass, delivering essential permanent magnets for AI robotics, defense electronics, wind turbines, and EV drivetrains.",
    "tags": [
      "Critical Minerals",
      "Rare Earth Elements",
      "Mountain Pass",
      "Permanent Magnets",
      "Defense Supply Chain",
      "High Asymmetry"
    ],
    "isPinned": false,
    "asymmetryPotentialStars": 4.5
  },
  {
    "symbol": "ALAB",
    "name": "Astera Labs, Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Fabless pioneer in purpose-built AI connectivity solutions, developing high-speed PCIe Gen 5/6, CXL retimers (Aries), fabric switches (Scorpio), and smart cable modules (Taurus) resolving hyperscale AI accelerator bottlenecks.",
    "tags": [
      "AI Infrastructure",
      "PCIe / CXL Retimers",
      "Scorpio Fabric Switches",
      "Hyperscale Interconnects",
      "Super sonic Tsunami",
      "Stack Level 2"
    ],
    "isPinned": false,
    "asymmetryPotentialStars": 4.8
  },
  {
    "symbol": "AMTM",
    "name": "Amentum Holdings, Inc.",
    "category": "ai_infra",
    "price": 0,
    "change": 0,
    "changePercent": 0,
    "quotePending": true,
    "sparkline": [],
    "history": {
      "1D": [],
      "1W": [],
      "1M": [],
      "1Y": [],
      "ALL": []
    },
    "marketCap": "",
    "high52": 0,
    "low52": 0,
    "volume": "",
    "description": "Global engineering and advanced technology solutions partner to the U.S. Federal Government, allied defense forces, and critical infrastructure enterprises. Formed via the transformational merger with Jacobs' Critical Mission Solutions (CMS) and Cyber & Intelligence businesses.",
    "tags": [
      "AI Infrastructure",
      "Defense & Intelligence",
      "Government Services",
      "Critical Infrastructure",
      "Space Mission Support",
      "Nuclear & Clean Energy",
      "High Asymmetry"
    ],
    "isPinned": false,
    "asymmetryPotentialStars": 4.6
  }
];

export const STOCK_NEWS_FEED: StockNews[] = [
  {
    "id": "news_amtm_1",
    "title": "Amentum (AMTM) Secures Landmark Federal Engineering & Defense Tech Modernization Contracts Post-Merger",
    "source": "Defense News & Reuters",
    "timeAgo": "3m ago",
    "url": "https://www.amentum.com",
    "relatedSymbol": "AMTM",
    "sentiment": "positive"
  },
  {
    "id": "news_mp_1",
    "title": "MP Materials Scales Mountain Pass NdPr Refining and Downstream Magnetics Production for Defense and AI Robotics",
    "source": "Bloomberg & Mining Journal",
    "timeAgo": "6m ago",
    "url": "https://mpmaterials.com",
    "relatedSymbol": "MP",
    "sentiment": "positive"
  },
  {
    "id": "news_alab_1",
    "title": "Astera Labs Accelerates PCIe Gen 6 and Scorpio Fabric Switch Deployments for Hyperscale AI Compute Clusters",
    "source": "SemiAnalysis & EE Times",
    "timeAgo": "15m ago",
    "url": "https://www.asteralabs.com",
    "relatedSymbol": "ALAB",
    "sentiment": "positive"
  },
  {
    "id": "news_coin_1",
    "title": "Coinbase Launches AgentKit Enabling AI Agents to Autonomously Execute On-Chain USDC Payments on Base",
    "source": "CoinDesk & Bloomberg Crypto",
    "timeAgo": "4m ago",
    "url": "https://www.coinbase.com",
    "relatedSymbol": "COIN",
    "sentiment": "positive"
  },
  {
    "id": "news_hood_1",
    "title": "Robinhood Expands 24-Hour Market Operations and Accelerates AI-Powered Portfolio Intelligence",
    "source": "Sherwood News & Wall Street Journal",
    "timeAgo": "12m ago",
    "url": "https://robinhood.com",
    "relatedSymbol": "HOOD",
    "sentiment": "positive"
  },
  {
    "id": "news_strip_1",
    "title": "Stripe Surpasses $1.4T TPV Run-Rate and Launches Stripe Agent Toolkit for Autonomous LLM Commerce",
    "source": "Fintech Times & TechCrunch",
    "timeAgo": "8m ago",
    "url": "https://stripe.com",
    "relatedSymbol": "STRIP",
    "sentiment": "positive"
  },
  {
    "id": "news_msft_1",
    "title": "Microsoft and Constellation Energy Announce Landmark Three Mile Island Restart Deal",
    "source": "Bloomberg Technology",
    "timeAgo": "10m ago",
    "url": "https://www.microsoft.com",
    "relatedSymbol": "MSFT",
    "sentiment": "positive"
  },
  {
    "id": "news_orcl_1",
    "title": "Oracle Cloud Infrastructure Books Record Multi-Gigawatt AI Supercluster Capacity",
    "source": "Cloud Infrastructure Digest",
    "timeAgo": "22m ago",
    "url": "https://www.oracle.com",
    "relatedSymbol": "ORCL",
    "sentiment": "positive"
  },
  {
    "id": "news_vrt_1",
    "title": "Vertiv Sees Exponential Demand for Direct-to-Chip Liquid Cooling for Blackwell Racks",
    "source": "Data Center Dynamics",
    "timeAgo": "35m ago",
    "url": "https://www.vertiv.com",
    "relatedSymbol": "VRT",
    "sentiment": "positive"
  },
  {
    "id": "news_etn_1",
    "title": "Eaton Corporation Expands Transformer and Power Distribution Manufacturing Capacity",
    "source": "Electrical Market Review",
    "timeAgo": "48m ago",
    "url": "https://www.eaton.com",
    "relatedSymbol": "ETN",
    "sentiment": "positive"
  }
];
