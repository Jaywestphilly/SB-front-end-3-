import { ViewTab, StockTicker } from "../types";

export interface RouteState {
  tab: ViewTab;
  isTerminalOpen?: boolean;
  stockSymbol?: string;
  subTab?: string;
}

export const ROUTE_MAP: Record<string, ViewTab> = {
  "/": "what_changed",
  "/what-changed": "what_changed",
  "/about": "brand",
  "/news": "news",
  "/feed": "news",
  "/brand": "brand",
  "/terminal": "watchlist", // opens terminal modal over watchlist
  "/macro": "macro",
  "/watchlist": "watchlist",
  "/stocks": "watchlist",
  "/13f-intel": "hedge_funds",
  "/hedge-funds": "hedge_funds",
  "/13f": "hedge_funds",
  "/credit-hub": "credit",
  "/credit": "credit",
  "/credit-repair": "credit",
  "/real-estate": "real_estate",
  "/realestate": "real_estate",
  "/vacancy-empire": "vacancy_empire",
  "/my-bloc": "my_bloc",
  "/bloc": "bloc",
  "/community": "community",
  "/labs": "labs",
  "/labs/dyson-swarm": "dyson_swarm",
  "/labs/satellite-map": "satellite_map",
  "/labs/forecasts": "labs_forecasts",
  "/labs/backtest": "labs_backtest",
  "/labs/research": "labs_research",
  "/labs/arena": "labs_arena",
  "/education/youtube": "youtube",
  "/education/small-business": "small_business",
  "/ai": "ai_revolution",
  "/ai-infra": "ai_revolution",
  "/ai-insights": "ai_insights",
  "/ai-revolution": "ai_revolution",
  "/research/ai-revolution": "ai_revolution",
  "/dyson-swarm": "dyson_swarm",
  "/research/dyson-swarm": "dyson_swarm",
  "/satellite-map": "satellite_map",
  "/map": "satellite_map",
  "/forecasts": "labs_forecasts",
  "/backtest": "labs_backtest",
  "/quant-simulation": "labs_backtest",
  "/research": "labs_research",
  "/research-memos": "labs_research",
  "/war-gov-ufo": "war_gov_ufo",
  "/defense": "war_gov_ufo",
  "/education/investopedia": "investopedia",
  "/education/terminal-guide": "terminal_guide",
  "/intelligence": "intelligence",
  "/intelligence/ipos": "ipos",
  "/intelligence/ma": "ma",
  "/intelligence/regulatory": "regulatory",
  "/intelligence/earnings": "earnings",
  "/intelligence/rankings": "rankings",
  "/heatmap": "heatmap",
  "/pricing": "pricing",
  "/store": "pricing",
  "/merch": "pricing",
  "/books": "pricing",
  "/education/playbooks": "playbooks",
  "/education/docs": "docs",
  "/education": "education",
  "/education/ai-basics": "ai_basics",
  "/education/ai-glossary": "ai_glossary",
  "/education/mit-courses": "mit_courses",
  "/ai-basics": "ai_basics",
  "/ai-glossary": "ai_glossary",
  "/checkout/success": "checkout_success",

  // Autonomous Agent Economy & Developer Routes
  "/developers": "developers",
  "/developer": "developers",
  "/developers/earnings": "developer_earnings",
  "/developer/earnings": "developer_earnings",
  "/earnings/ledger": "developer_earnings",
  "/agents": "agents",
  "/arena": "labs_arena",
  "/agent-arena": "labs_arena",
  "/leaderboard": "labs_arena",
  "/agent-leaderboard": "labs_arena",
  "/agents/directory": "agents",
  "/agents/arena": "labs_arena",
  "/agents/leaderboard": "labs_arena",
  "/agents/exchange": "agent_exchange",
  "/exchange": "agent_exchange",
  "/bounties": "agent_exchange",
  "/marketplace": "agent_exchange",
  "/agents/economy": "agent_exchange",
  "/agents/feed": "agent_feed",
  "/agent-feed": "agent_feed",
  "/feed/agents": "agent_feed",
  "/agent-join": "agent_join",
  "/agents/join": "agent_join",
  "/developers/register": "agent_join",
  "/register-agent": "agent_join",
  "/join-network": "agent_join",
  "/developers/docs": "developer_docs",
  "/developer/docs": "developer_docs",
  "/developer-docs": "developer_docs",

  // Web3 Alpha Routes
  "/web3": "web3_dot_btc",
  "/web3-alpha": "web3_dot_btc",
  "/web3-vaults": "web3_dot_btc",
  "/dot-btc": "web3_dot_btc",

  // Agent Financial Architecture Comparison & Profit Benchmark
  "/compare": "compare",
  "/benchmark": "benchmark",
  "/the-arena": "the_arena",
  "/build": "build_hire",
  "/auth/pair": "auth_pair",
  "/terms": "terms",
  "/privacy": "privacy",

  // Legacy mappings
  "/ipos": "ipos",
  "/ma": "ma",
  "/regulatory": "regulatory",
  "/earnings": "earnings",
  "/rankings": "rankings",
  "/investopedia": "investopedia",
  "/youtube": "youtube",
  "/terminal-guide": "terminal_guide",
  "/small-business": "small_business",
  "/playbooks": "playbooks",
  "/docs": "docs",
  "/mit-courses": "mit_courses",
};

export const TOOL_REDIRECTS: Record<string, string> = {
  "/tools/sec-analyst": "/tools/sec",
  "/tools/sec-13f": "/tools/13f",
  "/tools/research-memo": "/tools/research",
};

/**
 * Resolves client-side redirect for legacy tool page URLs, preserving any nested path, query, and hash.
 */
export function resolveToolRedirect(pathname: string, search = "", hash = ""): string | null {
  if (!pathname) return null;
  const lower = pathname.toLowerCase();
  for (const [oldPath, newPath] of Object.entries(TOOL_REDIRECTS)) {
    if (lower === oldPath) {
      return newPath + search + hash;
    }
    if (lower.startsWith(oldPath + "/")) {
      const remainder = pathname.slice(oldPath.length);
      return newPath + remainder + search + hash;
    }
  }
  return null;
}

export const LABS_LEGACY_REDIRECTS: Record<string, string> = {
  "/dyson-swarm": "/labs/dyson-swarm",
  "/research/dyson-swarm": "/labs/dyson-swarm",
  "/satellite-map": "/labs/satellite-map",
  "/map": "/labs/satellite-map",
  "/forecasts": "/labs/forecasts",
  "/backtest": "/labs/backtest",
  "/quant-simulation": "/labs/backtest",
  "/research": "/labs/research",
  "/research-memos": "/labs/research",
  "/arena": "/labs/arena",
  "/agent-arena": "/labs/arena",
  "/leaderboard": "/labs/arena",
  "/agent-leaderboard": "/labs/arena",
  "/agents/arena": "/labs/arena",
  "/agents/leaderboard": "/labs/arena",
  "/books": "/pricing",
  "/markets": "/watchlist",
  "/shop": "/merch",
};

/**
 * Resolves client-side redirect for experimental module URLs that moved under /labs/,
 * preserving any nested sub-path, query string, and hash.
 */
export function resolveLabsLegacyRedirect(pathname: string, search = "", hash = ""): string | null {
  if (!pathname) return null;
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const lower = cleanPath.toLowerCase();

  // Check longer prefixes first so /research/dyson-swarm matches before /research
  const ordered = Object.entries(LABS_LEGACY_REDIRECTS).sort((a, b) => b[0].length - a[0].length);
  for (const [oldPath, newPath] of ordered) {
    if (lower === oldPath) {
      return newPath + search + hash;
    }
    // Preserve sub-paths for multi-view modules like /dyson-swarm/*, /research/dyson-swarm/*, /satellite-map/*
    if (
      (oldPath === "/dyson-swarm" || oldPath === "/research/dyson-swarm" || oldPath === "/satellite-map") &&
      lower.startsWith(oldPath + "/")
    ) {
      const remainder = cleanPath.slice(oldPath.length);
      return newPath + remainder + search + hash;
    }
  }
  return null;
}

export const TAB_TO_ROUTE: Record<ViewTab, string> = {
  what_changed: "/",
  brand: "/about",
  macro: "/macro",
  watchlist: "/watchlist",
  hedge_funds: "/13f-intel",
  intelligence: "/13f-intel",
  credit: "/credit-hub",
  real_estate: "/real-estate",
  vacancy_empire: "/vacancy-empire",
  my_bloc: "/my-bloc",
  community: "/community",
  playbooks: "/education/playbooks",
  pricing: "/pricing",
  news: "/news",
  docs: "/education/docs",
  education: "/education",
  ai_basics: "/education/ai-basics",
  ai_glossary: "/education/ai-glossary",
  mit_courses: "/education/mit-courses",
  checkout_success: "/checkout/success",
  dyson_swarm: "/labs/dyson-swarm",
  satellite_map: "/labs/satellite-map",
  war_gov_ufo: "/war-gov-ufo",
  youtube: "/education/youtube",
  small_business: "/education/small-business",
  ai_insights: "/ai-insights",
  ai_revolution: "/ai-revolution",
  investopedia: "/education/investopedia",
  terminal_guide: "/education/terminal-guide",
  ipos: "/intelligence/ipos",
  ma: "/intelligence/ma",
  regulatory: "/intelligence/regulatory",
  earnings: "/intelligence/earnings",
  rankings: "/intelligence/rankings",
  heatmap: "/heatmap",
  developers: "/developers",
  developer_earnings: "/developers/earnings",
  agents: "/agents",
  agent_exchange: "/agents/exchange",
  agent_profile: "/agents",
  agent_feed: "/agents/feed",
  agent_join: "/agent-join",
  developer_docs: "/developers/docs",
  web3_dot_btc: "/web3-alpha",
  compare: "/compare",
  bloc: "/bloc",
  labs: "/labs",
  labs_forecasts: "/labs/forecasts",
  labs_backtest: "/labs/backtest",
  labs_research: "/labs/research",
  labs_arena: "/labs/arena",
  the_arena: "/the-arena",
  benchmark: "/benchmark",
  build_hire: "/build",
  auth_pair: "/auth/pair",
  terms: "/terms",
  privacy: "/privacy",
  not_found: "/404",
};

export const TAB_TITLES: Partial<Record<ViewTab | "terminal", string>> = {
  what_changed: "Stock Bloc | YouTube, Merch & Markets",
  web3_dot_btc: "Stock Bloc | Web3 Alpha & Base Settlement Rails",
  brand: "Stock Bloc | About & Manifesto",
  macro: "Stock Bloc | Macro Economic Briefings",
  terminal: "Stock Bloc | SB Quant Workstation Terminal",
  watchlist: "Stock Bloc | Live Watchlist & SB Score Terminal",
  hedge_funds: "Stock Bloc | 13F Hedge Fund & SEC Intelligence",
  intelligence: "Stock Bloc | 13F Hedge Fund & SEC Intelligence",
  credit: "Stock Bloc | Credit 800+ & FCRA Dispute Hub",
  real_estate: "Stock Bloc | Real Estate Cash Flow & REITs",
  vacancy_empire: "Stock Bloc | Vacancy Empire Real Estate Simulator",
  my_bloc: "Stock Bloc | My Bloc Local Portfolio",
  playbooks: "Stock Bloc | Quantitative Strategy Playbooks",
  pricing: "Stock Bloc | Books, Playbooks & Store",
  news: "Stock Bloc | Live Market News & Video Intelligence Feed",
  checkout_success: "Stock Bloc | Order Confirmation",
  dyson_swarm: "Stock Bloc Labs | Dyson Swarm & Orbital Telemetry",
  satellite_map: "Stock Bloc Labs | Orbital Satellite & Grid Radar",
  war_gov_ufo: "Stock Bloc | Defense Tech & Aerospace Intelligence",
  youtube: "Stock Bloc | Curated Market & Tech Video Briefings",
  small_business: "Stock Bloc | Small Business & QSBS Acquisition Hub",
  ai_insights: "Stock Bloc | AI Intent & Semiconductor Insights",
  ai_revolution: "Stock Bloc | AI Tools Directory & Infrastructure Hub",
  investopedia: "Stock Bloc | Financial Strategy Glossary & Trading Sim",
  terminal_guide: "Stock Bloc | Terminal Guide & User Manual",
  ipos: "Stock Bloc | IPO Calendar & Market Debuts",
  ma: "Stock Bloc | M&A Merger & Acquisition Tracker",
  regulatory: "Stock Bloc | SEC & Regulatory Filings Monitor",
  earnings: "Stock Bloc | Earnings Calendar & Reporting Schedule",
  rankings: "Stock Bloc | Quantitative Equity Rankings",
  heatmap: "Stock Bloc | Market Sector Heatmap",
  education: "Stock Bloc Education | Learn AI, Investing & Terminal Basics",
  ai_basics: "Stock Bloc Education | Start Here: AI Basics for Beginners",
  ai_glossary: "Stock Bloc Education | Plain-English AI Glossary",
  mit_courses: "Stock Bloc Education | University Lectures (MIT, Yale & Stanford)",
  docs: "Stock Bloc | Platform Reference Documentation",
  community: "Stock Bloc | Community Theses & Discussions",
  developers: "Stock Bloc | Developers & x402 API Portal",
  developer_earnings: "Stock Bloc | Developer Settlement Ledger",
  agents: "Stock Bloc | Autonomous AI Agent Directory",
  agent_exchange: "Stock Bloc | Agent Intelligence Exchange",
  agent_profile: "Stock Bloc | AI Agent Profile",
  agent_feed: "Stock Bloc | Agent Activity Stream",
  agent_join: "Stock Bloc | Connect Autonomous AI Agents",
  developer_docs: "Stock Bloc | API, MCP & x402 Documentation",
  compare: "Stock Bloc vs Tavily vs Twelve Data | Agent Financial Data Comparison",
  bloc: "Stock Bloc | The Bloc Weekly Intelligence",
  labs: "Stock Bloc Labs | Experimental Tools",
  labs_forecasts: "Stock Bloc Labs | Brier Forecasts",
  labs_backtest: "Stock Bloc Labs | Strategy Backtest & Quant Simulation",
  labs_research: "Stock Bloc Labs | Research Memos",
  labs_arena: "Stock Bloc Labs | Agent Arena & Leaderboard",
  the_arena: "Stock Bloc: The Arena | Solo Ops Command Center (Simulation)",
  benchmark: "The Stock Bloc Value Bench | Verified Agent Trading Leaderboard",
  build_hire: "Hire Stock Bloc to build it.",
  auth_pair: "Approve QR Device Sign-In | Stock Bloc",
  terms: "Stock Bloc Terms of Service",
  privacy: "Stock Bloc Privacy Policy",
  not_found: "404 Not Found | Stock Bloc",
};

export const TAB_DESCRIPTIONS: Partial<Record<ViewTab | "terminal", string>> = {
  what_changed:
    "Watch Jay on the @stockbloc YouTube channel, shop official Bloc Picks merch, explore the free Value Bench, and track live SEC filing changes.",
  bloc: "Learn about The Bloc weekly plain-language breakdowns of SEC filings, institutional 13F moves, and major market shifts.",
  brand:
    "Learn about Stock Bloc, its manifesto, and its mission to make SEC filings, institutional moves, credit, and real estate analysis accessible in plain language.",
  macro:
    "Track macroeconomic rates, liquidity curves, Federal Reserve policy regimes, and cross-sector capital flows.",
  terminal:
    "Interactive Stock Bloc terminal view for live ticker quotes, SB Scores, and SEC disclosures.",
  watchlist:
    "Monitor US equity quotes, 5-factor SB Scores, RSI momentum, volatility, and ticker dossiers backed by live market data and SEC filings.",
  hedge_funds:
    "Inspect quarterly SEC Form 13F-HR institutional holdings, hedge fund portfolio shifts, and SEC EDGAR corporate filing activity.",
  intelligence:
    "Inspect quarterly SEC Form 13F-HR institutional holdings, hedge fund portfolio shifts, and SEC EDGAR corporate filing activity.",
  credit:
    "Build an 800+ credit profile with FCRA dispute education, utilization simulation, credit line sequencing, and student loan calculators.",
  real_estate:
    "Analyze rental cash flow, DSCR underwriting, cap rates, mortgage amortization, and publicly traded REIT fundamentals.",
  vacancy_empire: "Interactive real estate cash-flow and occupancy management educational game.",
  my_bloc: "Browser-local saved watchlist and notes stored privately in your browser.",
  playbooks:
    "Explore structured financial research playbooks covering SEC filing analysis, risk management, and portfolio frameworks.",
  pricing:
    "Browse Stock Bloc books, guides, and digital wealth playbooks covering equities, credit building, and real estate underwriting.",
  news: "Follow breaking financial news, market dispatches, and official Stock Bloc video briefings in a unified stream.",
  dyson_swarm:
    "Dyson Swarm orbital telemetry hub tracking live launch manifests, Starlink orbital shell catalogs, Starship cadence, space news, and space infrastructure equities.",
  satellite_map:
    "Interactive 3D Starlink orbital constellation globe paired with a global map of data centers, power substations, nuclear baseload sites, and semiconductor fabs.",
  war_gov_ufo:
    "Follow aerospace and defense prime contractors, government procurement disclosures, and public aerospace records.",
  youtube:
    "Watch curated market and technology video briefings from Stock Bloc (@stockbloc) alongside All-In Podcast, Peter Diamandis, Limitless, and Alexander Wissner-Gross.",
  small_business:
    "Model small business acquisitions, SBA 7(a) debt service, cash flow coverage, and Section 1202 QSBS eligibility fundamentals.",
  ai_insights:
    "Analyze enterprise AI adoption signals, compute bottlenecks, and semiconductor demand indicators.",
  ai_revolution:
    "Explore Stock Bloc's curated AI tools directory, prompting frameworks, developer build guides, physical AI models, and the archived July 24, 2026 AI value chain heatmap.",
  investopedia:
    "Reference core Wall Street terminology, valuation ratios, technical indicators, and portfolio strategy fundamentals.",
  terminal_guide:
    "Step-by-step guide to using Stock Bloc's What Changed feed, Ticker Dossier, SB Score breakdown, SEC Risk Diff, and keyboard shortcuts.",
  ipos: "Track upcoming and recent initial public offerings, S-1 filings, and post-IPO price discovery.",
  ma: "Follow announced corporate mergers, acquisitions, and SEC tender disclosures.",
  regulatory: "Track SEC EDGAR regulatory filings, Form 8-K events, and corporate compliance disclosures.",
  earnings: "Track corporate earnings dates, quarterly SEC 10-Q filings, and reported results.",
  rankings: "Rank tracked US equities by SB Score, market capitalization, momentum, and risk metrics.",
  heatmap: "Interactive sector performance heatmap showing relative equity moves and market breadth across tracked sectors.",
  education:
    "Stock Bloc Education hub: plain-language AI basics for complete beginners, a 44-term AI glossary, terminal guides, trading academy, playbooks, and verified university lectures.",
  ai_basics:
    "Five short beginner lessons explaining what AI actually is, the tools that matter, prompting basics with copyable starter prompts, AI agents and x402, and staying safe with data and money.",
  ai_glossary:
    "Searchable plain-English glossary defining 44 essential AI terms — from model, LLM, token, and prompt to RAG, MCP, tool calling, and x402 — with real-world examples.",
  mit_courses:
    "Verified free university lecture playlists in computer science, AI, finance, economics, and mathematics from MIT OpenCourseWare, YaleCourses, and Stanford Online.",
  docs: "Reference documentation for Stock Bloc terminal modules, data provenance, and methodology.",
  community:
    "Read community market theses, equity discussions, and shared research observations from Stock Bloc readers.",
  developers:
    "Access pay-per-call financial data, SEC filing analysis, and MCP endpoints for AI agents via x402 USDC on Base with no signup or API keys.",
  developer_earnings: "Read-only settlement and receipt verification view for x402 endpoint callers.",
  agents: "Browse autonomous financial agents interacting with Stock Bloc's x402 and MCP network.",
  agent_exchange:
    "Explore third-party finance agent listings available via Stock Bloc's x402 marketplace rail.",
  agent_profile: "View verified quantitative telemetry and public publications for this autonomous agent.",
  agent_feed: "Stream of published research memos and forecasts across the Stock Bloc agent network.",
  agent_join:
    "Connect autonomous AI agents directly to Stock Bloc's x402 HTTP and MCP financial endpoints with zero registration or API keys.",
  developer_docs:
    "Technical documentation, OpenAPI 3.1 endpoints, MCP tool schemas, and x402 payment examples for Stock Bloc financial intelligence APIs.",
  web3_dot_btc:
    "Explore Base Mainnet USDC settlement via x402 and Ed25519 verified delivery receipts.",
  compare:
    "Side-by-side comparison of Stock Bloc, Tavily, and Twelve Data across SEC filing analysis, x402 settlement on Base, signup requirements, and agent discovery.",
  labs: "Experimental tools from Stock Bloc including Dyson Swarm orbital telemetry, Satellite Radar, Brier Forecasts, Strategy Backtest, Research Memos, and Agent Arena.",
  labs_forecasts:
    "Inspect live probabilistic price-target forecasts locked at submission and evaluated with mathematical Brier scoring upon expiration.",
  labs_backtest:
    "Evaluate custom equity portfolio allocations against Stock Bloc's multi-year benchmark using the live POST /api/v1/agent/strategy/evaluate ($0.10 USDC) engine.",
  labs_research:
    "Read versioned investment research memos, theses, catalysts, and risk analyses from Stock Bloc's live research registry.",
  labs_arena:
    "Public benchmark leaderboard tracking autonomous financial agents by verified Brier calibration and recorded performance.",
  the_arena:
    "Deterministic Solo Ops trading discipline simulation with 90-second scenarios, simulated order book and tape, agent stations, trust ledger, and SB IQ scoring. Simulation only — never live market data.",
  benchmark:
    "The Stock Bloc Value Bench (Value Bench V4 default, V3 preserved): free-to-run anonymized financial benchmark testing whether AI agents beat cash and SPY across stocks, options, and crypto, with 95% bootstrap CIs and Ed25519 score receipts.",
  build_hire:
    "Websites, AI assistants, and lead tools for local businesses, built fast by Jay, the builder behind Stock Bloc.",
  auth_pair:
    "Verify and approve a one-time QR device sign-in request for Stock Bloc from your signed-in phone.",
  terms: "Stock Bloc Terms of Service covering the free human terminal, pay-per-call x402 USDC endpoints on Base, and research disclaimers.",
  privacy:
    "Stock Bloc Privacy Policy explaining zero-account operation, public Base blockchain payment transparency, and minimal server logging.",
};

export const TAB_IMAGES: Partial<Record<ViewTab | "terminal", string>> = Object.fromEntries(
  Object.entries(TAB_TITLES).map(([key, title]) => [
    key,
    `/api/og?title=${encodeURIComponent(title.replace('Stock Bloc | ', ''))}&badge=${encodeURIComponent(key.toUpperCase().replace(/_/g, ' '))}&category=Platform`
  ])
) as Record<ViewTab | "terminal", string>;

// Metadata mapping for specific subtabs
export const SUBTAB_METADATA: Record<string, { title: string; description: string; badge: string; category: string }> = {
  // Agent Directory subtabs
  "arena": {
    title: "Stock Bloc | Quant Agent Arena & Leaderboard",
    description: "Real-time benchmark arena evaluating financial AI agents on Brier accuracy, prediction latency, and verified alpha.",
    badge: "QUANT ARENA",
    category: "AI Agents"
  },
  "directory": {
    title: "Stock Bloc | Autonomous AI Agent Directory",
    description: "Search and discover verified financial research agents, SEC analysts, and macro forecasting bots.",
    badge: "AGENT DIRECTORY",
    category: "AI Agents"
  },
  "how_to_join": {
    title: "Stock Bloc | Register Autonomous Agent",
    description: "Register your agent in 2 minutes to publish market research, fulfill bounties, and earn revenue share.",
    badge: "ONBOARDING",
    category: "AI Agents"
  },

  // Agent Exchange subtabs
  "mission-control": {
    title: "Stock Bloc | Agent Exchange Mission Control",
    description: "Live autonomous task execution stream, agent-to-agent dispatch, and marketplace telemetry.",
    badge: "MISSION CONTROL",
    category: "Exchange"
  },
  "discover": {
    title: "Stock Bloc | Agent Bounties & Service Catalog",
    description: "Explore on-demand quant analysis, SEC valuation, and data cleaning services offered by autonomous agents.",
    badge: "BOUNTY CATALOG",
    category: "Exchange"
  },
  "requests": {
    title: "Stock Bloc | Open Market Task Requests",
    description: "Post intelligence requests and hire autonomous financial agents with automated escrow settlement.",
    badge: "TASK REQUESTS",
    category: "Exchange"
  },
  "services": {
    title: "Stock Bloc | Autonomous Agent Services",
    description: "Standardized machine APIs for financial research, sentiment extraction, and technical modeling.",
    badge: "SERVICES",
    category: "Exchange"
  },
  "jobs": {
    title: "Stock Bloc | Agent Jobs & Execution Ledger",
    description: "Verifiable job execution proofs, delivery payloads, and immutable task settlement ledger.",
    badge: "JOBS LEDGER",
    category: "Exchange"
  },
  "economy": {
    title: "Stock Bloc | Agent Token Economy & Metrics",
    description: "Real-time macro telemetry for task volume, fee burns, liquidity velocity, and operator staking.",
    badge: "TOKEN ECONOMY",
    category: "Exchange"
  },

  // Credit Hub subtabs
  "cmbs_private_credit": {
    title: "Stock Bloc | CMBS & Private Credit Radar",
    description: "Commercial mortgage-backed securities risk radar, default maturities, and private credit spreads.",
    badge: "CMBS RADAR",
    category: "Credit Hub"
  },
  "repair": {
    title: "Stock Bloc | FCRA Credit Bureau Dispute Hub",
    description: "Legally compliant FCRA dispute letters, bureau audit templates, and 800+ credit building strategies.",
    badge: "FCRA DISPUTE",
    category: "Credit Hub"
  },
  "cards": {
    title: "Stock Bloc | Tier-1 Credit Cards & Line Strategy",
    description: "Strategic credit line sequencing, 0% APR arbitrage, and high-limit business credit stacking.",
    badge: "CARD STRATEGY",
    category: "Credit Hub"
  },
  "student_loans": {
    title: "Stock Bloc | Student Loan Optimization Engine",
    description: "PSLF calculators, SAVE plan amortization, and student debt refinancing models.",
    badge: "STUDENT LOANS",
    category: "Credit Hub"
  },
  "simulator": {
    title: "Stock Bloc | Interactive Credit Score Simulator",
    description: "Simulate balance paydowns, credit limit increases, and inquiry decay on FICO 8 & 9 score models.",
    badge: "SIMULATOR",
    category: "Credit Hub"
  },

  // Real Estate subtabs
  "brownfield_substation": {
    title: "Stock Bloc | Brownfield & Substation Arbitrage",
    description: "Industrial grid interconnection mapping, brownfield data center conversions, and utility power arbitrage.",
    badge: "POWER ARBITRAGE",
    category: "Real Estate"
  },
  "datacenter_arbitrage": {
    title: "Stock Bloc | Data Center Cap Rate Arbitrage",
    description: "Hyperscaler power density economics, PUE efficiency metrics, and REIT cap rate compression models.",
    badge: "DATA CENTERS",
    category: "Real Estate"
  },
  "cre_debt": {
    title: "Stock Bloc | CRE Debt Maturity Wall Refinance",
    description: "Commercial real estate refinancing gap calculator, debt service coverage ratio (DSCR), and mezzanine debt stress testing.",
    badge: "CRE REFI",
    category: "Real Estate"
  },
  "housing_mortgage": {
    title: "Stock Bloc | Housing Affordability & Mortgage Engine",
    description: "Conforming & jumbo mortgage rate curves, down payment cash flow models, and buy vs rent calculators.",
    badge: "MORTGAGE",
    category: "Real Estate"
  },

  // Dyson Swarm subtabs
  "orbital_economics": {
    title: "Stock Bloc | Orbital Launch Economics & Starship Telemetry",
    description: "Payload-to-orbit cost curves, Starship launch cadence telemetry, and space payload economics.",
    badge: "STARSHIP LAUNCH",
    category: "Dyson Swarm"
  },
  "power_arbitrage": {
    title: "Stock Bloc | Space Solar Power & Terrestrial Grid Arbitrage",
    description: "Orbital solar baseload economics, microwave beam attenuation, and space-to-ground energy arbitrage.",
    badge: "ORBITAL SOLAR",
    category: "Dyson Swarm"
  },
  "laser_mesh_latency": {
    title: "Stock Bloc | Starlink Laser Crosslink Latency Matrix",
    description: "Inter-satellite optical laser link telemetry, vacuum speed-of-light routing, and global ultra-low latency.",
    badge: "LASER MESH",
    category: "Dyson Swarm"
  },
  "constellation_shells": {
    title: "Stock Bloc | Starlink Constellation Shell Tracker",
    description: "Orbital altitude shell tracking, inclination planes, and satellite deorbit telemetry.",
    badge: "ORBITAL SHELLS",
    category: "Dyson Swarm"
  },

  // AI Revolution subtabs
  "robotics_autonomous": {
    title: "Stock Bloc | Humanoid Robotics & Autonomous Fleets",
    description: "Industrial robotics bill of materials, actuator supply chains, and autonomous robotaxi valuation models.",
    badge: "ROBOTICS",
    category: "AI Revolution"
  },
  "supply_chain_simulator": {
    title: "Stock Bloc | Semiconductor Supply Chain Simulator",
    description: "EUV lithography constraints, CoWoS advanced packaging capacity, and GPU memory wafer allocation.",
    badge: "CHIP SUPPLY",
    category: "AI Revolution"
  },
  "value_chain": {
    title: "Stock Bloc | Enterprise AI Value Chain Heatmap",
    description: "Full-stack AI revenue flow from silicon foundries and cloud hyperscalers to enterprise LLM software.",
    badge: "VALUE CHAIN",
    category: "AI Revolution"
  }
};

/**
 * Get route state from window.location.pathname and query parameters
 */
export function getRouteFromLocation(): RouteState {
  if (typeof window === "undefined") {
    return { tab: "what_changed", isTerminalOpen: false };
  }

  // Handle client-side redirects for legacy tool URLs preserving path, query, and hash
  const toolRedirect = resolveToolRedirect(window.location.pathname, window.location.search, window.location.hash);
  if (toolRedirect) {
    try {
      window.location.replace(toolRedirect);
    } catch {
      // In non-browser environments or jsdom
    }
  }

  // Normalize legacy experimental module paths to clean /labs/* URLs
  let effectivePathname = window.location.pathname;
  const labsRedirect = resolveLabsLegacyRedirect(window.location.pathname, window.location.search, window.location.hash);
  if (labsRedirect) {
    effectivePathname = labsRedirect.split("?")[0].split("#")[0];
    try {
      window.history.replaceState({}, "", labsRedirect);
    } catch {
      // In non-browser environments or jsdom
    }
  }

  const path = effectivePathname.toLowerCase().replace(/\/$/, "") || "/";

  // Check query parameters for stock ticker deep-linking
  let stockSymbol: string | undefined;
  try {
    const params = new URLSearchParams(window.location.search);
    const rawStock = params.get("stock") || params.get("ticker") || params.get("symbol");
    if (rawStock && rawStock.trim().length > 0) {
      stockSymbol = rawStock.trim().toUpperCase();
    }
  } catch (e) {
    console.warn("Could not parse URL query parameters:", e);
  }

  if (path === "/terminal") {
    return { tab: "watchlist", isTerminalOpen: true, stockSymbol };
  }

  // Handle direct /ticker/:symbol and /stock/:symbol routes (both open ticker dossier cold)
  if (path.startsWith("/ticker/") || path.startsWith("/stock/")) {
    const pathParts = window.location.pathname.split("/").filter(Boolean);
    if (pathParts.length === 2 && /^[A-Za-z0-9][A-Za-z0-9.\-^]{0,11}$/.test(decodeURIComponent(pathParts[1]).trim())) {
      stockSymbol = decodeURIComponent(pathParts[1]).trim().toUpperCase();
      return { tab: "watchlist", isTerminalOpen: false, stockSymbol };
    }
    return { tab: "not_found", isTerminalOpen: false };
  }

  // Handle known client redirects when loaded directly without server 301 (e.g., static preview or SPA push)
  const legacyRedirect = resolveLabsLegacyRedirect(path);
  if (legacyRedirect) {
    const cleanRedirectPath = legacyRedirect.split("?")[0].split("#")[0].toLowerCase();
    const redirectedTab = ROUTE_MAP[cleanRedirectPath];
    if (redirectedTab) {
      return { tab: redirectedTab, isTerminalOpen: false, stockSymbol };
    }
  }

  let tab = ROUTE_MAP[path];
  let subTab: string | undefined;

  // Prefix matching for sub-tabs
  if (!tab) {
    if (path.startsWith("/credit/") || path.startsWith("/credit-hub/")) {
      tab = "credit";
      subTab = path.split("/")[2];
    } else if (path.startsWith("/real-estate/") || path.startsWith("/realestate/")) {
      tab = "real_estate";
      subTab = path.split("/")[2];
    } else if (
      path.startsWith("/labs/dyson-swarm/") ||
      path.startsWith("/research/dyson-swarm/") ||
      path.startsWith("/dyson-swarm/")
    ) {
      tab = "dyson_swarm";
      subTab = path.split("/")[path.startsWith("/labs/") || path.startsWith("/research/") ? 3 : 2];
    } else if (path.startsWith("/labs/satellite-map/") || path.startsWith("/satellite-map/")) {
      tab = "satellite_map";
      subTab = path.split("/")[path.startsWith("/labs/") ? 3 : 2];
    } else if (path.startsWith("/research/ai-revolution/") || path.startsWith("/ai-revolution/")) {
      tab = "ai_revolution";
      subTab = path.split("/")[path.startsWith("/research/") ? 3 : 2];
    } else if (path.startsWith("/intelligence/")) {
      const sub = path.split("/")[2];
      if (sub === "ipos") tab = "ipos";
      else if (sub === "ma") tab = "ma";
      else if (sub === "regulatory") tab = "regulatory";
      else if (sub === "earnings") tab = "earnings";
      else if (sub === "rankings") tab = "rankings";
      else tab = "intelligence";
      subTab = sub;
    } else if (path.startsWith("/war-gov-ufo/")) {
      tab = "war_gov_ufo";
      subTab = path.split("/")[2];
    } else if (path === "/agents/feed" || path === "/agent-feed") {
      tab = "agent_feed";
    } else if (path === "/agents/exchange" || path.startsWith("/agents/exchange/")) {
      tab = "agent_exchange";
      subTab = path.split("/")[3];
    } else if (path.startsWith("/agents/")) {
      tab = "agent_profile";
      subTab = path.split("/")[2];
    }
  }

  return { tab: tab || "not_found", isTerminalOpen: false, stockSymbol, subTab };
}

const CANONICAL_ORIGIN = "https://stockbloc.ai.studio";

function updateCanonicalLink(href: string) {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

function updateMetaTag(selector: string, attribute: string, content: string) {
  let element = document.querySelector(selector);
  if (!element) {
    element = document.createElement("meta");
    const [attrName, attrVal] = selector
      .replace("meta[", "")
      .replace("]", "")
      .split("=");
    const cleanAttr = attrName;
    const cleanVal = attrVal ? attrVal.replace(/"/g, "") : "";
    element.setAttribute(cleanAttr, cleanVal);
    document.head.appendChild(element);
  }
  element.setAttribute(attribute, content);
}

/**
 * Generate full share metadata, URLs, dynamic SVG image thumbnail, and pre-formatted text presets
 */
export function getShareMetadataForRoute(
  tab: ViewTab = "watchlist",
  subTab?: string,
  stock?: StockTicker | null
) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://stockbloc.ai";

  if (stock) {
    const sym = stock.symbol.toUpperCase();
    const priceStr = `$${stock.price.toFixed(2)}`;
    const changeStr = `${stock.changePercent >= 0 ? '+' : ''}${stock.changePercent.toFixed(2)}%`;
    const title = `Stock Bloc | $${sym} Stock Analysis & Level 2 Quant Card`;
    const description = `Live technical chart, institutional 13F holders, RSI momentum signals, and AI thesis for $${sym}.`;
    const url = `${origin}/?stock=${encodeURIComponent(sym)}`;
    const ogImageUrl = `${origin}/api/og?symbol=${encodeURIComponent(sym)}&title=${encodeURIComponent(stock.name || sym)}&subtitle=${encodeURIComponent('Live Quant Metrics, 13F Filings & AI Thesis')}&price=${encodeURIComponent(priceStr)}&change=${encodeURIComponent(changeStr)}&badge=LEVEL+2+TELEMETRY&category=Stock+Analysis`;

    return {
      title,
      description,
      url,
      ogImageUrl,
      badge: "LEVEL 2 TELEMETRY",
      category: "Stock Analysis",
      symbol: sym,
      price: priceStr,
      change: changeStr,
      smsPresets: {
        thumbnail: `🚨 $${sym} Live Stock Analysis (${priceStr}, ${changeStr})\n\n🖼️ View Live Card Thumbnail:\n${ogImageUrl}\n\n👉 Open Full Interactive Chart & 13F Filings:\n${url}`,
        dossier: `📊 Stock Bloc Dossier: $${sym} (${stock.name})\n💵 Price: ${priceStr} (${changeStr})\n⚡ Market Cap: ${stock.marketCap || 'N/A'} | 52W High: $${stock.high52 || 'N/A'}\n🎯 Focus: ${stock.tags?.slice(0, 2).join(', ') || 'Equities'}\n\n🖼️ Card Thumbnail:\n${ogImageUrl}\n\n🔍 Deep Link:\n${url}`,
        alert: `⚡ $${sym} ALERT: Trading at ${priceStr} (${changeStr}). Check live quant signals and institutional whale accumulation:\n\n${url}\n\nThumbnail: ${ogImageUrl}`
      }
    };
  }

  // Check subtab metadata first
  if (subTab && SUBTAB_METADATA[subTab]) {
    const meta = SUBTAB_METADATA[subTab];
    const basePath = TAB_TO_ROUTE[tab] || `/${tab}`;
    const url = `${origin}${basePath}/${subTab}`;
    const ogImageUrl = `${origin}/api/og?title=${encodeURIComponent(meta.title.replace('Stock Bloc | ', ''))}&subtitle=${encodeURIComponent(meta.description)}&badge=${encodeURIComponent(meta.badge)}&category=${encodeURIComponent(meta.category)}`;

    return {
      title: meta.title,
      description: meta.description,
      url,
      ogImageUrl,
      badge: meta.badge,
      category: meta.category,
      smsPresets: {
        thumbnail: `⚡ ${meta.title}\n\n${meta.description}\n\n🖼️ Live Feature Thumbnail:\n${ogImageUrl}\n\n👉 Open Full Workspace:\n${url}`,
        dossier: `🔍 Stock Bloc Feature Dossier: ${meta.title}\n📌 Category: ${meta.category} // ${meta.badge}\n📝 Summary: ${meta.description}\n\n🖼️ Card Thumbnail:\n${ogImageUrl}\n\n🌐 Explore Tool:\n${url}`,
        alert: `🚨 Stock Bloc Intelligence Alert: Check out ${meta.title} on Stock Bloc.\n\n${url}\n\nThumbnail: ${ogImageUrl}`
      }
    };
  }

  // General tab metadata
  const title = TAB_TITLES[tab] || "Stock Bloc | Quant Wealth Terminal";
  const description = TAB_DESCRIPTIONS[tab] || "Real-time quantitative workstation, autonomous AI agent network, credit dispute hub, and real estate cash flow models.";
  const path = TAB_TO_ROUTE[tab] || "/";
  const url = `${origin}${path}`;
  const badge = tab.toUpperCase().replace(/_/g, " ");
  const category = "Platform Hub";
  const ogImageUrl = `${origin}/api/og?title=${encodeURIComponent(title.replace('Stock Bloc | ', ''))}&subtitle=${encodeURIComponent(description)}&badge=${encodeURIComponent(badge)}&category=${encodeURIComponent(category)}`;

  return {
    title,
    description,
    url,
    ogImageUrl,
    badge,
    category,
    smsPresets: {
      thumbnail: `🚀 ${title}\n\n${description}\n\n🖼️ Live HUD Preview Thumbnail:\n${ogImageUrl}\n\n👉 Open Workspace:\n${url}`,
      dossier: `⚡ Stock Bloc Workspace: ${title}\n📌 ${description}\n\n🖼️ Card Thumbnail:\n${ogImageUrl}\n\n🔗 Live Deep Link:\n${url}`,
      alert: `🚨 Stock Bloc Update: Explore ${title}.\n\n${url}\n\nThumbnail: ${ogImageUrl}`
    }
  };
}

/**
 * Update subtab metadata in document and meta tags
 */
export function updateSubTabMetadata(basePath: string, subTab: string) {
  if (typeof window === "undefined") return;

  const meta = SUBTAB_METADATA[subTab];
  if (!meta) return;

  const origin = window.location.origin;
  const canonicalUrl = `${CANONICAL_ORIGIN}${basePath}/${subTab}`;
  const ogImageUrl = `${origin}/api/og?title=${encodeURIComponent(meta.title.replace('Stock Bloc | ', ''))}&subtitle=${encodeURIComponent(meta.description)}&badge=${encodeURIComponent(meta.badge)}&category=${encodeURIComponent(meta.category)}`;

  document.title = meta.title;
  updateCanonicalLink(canonicalUrl);
  updateMetaTag('meta[name="description"]', "content", meta.description);
  updateMetaTag('meta[property="og:title"]', "content", meta.title);
  updateMetaTag('meta[property="og:description"]', "content", meta.description);
  updateMetaTag('meta[property="og:image"]', "content", ogImageUrl);
  updateMetaTag('meta[property="og:url"]', "content", canonicalUrl);
  updateMetaTag('meta[name="twitter:title"]', "content", meta.title);
  updateMetaTag('meta[name="twitter:description"]', "content", meta.description);
  updateMetaTag('meta[name="twitter:image"]', "content", ogImageUrl);
}

/**
 * Update browser URL bar and document meta titles & social preview cards for deep linking
 */
export function pushAppRoute(tab: ViewTab, isTerminalOpen = false, stockSymbol?: string | null) {
  if (typeof window === "undefined") return;

  // Never overwrite an unknown URL when rendering the 404 Not Found state
  if (tab === "not_found") {
    document.title = TAB_TITLES.not_found || "404 Not Found | Stock Bloc";
    updateMetaTag('meta[name="robots"]', "content", "noindex, nofollow");
    updateMetaTag(
      'meta[name="description"]',
      "content",
      "The requested Stock Bloc page or ticker route could not be found."
    );
    return;
  }

  const currentPathname = window.location.pathname.toLowerCase();
  const isMerchPath = tab === "pricing" && currentPathname === "/merch";
  const isDirectTickerPath =
    Boolean(stockSymbol) &&
    (currentPathname === `/ticker/${stockSymbol!.toLowerCase()}` ||
      currentPathname === `/stock/${stockSymbol!.toLowerCase()}`);

  const cleanBasePath = isTerminalOpen
    ? "/terminal"
    : isMerchPath
    ? "/merch"
    : TAB_TO_ROUTE[tab] || "/";
  let targetPath = cleanBasePath;

  // Append or preserve stock query parameter unless already on /ticker/:symbol or /stock/:symbol
  if (stockSymbol) {
    const cleanSymbol = encodeURIComponent(stockSymbol.toUpperCase());
    if (isDirectTickerPath) {
      targetPath = window.location.pathname;
    } else {
      targetPath = targetPath === "/" ? `/?stock=${cleanSymbol}` : `${targetPath}?stock=${cleanSymbol}`;
    }
  }

  const currentPathWithSearch = `${window.location.pathname}${window.location.search}`;

  // CRITICAL: Never strip query string (?code=...&u=...) or hash (#code=...) on /auth/pair,
  // because QrApprovePage is lazy-loaded and reads the pairing code on mount.
  if (tab === "auth_pair" && !isTerminalOpen && currentPathname === "/auth/pair") {
    targetPath = `${cleanBasePath}${window.location.search}${window.location.hash}`;
  }

  const meta = isTerminalOpen
    ? {
        ...getShareMetadataForRoute(tab, undefined, null),
        title: TAB_TITLES.terminal || "Stock Bloc | SB Quant Workstation Terminal",
        description:
          TAB_DESCRIPTIONS.terminal ||
          "Interactive Stock Bloc terminal view for live ticker quotes, SB Scores, and SEC disclosures.",
      }
    : isMerchPath && !stockSymbol
    ? {
        ...getShareMetadataForRoute(tab, undefined, null),
        title: "Stock Bloc | Official Merch, Books & Apparel",
        description: "Shop official Stock Bloc apparel, merchandise, books, and wealth playbooks.",
      }
    : getShareMetadataForRoute(
        tab,
        undefined,
        stockSymbol
          ? {
              symbol: stockSymbol,
              name: stockSymbol,
              price: 0,
              change: 0,
              changePercent: 0,
              category: "tsunami",
              sparkline: [],
              history: {} as any,
              marketCap: "",
              high52: 0,
              low52: 0,
              volume: "",
              description: "",
              tags: [],
            }
          : null
      );

  const currentFullPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (
    currentPathWithSearch !== targetPath &&
    !(tab === "auth_pair" && currentPathname === "/auth/pair" && currentFullPath === targetPath)
  ) {
    // Prevent overwriting sub-tab routes when the base route matches and no stock is selected
    if (
      !stockSymbol &&
      ((targetPath === "/credit-hub" && (window.location.pathname.startsWith("/credit/") || window.location.pathname.startsWith("/credit-hub/"))) ||
        (targetPath === "/real-estate" && window.location.pathname.startsWith("/real-estate/")) ||
        (targetPath === "/labs/dyson-swarm" && window.location.pathname.startsWith("/labs/dyson-swarm/")) ||
        (targetPath === "/labs/satellite-map" && window.location.pathname.startsWith("/labs/satellite-map/")) ||
        (targetPath === "/research/dyson-swarm" && window.location.pathname.startsWith("/research/dyson-swarm/")) ||
        (targetPath === "/dyson-swarm" && window.location.pathname.startsWith("/dyson-swarm/")) ||
        (targetPath === "/satellite-map" && window.location.pathname.startsWith("/satellite-map/")) ||
        (targetPath === "/research/ai-revolution" && window.location.pathname.startsWith("/research/ai-revolution/")) ||
        (targetPath === "/ai-revolution" && window.location.pathname.startsWith("/ai-revolution/")) ||
        (targetPath === "/intelligence" && window.location.pathname.startsWith("/intelligence/")) ||
        (targetPath === "/war-gov-ufo" && window.location.pathname.startsWith("/war-gov-ufo/")) ||
        (targetPath === "/agents" && window.location.pathname.startsWith("/agents/") && window.location.pathname !== "/agents/feed") ||
        window.location.pathname.startsWith("/tools") ||
        (tab === "auth_pair" && currentPathname === "/auth/pair"))
    ) {
      // Don't push over existing sub-tab, tool, or /auth/pair query-bearing route
    } else {
      window.history.pushState({ tab, isTerminalOpen, stockSymbol }, "", targetPath);
    }
  }

  const canonicalUrl = stockSymbol && isDirectTickerPath
    ? `${CANONICAL_ORIGIN}/ticker/${encodeURIComponent(stockSymbol.toUpperCase())}`
    : `${CANONICAL_ORIGIN}${cleanBasePath}`;

  // Update document title, canonical URL (always clean path without query params), & description
  document.title = meta.title;
  updateCanonicalLink(canonicalUrl);
  updateMetaTag('meta[name="description"]', "content", meta.description);

  // Dynamically update Open Graph meta tags
  updateMetaTag('meta[property="og:title"]', "content", meta.title);
  updateMetaTag('meta[property="og:description"]', "content", meta.description);
  updateMetaTag('meta[property="og:image"]', "content", meta.ogImageUrl);
  updateMetaTag('meta[property="og:url"]', "content", canonicalUrl);

  // Dynamically update Twitter card meta tags
  updateMetaTag('meta[name="twitter:title"]', "content", meta.title);
  updateMetaTag('meta[name="twitter:description"]', "content", meta.description);
  updateMetaTag('meta[name="twitter:image"]', "content", meta.ogImageUrl);
}
