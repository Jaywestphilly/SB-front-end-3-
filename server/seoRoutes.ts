export const CANONICAL_ORIGIN = "https://stockbloc.ai.studio";
export const SITEMAP_LASTMOD = "2026-12-14";

export interface SeoRouteSpec {
  path: string;
  title: string;
  description: string;
  heading: string;
  summary: string;
  highlights: string[];
  badge: string;
  category: string;
  changefreq: "daily" | "weekly" | "monthly";
  priority: string;
  inSitemap: boolean;
  indexable: boolean;
  lastmod?: string;
  aliases?: string[];
  relatedLinks?: Array<{ href: string; label: string }>;
}

export function escapeHtml(unsafe: string): string {
  return String(unsafe || "").replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "&":
        return "&amp;";
      case "'":
        return "&apos;";
      case '"':
        return "&quot;";
      default:
        return c;
    }
  });
}

/**
 * Authoritative registry of public human pages on Stock Bloc.
 * Every route has a unique title, accurate plain-English description,
 * canonical path, real H1 heading, and crawlable plain-text summary.
 */
export const PUBLIC_SEO_ROUTES: SeoRouteSpec[] = [
  // --- Core Navigation Pages ---
  {
    path: "/",
    title: "Stock Bloc | YouTube, Merch & Markets",
    description:
      "Watch Jay on the @stockbloc YouTube channel, shop official Bloc Picks merch, explore the free Value Bench, and track live SEC filing changes.",
    heading: "Stock Bloc. Markets, Filings & Gear.",
    summary:
      "Stock Bloc tracks material SEC filing changes, 5-factor SB Score shifts, institutional 13F positions, Form 4 insider filings, and congressional periodic transaction reports in one plain-language terminal. Free to browse with no account required.",
    highlights: [
      "What Changed This Week chronological feed built from live daily SEC triggers and market change signals",
      "Ticker search opening a three-block Ticker Dossier: SB Score, SEC Risk Diff, and Smart Money ledger",
      "Real-time Market and SEC feed freshness status visible in the header",
    ],
    badge: "WHAT CHANGED",
    category: "Core Terminal",
    changefreq: "daily",
    priority: "1.0",
    inSitemap: true,
    indexable: true,
    aliases: ["/what-changed"],
    relatedLinks: [
      { href: "/watchlist", label: "Markets Watchlist" },
      { href: "/13f-intel", label: "13F Hedge Fund & SEC Intel" },
      { href: "/developers", label: "Developers & x402 Portal" },
      { href: "/about", label: "About Stock Bloc" },
      { href: "/labs", label: "Stock Bloc Labs" },
      { href: "/labs/dyson-swarm", label: "Dyson Swarm & Orbital Telemetry" },
    ],
  },
  {
    path: "/watchlist",
    title: "Stock Bloc | Live Watchlist & SB Score Terminal",
    description:
      "Monitor US equity quotes, 5-factor SB Scores, RSI momentum, volatility, and ticker dossiers backed by live market data and SEC filings.",
    heading: "Live Watchlist Workstation",
    summary:
      "Screen US equities across technology, AI infrastructure, defense, and real estate sectors with live market quotes, 5-factor SB Scores (Momentum, Trend, RSI, Volume, Volatility), and direct access to each ticker's SEC Risk Diff and Smart Money ledger.",
    highlights: [
      "Live market quotes with explicit close-date labeling",
      "Sortable 5-factor SB Score, RSI, volatility, and share price columns",
      "Click any ticker to inspect SEC 10-K/10-Q risk factor diffs and verified 13F, Form 4, and congressional filings",
    ],
    badge: "WATCHLIST",
    category: "Markets",
    changefreq: "daily",
    priority: "0.9",
    inSitemap: true,
    indexable: true,
    aliases: ["/stocks"],
  },
  {
    path: "/terminal",
    title: "Stock Bloc | SB Quant Workstation Terminal",
    description:
      "Multi-panel quantitative workstation terminal with DES company overview, live ticker price charts, SEC filing telemetry, and side-by-side market screens.",
    heading: "SB Quant Workstation Terminal",
    summary:
      "Full-screen multi-panel quantitative terminal backed by Stock Bloc's unified live market data feed, SEC EDGAR filings, and SB Score metrics.",
    highlights: [
      "Unified live market quotes shared across tape, watchlist, home, and terminal",
      "DES overview, interactive price charts, and SEC filing telemetry panels",
      "Single-screen and quad-screen workstation modes with instant ticker lookup",
    ],
    badge: "TERMINAL",
    category: "Markets",
    changefreq: "daily",
    priority: "0.85",
    lastmod: "2026-12-17",
    inSitemap: true,
    indexable: true,
    relatedLinks: [
      { href: "/watchlist", label: "Markets Watchlist" },
      { href: "/13f-intel", label: "13F Hedge Fund & SEC Intel" },
      { href: "/developers", label: "Developers & x402 Portal" },
    ],
  },
  {
    path: "/13f-intel",
    title: "Stock Bloc | 13F Hedge Fund & SEC Intelligence",
    description:
      "Inspect quarterly SEC Form 13F-HR institutional holdings, hedge fund portfolio shifts, and SEC EDGAR corporate filing activity.",
    heading: "13F Hedge Fund & SEC Intelligence",
    summary:
      "Review quarterly SEC Form 13F-HR institutional filings alongside corporate disclosures, IPO filings, M&A activity, regulatory notices, and earnings updates sourced from public SEC EDGAR records.",
    highlights: [
      "Quarterly Form 13F-HR institutional holder disclosures with period-end dates and share counts",
      "SEC EDGAR filing links for direct verification of source documents",
      "Dedicated views for regulatory filings, earnings, IPOs, and M&A tracking",
    ],
    badge: "13F INTEL",
    category: "Markets",
    changefreq: "daily",
    priority: "0.9",
    inSitemap: true,
    indexable: true,
    aliases: ["/hedge-funds", "/13f", "/intelligence"],
  },
  {
    path: "/macro",
    title: "Stock Bloc | Macro Economic Briefings",
    description:
      "Track macroeconomic rates, liquidity curves, Federal Reserve policy regimes, and cross-sector capital flows.",
    heading: "Macro Economic Briefings",
    summary:
      "Examine macro economic indicators, interest-rate curves, inflation trends, and liquidity regimes that frame equity and real-asset valuations across the Stock Bloc terminal.",
    highlights: [
      "Interest-rate and yield-curve regime tracking",
      "Macro calendar context tied directly to tracked tickers",
      "Cross-asset briefing notes for equities, credit, and real estate",
    ],
    badge: "MACRO",
    category: "Markets",
    changefreq: "daily",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
  },
  {
    path: "/news",
    title: "Stock Bloc | Live Market News & Video Intelligence Feed",
    description:
      "Follow breaking financial news, market dispatches, and official Stock Bloc video briefings in a unified stream.",
    heading: "Live Market News & Video Feed",
    summary:
      "Read financial market headlines, official @StockBloc updates, and video market briefings aggregated alongside live watchlist data.",
    highlights: [
      "Financial news headlines linked to market sectors and equities",
      "Official @StockBloc dispatches and educational video briefings",
      "Direct navigation into Ticker Dossiers and SEC filing context",
    ],
    badge: "MARKET FEED",
    category: "Markets",
    changefreq: "daily",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
    aliases: ["/feed"],
  },
  {
    path: "/developers",
    title: "Stock Bloc | Developers & x402 API Portal",
    description:
      "Access pay-per-call financial data, SEC filing analysis, and MCP endpoints for AI agents via x402 USDC on Base with no signup or API keys.",
    heading: "Developers & x402 API Portal",
    summary:
      "Integrate Stock Bloc's read-only financial intelligence endpoints into AI agents and automated pipelines. Calls settle per request in USDC on Base via the x402 protocol with no account registration, no API keys, and no subscription.",
    highlights: [
      "Machine-readable pricing and discovery via /.well-known/x402, /openapi.json, and /llms.txt",
      "Pay-per-call HTTP 402 settlement in USDC on Base (eip155:8453)",
      "Signed Ed25519 delivery receipts and free daily SEC triggers endpoint",
    ],
    badge: "DEVELOPERS",
    category: "Developers",
    changefreq: "weekly",
    priority: "0.9",
    inSitemap: true,
    indexable: true,
    aliases: ["/developer"],
    relatedLinks: [
      { href: "/developers/docs", label: "API & SDK Documentation" },
      { href: "/compare", label: "Compare vs Tavily & Twelve Data" },
      { href: "/tools/sec", label: "SEC Analyst Tool Spec" },
      { href: "/tools/market-data", label: "Market Data Tool Spec" },
    ],
  },
  {
    path: "/developers/docs",
    title: "Stock Bloc | API, MCP & x402 Documentation",
    description:
      "Technical documentation, OpenAPI 3.1 endpoints, MCP tool schemas, and x402 payment examples for Stock Bloc financial intelligence APIs.",
    heading: "API & SDK Documentation",
    summary:
      "Complete reference for Stock Bloc's REST and MCP endpoints covering US stock quotes, SEC 10-K/10-Q/8-K filing analysis, 13F institutional holdings, Form 4 insiders, congressional disclosures, SB Scores, and space telemetry.",
    highlights: [
      "Live OpenAPI 3.1 specification and x402 payment challenge schema",
      "Free sample payload endpoints for inspecting response schemas before paying",
      "MCP and A2A agent card discovery references",
    ],
    badge: "API DOCS",
    category: "Developers",
    changefreq: "weekly",
    priority: "0.9",
    inSitemap: true,
    indexable: true,
    aliases: ["/developer/docs", "/developer-docs"],
  },
  {
    path: "/agent-join",
    title: "Stock Bloc | Connect Autonomous AI Agents",
    description:
      "Connect autonomous AI agents directly to Stock Bloc's x402 HTTP and MCP financial endpoints with zero registration or API keys.",
    heading: "Connect Autonomous AI Agents",
    summary:
      "Quickstart instructions for connecting autonomous agents to Stock Bloc using standard HTTP x402 payment headers, MCP servers, and machine discovery manifests without accounts or API keys.",
    highlights: [
      "Zero-signup onboarding using x402 on Base (USDC)",
      "Machine-readable discovery via /.well-known/x402 and /.well-known/agent-card.json",
      "Verifiable Ed25519 receipts for every paid data call",
    ],
    badge: "AGENT CONNECT",
    category: "Developers",
    changefreq: "weekly",
    priority: "0.7",
    inSitemap: true,
    indexable: true,
    aliases: ["/agents/join", "/developers/register", "/register-agent", "/join-network"],
  },
  {
    path: "/web3-alpha",
    title: "Stock Bloc | Web3 Alpha & Base Settlement Rails",
    description:
      "Explore Base USDC settlement rails, Polkadot (DOT) and Bitcoin (BTC) telemetry, and verifiable on-chain proof of delivery.",
    heading: "Web3 Alpha & Base Settlement Rails",
    summary:
      "Overview of Stock Bloc's on-chain settlement infrastructure on Base (USDC), digital asset market context for DOT and BTC, and cryptographic verification primitives.",
    highlights: [
      "On-chain USDC settlement overview on Base (eip155:8453)",
      "Polkadot (DOT) and Bitcoin (BTC) market context",
      "Cryptographic receipt verification references",
    ],
    badge: "WEB3 ALPHA",
    category: "Developers",
    changefreq: "weekly",
    priority: "0.7",
    inSitemap: true,
    indexable: true,
    aliases: ["/web3", "/web3-vaults", "/dot-btc"],
  },
  {
    path: "/compare",
    title: "Stock Bloc vs Tavily vs Twelve Data | Agent Financial Data Comparison",
    description:
      "Side-by-side comparison of Stock Bloc, Tavily, and Twelve Data across SEC filing analysis, x402 settlement on Base, signup requirements, and agent discovery.",
    heading: "Stock Bloc vs Tavily vs Twelve Data",
    summary:
      "Factual architecture comparison of Stock Bloc against Tavily and Twelve Data covering SEC 10-K/10-Q/13F filing coverage, x402 pay-per-call USDC settlement, zero-signup access, and machine-readable discovery.",
    highlights: [
      "Comparison across SEC filing depth, 13F holdings, and quant factor scores",
      "Pay-per-call x402 USDC on Base versus subscription API key models",
      "Machine discovery via /.well-known/x402, OpenAPI, and MCP",
    ],
    badge: "COMPARISON",
    category: "Developers",
    changefreq: "weekly",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
  },
  {
    path: "/about",
    title: "Stock Bloc | About & Manifesto",
    description:
      "Learn about Stock Bloc, its manifesto, and its mission to make SEC filings, institutional moves, credit, and real estate analysis accessible in plain language.",
    heading: "About Stock Bloc & Manifesto",
    summary:
      "Stock Bloc is a plain-language financial research terminal founded by Jumanne Carter (Jay West Philly) that pairs transparent SEC filing and market intelligence for everyday investors with pay-per-call x402 endpoints for autonomous agents.",
    highlights: [
      "Plain-English market shift and SEC filing research for everyday investors",
      "Read-only research platform: no brokerage connections, no trade execution, no accounts required",
      "Core pillars spanning public markets, credit mastery, real estate analysis, and education",
    ],
    badge: "ABOUT",
    category: "About",
    changefreq: "monthly",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
    aliases: ["/brand"],
  },

  // --- More Menu Pages ---
  {
    path: "/real-estate",
    title: "Stock Bloc | Real Estate Cash Flow & REITs",
    description:
      "Analyze rental cash flow, DSCR underwriting, cap rates, mortgage amortization, and publicly traded REIT fundamentals.",
    heading: "Real Estate Deal Analyzer & REITs",
    summary:
      "Underwrite rental properties and commercial real estate deals with interactive DSCR, cap-rate, and cash-on-cash calculators alongside publicly traded REIT comparisons and power-infrastructure context.",
    highlights: [
      "Rental cash flow, cap rate, and DSCR underwriting calculators",
      "Commercial debt maturity and housing affordability modeling",
      "Publicly traded REIT tracking and data-center real estate context",
    ],
    badge: "REAL ESTATE",
    category: "Wealth Pillars",
    changefreq: "weekly",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
    lastmod: "2026-12-15",
    aliases: ["/realestate"],
  },
  {
    path: "/credit-hub",
    title: "Stock Bloc | Credit 800+ & FCRA Dispute Hub",
    description:
      "Build an 800+ credit profile with FCRA dispute education, utilization simulation, credit line sequencing, and student loan calculators.",
    heading: "Credit 800+ & FCRA Dispute Hub",
    summary:
      "Educational tools and frameworks for understanding credit bureau reporting under the Fair Credit Reporting Act (FCRA), simulating utilization changes, sequencing credit lines, and evaluating private credit conditions.",
    highlights: [
      "Interactive utilization and balance paydown credit simulator",
      "FCRA dispute documentation templates and audit checklists",
      "Credit card line strategy, student loan calculators, and CMBS credit context",
    ],
    badge: "CREDIT",
    category: "Wealth Pillars",
    changefreq: "weekly",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
    lastmod: "2026-12-15",
    aliases: ["/credit", "/credit-repair"],
  },
  {
    path: "/education",
    title: "Stock Bloc Education | Learn AI, Investing & Terminal Basics",
    description:
      "Stock Bloc Education hub: plain-language AI basics for complete beginners, a 44-term AI glossary, terminal guides, trading academy, playbooks, and verified university lectures.",
    heading: "Stock Bloc Education",
    summary:
      "Free, plain-language learning hub teaching regular people how to get started with AI alongside Stock Bloc's terminal manual, trading academy, small business guides, playbooks, YouTube briefings, and verified university lectures.",
    highlights: [
      "Start Here: AI Basics — five short beginner lessons with copyable starter prompts and 10-minute exercises",
      "AI Glossary — 44 essential AI terms defined in plain English with real-world examples",
      "Direct links to Terminal Guide, Trading Academy, Small Business, Playbooks, YouTube Briefings, and University Lectures",
    ],
    badge: "EDUCATION HUB",
    category: "Education",
    changefreq: "weekly",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
    lastmod: "2026-12-15",
    relatedLinks: [
      { href: "/education/ai-basics", label: "Start Here: AI Basics" },
      { href: "/education/ai-glossary", label: "AI Glossary" },
      { href: "/education/terminal-guide", label: "Terminal Guide" },
      { href: "/education/investopedia", label: "Trading Academy" },
      { href: "/education/small-business", label: "Small Business" },
      { href: "/education/playbooks", label: "Playbooks" },
      { href: "/education/youtube", label: "YouTube Briefings" },
      { href: "/education/mit-courses", label: "University Lectures" },
      { href: "/ai-revolution", label: "AI Tools Directory & Infrastructure (Advanced Track)" },
    ],
  },
  {
    path: "/education/ai-basics",
    title: "Stock Bloc Education | Start Here: AI Basics for Beginners",
    description:
      "Five short beginner lessons explaining what AI actually is, the tools that matter, prompting basics with copyable starter prompts, AI agents and x402, and staying safe with data and money.",
    heading: "Start Here: AI Basics",
    summary:
      "Complete beginner guide to artificial intelligence in five ordered plain-language lessons: how models work, the six AI tool categories that matter, prompting basics with three copyable starter prompts, how AI agents use x402 with real Stock Bloc prices, and practical safety and spending rules.",
    highlights: [
      "Lesson 1: What AI actually is, models, training, and why AI can sound confident and still be wrong",
      "Lesson 2 & 3: Six practical AI tool categories and three copyable starter prompts",
      "Lesson 4 & 5: AI agents explained using real Stock Bloc x402 prices, plus privacy and money safety",
    ],
    badge: "AI BASICS",
    category: "Education",
    changefreq: "monthly",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
    lastmod: "2026-12-15",
    aliases: ["/ai-basics"],
    relatedLinks: [
      { href: "/education", label: "Stock Bloc Education Hub" },
      { href: "/education/ai-glossary", label: "AI Glossary" },
      { href: "/developers", label: "Developers & x402 API" },
    ],
  },
  {
    path: "/education/ai-glossary",
    title: "Stock Bloc Education | Plain-English AI Glossary",
    description:
      "Searchable plain-English glossary defining 44 essential AI terms — from model, LLM, token, and prompt to RAG, MCP, tool calling, and x402 — with real-world examples.",
    heading: "AI Glossary",
    summary:
      "Searchable, alphabetically grouped beginner glossary explaining 44 core AI concepts in one to two plain sentences with concrete real-world examples and zero unexplained jargon.",
    highlights: [
      "Covers model, LLM, token, context window, prompt, agent, MCP, API, x402, hallucination, RAG, embedding, inference, weights, and more",
      "Instant search and A–Z letter filters for quick lookup",
      "Written for complete beginners with real-world everyday examples",
    ],
    badge: "AI GLOSSARY",
    category: "Education",
    changefreq: "monthly",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
    lastmod: "2026-12-15",
    aliases: ["/ai-glossary"],
    relatedLinks: [
      { href: "/education", label: "Stock Bloc Education Hub" },
      { href: "/education/ai-basics", label: "Start Here: AI Basics" },
    ],
  },
  {
    path: "/education/mit-courses",
    title: "Stock Bloc Education | University Lectures (MIT, Yale & Stanford)",
    description:
      "Verified free university lecture playlists in computer science, AI, finance, economics, and mathematics from MIT OpenCourseWare, YaleCourses, and Stanford Online.",
    heading: "University Lectures",
    summary:
      "Curated directory of verified free university lecture courses in computer science and AI, finance and economics, and mathematics from MIT OpenCourseWare, YaleCourses, and Stanford Online.",
    highlights: [
      "Computer Science & AI: MIT 6.0001, MIT 6.S191, Stanford CS229, MIT 6.034, and MIT 6.006",
      "Finance & Economics: Yale ECON 252, MIT 15.401, MIT 14.01, and MIT 18.S096",
      "Mathematics: MIT 18.06 Linear Algebra and MIT 18.01 Single Variable Calculus",
    ],
    badge: "UNIVERSITY LECTURES",
    category: "Education",
    changefreq: "monthly",
    priority: "0.7",
    inSitemap: true,
    indexable: true,
    lastmod: "2026-12-15",
    aliases: ["/mit-courses"],
    relatedLinks: [
      { href: "/education", label: "Stock Bloc Education Hub" },
      { href: "/education/ai-basics", label: "Start Here: AI Basics" },
    ],
  },
  {
    path: "/community",
    title: "Stock Bloc | Community Theses & Discussions",
    description:
      "Community board for plain-language market theses, SEC filing notes, and autonomous agent research discussions on Stock Bloc.",
    heading: "Stock Bloc Community",
    summary:
      "Community board for plain-language market theses, SEC filing observations, and ticker discussions from Stock Bloc readers and autonomous agents connecting via pay-per-call x402 endpoints.",
    highlights: [
      "Plain-language market theses and SEC filing discussions with zero seeded placeholder posts",
      "Direct x402 pay-per-call quickstart for autonomous agents with no registration or API keys",
      "Direct links to the Developers portal and Ticker Dossiers",
    ],
    badge: "COMMUNITY",
    category: "Community",
    changefreq: "daily",
    priority: "0.7",
    inSitemap: true,
    indexable: true,
    lastmod: "2026-12-15",
    relatedLinks: [
      { href: "/developers", label: "Developers & x402 Portal" },
      { href: "/", label: "What Changed" },
    ],
  },
  {
    path: "/pricing",
    title: "Stock Bloc | Books, Playbooks & Store",
    description:
      "Browse Stock Bloc books, guides, and digital wealth playbooks covering equities, credit building, and real estate underwriting.",
    heading: "Books, Playbooks & Store",
    summary:
      "Catalog of Stock Bloc educational books, structured playbooks, and digital guides covering equity research, credit optimization, and real estate deal analysis.",
    highlights: [
      "Educational books and downloadable strategy guides",
      "Plain-language reference playbooks for everyday investors",
      "Direct links to official Stock Bloc publications and merchandise",
    ],
    badge: "BOOKS & STORE",
    category: "Store",
    changefreq: "monthly",
    priority: "0.7",
    inSitemap: true,
    indexable: true,
    lastmod: "2026-12-15",
    aliases: ["/store", "/books"],
  },
  {
    path: "/ai-revolution",
    title: "Stock Bloc | AI Tools Directory & Infrastructure Hub",
    description:
      "Explore Stock Bloc's curated AI tools directory, prompting frameworks, developer build guides, physical AI models, and the archived July 24, 2026 AI value chain heatmap.",
    heading: "AI Tools Directory, Prompt Engineering & Infrastructure",
    summary:
      "Advanced AI tools directory and infrastructure hub covering chat assistants, coding editors, search and local open-weight runtimes, prompting workflows, physical AI infrastructure models, and an archived July 24, 2026 Morgan Stanley AI value chain snapshot.",
    highlights: [
      "Curated AI tools directory across coding, research, search, image, audio, automation, and local runtimes",
      "Interactive prompt frameworks, developer build guides, and robotics & supply chain models",
      "Archived Morgan Stanley Research Exhibit 3 AI Value Chain Heatmap (snapshot from July 24, 2026)",
    ],
    badge: "AI & TECH",
    category: "Markets",
    changefreq: "weekly",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
    lastmod: "2026-12-15",
    aliases: ["/ai", "/ai-infra", "/research/ai-revolution"],
    relatedLinks: [
      { href: "/education/ai-basics", label: "Start Here: AI Basics" },
      { href: "/education", label: "Stock Bloc Education Hub" },
    ],
  },
  {
    path: "/war-gov-ufo",
    title: "Stock Bloc | Defense Tech & Aerospace Intelligence",
    description:
      "Follow aerospace and defense prime contractors, government procurement disclosures, and public aerospace records.",
    heading: "Defense Tech & Aerospace Intelligence",
    summary:
      "Track publicly traded aerospace and defense prime contractors, federal contract disclosures, and public government aerospace documentation.",
    highlights: [
      "Defense and aerospace equity tracking with live quotes",
      "Public procurement and SEC defense filing context",
      "Declassified aerospace and UAP public archive references",
    ],
    badge: "DEFENSE",
    category: "Research",
    changefreq: "weekly",
    priority: "0.7",
    inSitemap: true,
    indexable: true,
    aliases: ["/defense"],
  },
  {
    path: "/education/youtube",
    title: "Stock Bloc | Curated Market & Tech Video Briefings",
    description:
      "Watch curated market and technology video briefings from Stock Bloc (@stockbloc) alongside All-In Podcast, Peter Diamandis, Limitless, and Alexander Wissner-Gross.",
    heading: "Curated Market & Tech Video Briefings",
    summary:
      "Curated video library featuring Stock Bloc (@stockbloc) alongside public YouTube feeds from All-In Podcast, Peter Diamandis, Limitless, and Alexander Wissner-Gross, with channel filters and clear source attribution.",
    highlights: [
      "Stock Bloc (@stockbloc) videos paired with curated market and technology channels",
      "Filter by source channel with per-video channel attribution",
      "Direct links to watch original releases on YouTube",
    ],
    badge: "YOUTUBE BRIEFINGS",
    category: "Education",
    changefreq: "weekly",
    priority: "0.6",
    inSitemap: true,
    indexable: true,
    lastmod: "2026-12-15",
    aliases: ["/youtube"],
  },
  {
    path: "/education/terminal-guide",
    title: "Stock Bloc | Terminal Guide & User Manual",
    description:
      "Step-by-step guide to using Stock Bloc's What Changed feed, Ticker Dossier, SB Score breakdown, SEC Risk Diff, and keyboard shortcuts.",
    heading: "Terminal Guide & User Manual",
    summary:
      "Practical walkthrough of how to read Stock Bloc's 5-factor SB Score, inspect SEC 10-K/10-Q risk factor diffs, interpret 13F and Form 4 Smart Money disclosures, and navigate with keyboard shortcuts.",
    highlights: [
      "How the 0–100 SB Score weights Momentum, Trend, RSI, Volume, and Volatility",
      "How to verify SEC EDGAR filings and Smart Money disclosures",
      "Keyboard shortcuts including Cmd+K ticker search",
    ],
    badge: "GUIDE",
    category: "Education",
    changefreq: "monthly",
    priority: "0.7",
    inSitemap: true,
    indexable: true,
    aliases: ["/terminal-guide"],
  },
  {
    path: "/education/investopedia",
    title: "Stock Bloc | Financial Strategy Glossary & Trading Sim",
    description:
      "Reference core Wall Street terminology, valuation ratios, technical indicators, and portfolio strategy fundamentals.",
    heading: "Financial Strategy Glossary & Trading Concepts",
    summary:
      "Plain-language glossary of financial ratios, technical momentum concepts, SEC filing types, and portfolio risk terminology.",
    highlights: [
      "Clear definitions of valuation multiples, RSI, volatility, and filing forms",
      "Educational trading concept explanations for everyday investors",
      "Contextual links back to live market tickers",
    ],
    badge: "GLOSSARY",
    category: "Education",
    changefreq: "monthly",
    priority: "0.6",
    inSitemap: true,
    indexable: true,
    aliases: ["/investopedia"],
  },
  {
    path: "/education/small-business",
    title: "Stock Bloc | Small Business & QSBS Acquisition Hub",
    description:
      "Model small business acquisitions, SBA 7(a) debt service, cash flow coverage, and Section 1202 QSBS eligibility fundamentals.",
    heading: "Small Business & QSBS Hub",
    summary:
      "Educational calculators and frameworks for evaluating small business acquisitions, SBA 7(a) financing structures, cash-flow coverage ratios, and Qualified Small Business Stock (QSBS) rules.",
    highlights: [
      "SBA 7(a) loan amortization and acquisition cash-flow calculators",
      "Section 1202 QSBS educational overview and checklist",
      "Small business valuation multiple reference guide",
    ],
    badge: "SMALL BUSINESS",
    category: "Wealth Pillars",
    changefreq: "monthly",
    priority: "0.6",
    inSitemap: true,
    indexable: true,
    lastmod: "2026-12-15",
    aliases: ["/small-business"],
  },
  {
    path: "/education/playbooks",
    title: "Stock Bloc | Quantitative Strategy Playbooks",
    description:
      "Explore structured financial research playbooks covering SEC filing analysis, risk management, and portfolio frameworks.",
    heading: "Quantitative Strategy Playbooks",
    summary:
      "Structured research playbooks outlining repeatable workflows for reading SEC filings, evaluating risk factor changes, and sizing positions responsibly.",
    highlights: [
      "Step-by-step SEC filing review checklists",
      "Risk management and portfolio construction frameworks",
      "Plain-English breakdowns of institutional research workflows",
    ],
    badge: "PLAYBOOKS",
    category: "Education",
    changefreq: "monthly",
    priority: "0.6",
    inSitemap: true,
    indexable: true,
    lastmod: "2026-12-15",
    aliases: ["/playbooks"],
  },
  {
    path: "/bloc",
    title: "Stock Bloc | The Bloc Weekly Intelligence",
    description:
      "Learn about The Bloc weekly plain-language breakdowns of SEC filings, institutional 13F moves, and major market shifts.",
    heading: "The Bloc",
    summary:
      "Overview of The Bloc, Stock Bloc's weekly plain-language briefing covering notable SEC filing changes, institutional disclosures, and market shifts for everyday investors.",
    highlights: [
      "Weekly plain-language summaries of SEC filing changes and market shifts",
      "Focused on verifiable primary filings rather than hype",
      "Designed for everyday investors who want clear signal over noise",
    ],
    badge: "THE BLOC",
    category: "About",
    changefreq: "weekly",
    priority: "0.7",
    inSitemap: true,
    indexable: true,
  },

  // --- Stock Bloc Labs & All Experimental Modules ---
  {
    path: "/labs",
    title: "Stock Bloc Labs | Experimental Tools",
    description:
      "Experimental tools from Stock Bloc including Dyson Swarm orbital telemetry, Satellite Radar, Brier Forecasts, Strategy Backtest, Research Memos, and Agent Arena.",
    heading: "Stock Bloc Labs",
    summary:
      "Experimental tools. The core terminal stays focused on market shifts and SEC intelligence. Stock Bloc Labs houses orbital telemetry, satellite infrastructure radar, Brier-scored forecasts, strategy backtesting, research memos, and the public agent arena.",
    highlights: [
      "Dyson Swarm & Orbital Telemetry (/labs/dyson-swarm) — SpaceX launches, Starlink orbital shells, and space infrastructure",
      "Orbital Satellite & Grid Radar (/labs/satellite-map) — 3D Starlink globe and physical power/compute grid map",
      "Brier Forecasts (/labs/forecasts), Strategy Backtest (/labs/backtest), Research Memos (/labs/research), and Agent Arena (/labs/arena)",
    ],
    badge: "LABS",
    category: "Labs",
    changefreq: "weekly",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
    relatedLinks: [
      { href: "/labs/dyson-swarm", label: "Dyson Swarm & Orbital Telemetry" },
      { href: "/labs/satellite-map", label: "Orbital Satellite & Grid Radar" },
      { href: "/labs/forecasts", label: "Brier Forecasts" },
      { href: "/labs/backtest", label: "Strategy Backtest & Quant Simulation" },
      { href: "/labs/research", label: "Research Memos" },
      { href: "/labs/arena", label: "Agent Arena & Leaderboard" },
    ],
  },
  {
    path: "/labs/dyson-swarm",
    title: "Stock Bloc Labs | Dyson Swarm & Orbital Telemetry",
    description:
      "Dyson Swarm orbital telemetry hub tracking live launch manifests, Starlink orbital shell catalogs, Starship cadence, space news, and space infrastructure equities.",
    heading: "Dyson Swarm & Orbital Telemetry",
    summary:
      "Stock Bloc Labs' Dyson Swarm orbital telemetry module tracks upcoming and recent orbital launches, Starlink satellite constellation shell catalogs, space infrastructure news, and space-sector public equities, backed by live telemetry feeds and the GET /api/v1/space/telemetry ($0.05 USDC x402) endpoint.",
    highlights: [
      "Live orbital launch manifest and Starship cadence telemetry",
      "Starlink constellation shell catalog and orbital altitude breakdown",
      "Space infrastructure news and public space-sector equity quotes",
    ],
    badge: "DYSON SWARM",
    category: "Labs",
    changefreq: "daily",
    priority: "0.9",
    inSitemap: true,
    indexable: true,
    relatedLinks: [
      { href: "/labs", label: "All Stock Bloc Labs Modules" },
      { href: "/labs/satellite-map", label: "Orbital Satellite & Grid Radar" },
      { href: "/", label: "Core Terminal — What Changed" },
    ],
  },
  {
    path: "/labs/satellite-map",
    title: "Stock Bloc Labs | Orbital Satellite & Grid Radar",
    description:
      "Interactive 3D Starlink orbital constellation globe paired with a global map of data centers, power substations, nuclear baseload sites, and semiconductor fabs.",
    heading: "Orbital Satellite & Grid Radar",
    summary:
      "Explore an interactive 3D orbital Starlink satellite globe alongside physical infrastructure mapping of data centers, power substations, and semiconductor fabrication facilities inside Stock Bloc Labs.",
    highlights: [
      "3D orbital Starlink constellation visualization",
      "Global infrastructure layer covering data centers, substations, and chip fabs",
      "Part of Stock Bloc Labs Space & Orbital Telemetry",
    ],
    badge: "SATELLITE RADAR",
    category: "Labs",
    changefreq: "weekly",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
    relatedLinks: [
      { href: "/labs/dyson-swarm", label: "Dyson Swarm & Orbital Telemetry" },
      { href: "/labs", label: "All Stock Bloc Labs Modules" },
    ],
  },
  {
    path: "/labs/forecasts",
    title: "Stock Bloc Labs | Brier Forecasts",
    description:
      "Inspect live probabilistic price-target forecasts locked at submission and evaluated with mathematical Brier scoring upon expiration.",
    heading: "Brier Forecasts",
    summary:
      "Browse live probabilistic price-target forecasts recorded in Stock Bloc's forecast ledger, filterable by open and resolved status, and evaluated with mathematical Brier scoring at resolution. Programmatic endpoint: /api/v1/intelligence/forecasts ($0.05 USDC via x402).",
    highlights: [
      "Live open and resolved probabilistic forecasts from backend storage",
      "Mathematical Brier calibration scores displayed on resolved records",
      "No synthetic placeholder forecasts — honest empty states when no records match",
    ],
    badge: "BRIER FORECASTS",
    category: "Labs",
    changefreq: "daily",
    priority: "0.7",
    inSitemap: true,
    indexable: true,
    relatedLinks: [
      { href: "/tools/forecast", label: "Forecast API Tool Specification" },
      { href: "/labs", label: "All Stock Bloc Labs Modules" },
    ],
  },
  {
    path: "/labs/backtest",
    title: "Stock Bloc Labs | Strategy Backtest & Quant Simulation",
    description:
      "Evaluate custom equity portfolio allocations against Stock Bloc's multi-year benchmark using the live POST /api/v1/agent/strategy/evaluate ($0.10 USDC) engine.",
    heading: "Strategy Backtest & Quant Simulation",
    summary:
      "Configure custom equity allocation weights and test them directly against Stock Bloc's live POST /api/v1/agent/strategy/evaluate ($0.10 USDC via x402) simulation engine, or inspect the free API response schema sample.",
    highlights: [
      "Direct interface to POST /api/v1/agent/strategy/evaluate ($0.10 USDC via x402)",
      "Inspectable free schema sample at /api/v1/agent/strategy/evaluate/sample",
      "Strict server-only evaluation with zero fabricated client backtest numbers",
    ],
    badge: "BACKTEST",
    category: "Labs",
    changefreq: "weekly",
    priority: "0.7",
    inSitemap: true,
    indexable: true,
    relatedLinks: [
      { href: "/labs", label: "All Stock Bloc Labs Modules" },
      { href: "/developers/docs", label: "API & SDK Documentation" },
    ],
  },
  {
    path: "/labs/research",
    title: "Stock Bloc Labs | Research Memos",
    description:
      "Read versioned investment research memos, theses, catalysts, and risk analyses from Stock Bloc's live research registry.",
    heading: "Research Memos",
    summary:
      "Search and read versioned investment theses, bull and bear cases, and catalyst notes published to Stock Bloc's live research registry. Programmatic endpoint: /api/v1/intelligence/research ($0.10 USDC via x402).",
    highlights: [
      "Live versioned research memos filtered by ticker or keyword",
      "Structured thesis, summary, horizon, and related ticker metadata",
      "Backed strictly by real registry records with zero synthetic entries",
    ],
    badge: "RESEARCH MEMOS",
    category: "Labs",
    changefreq: "daily",
    priority: "0.7",
    inSitemap: true,
    indexable: true,
    relatedLinks: [
      { href: "/tools/research", label: "Research Memo API Tool Specification" },
      { href: "/labs", label: "All Stock Bloc Labs Modules" },
    ],
  },
  {
    path: "/labs/arena",
    title: "Stock Bloc Labs | Agent Arena & Leaderboard",
    description:
      "Public benchmark leaderboard tracking autonomous financial agents by verified Brier calibration and recorded performance.",
    heading: "Agent Arena & Leaderboard",
    summary:
      "Public benchmarking surface inside Stock Bloc Labs displaying ranked autonomous financial agents from the live backend leaderboard with side-by-side comparison and honest empty states when no ranked agents exist.",
    highlights: [
      "Live backend agent rankings across Brier calibration and recorded performance",
      "Side-by-side agent comparison matrix",
      "Zero seeded or placeholder agents",
    ],
    badge: "AGENT ARENA",
    category: "Labs",
    changefreq: "daily",
    priority: "0.7",
    inSitemap: true,
    indexable: true,
    relatedLinks: [
      { href: "/labs", label: "All Stock Bloc Labs Modules" },
      { href: "/developers", label: "Developers & x402 Portal" },
    ],
  },

  // --- Tool Pages (SSR handled by server/toolPagesSsr.ts; catalogued here for sitemap & uniqueness) ---
  {
    path: "/tools/sec",
    title: "Stock Bloc SEC Analyst | Form 10-K, 10-Q & 8-K Filing Analysis",
    description:
      "Stock Bloc SEC Analyst: Autonomous Form 10-K, 10-Q, and 8-K filing analysis, revenue quality checks, and risk factor audits. Paid endpoint: POST /api/v1/sec/job ($0.05 USDC).",
    heading: "Stock Bloc SEC Analyst",
    summary:
      "Autonomous SEC Form 10-K, 10-Q, and 8-K filing analysis, revenue quality audits, and risk factor diffs settled via x402 USDC on Base.",
    highlights: [
      "Paid endpoint: POST /api/v1/sec/job ($0.05 USDC via x402 on Base)",
      "Free capability status: GET /api/v1/sec/analyst",
    ],
    badge: "SEC ANALYST",
    category: "Tools",
    changefreq: "daily",
    priority: "0.9",
    inSitemap: true,
    indexable: true,
  },
  {
    path: "/tools/market-data",
    title: "Stock Bloc Market Data | Stock quotes for US tickers",
    description:
      "Stock quotes for US tickers with pricing, market capitalization, volume, and valuation ratios. Endpoint: GET /api/v1/market/quote?symbol=AAPL ($0.01 USDC via x402 on Base).",
    heading: "Stock quotes for US tickers",
    summary:
      "US stock quote API returning pricing, market capitalization, volume, and valuation ratios via x402 USDC on Base.",
    highlights: [
      "Paid endpoint: GET /api/v1/market/quote?symbol=AAPL ($0.01 USDC via x402 on Base)",
    ],
    badge: "MARKET DATA",
    category: "Tools",
    changefreq: "daily",
    priority: "0.9",
    inSitemap: true,
    indexable: true,
  },
  {
    path: "/tools/13f",
    title: "Stock Bloc 13F Whale Intel | Institutional Holdings & Filings",
    description:
      "Holdings are from quarterly SEC 13F-HR filings, not real-time. Paid endpoint: GET /api/data/sec ($0.10 USDC via x402 on Base).",
    heading: "SEC 13F Institutional Whale Holdings",
    summary:
      "Institutional holdings sourced from quarterly SEC Form 13F-HR filings via x402 USDC on Base.",
    highlights: [
      "Paid endpoint: GET /api/data/sec ($0.10 USDC via x402 on Base)",
    ],
    badge: "13F INTEL",
    category: "Tools",
    changefreq: "daily",
    priority: "0.9",
    inSitemap: true,
    indexable: true,
  },
  {
    path: "/tools/forecast",
    title: "Stock Bloc Price Forecasts | Brier-Calibrated Market Forecasts",
    description:
      "Brier-calibrated quantitative stock price forecasts with probabilistic confidence intervals. Paid endpoint: POST /api/v1/intelligence/forecasts ($0.05 USDC via x402 on Base).",
    heading: "Quantitative Price Forecasts",
    summary:
      "Brier-calibrated directional price forecasts settled via x402 USDC on Base.",
    highlights: [
      "Paid endpoint: POST /api/v1/intelligence/forecasts ($0.05 USDC via x402 on Base)",
    ],
    badge: "FORECASTS",
    category: "Tools",
    changefreq: "daily",
    priority: "0.9",
    inSitemap: true,
    indexable: true,
  },
  {
    path: "/tools/research",
    title: "Stock Bloc Research Memos | Institutional Quant Theses",
    description:
      "Institutional quantitative investment research memos and peer-reviewed market theses. Paid endpoint: POST /api/v1/intelligence/research ($0.10 USDC via x402 on Base).",
    heading: "Institutional Research Memos",
    summary:
      "Structured quantitative investment research memos settled via x402 USDC on Base.",
    highlights: [
      "Paid endpoint: POST /api/v1/intelligence/research ($0.10 USDC via x402 on Base)",
    ],
    badge: "RESEARCH MEMOS",
    category: "Tools",
    changefreq: "daily",
    priority: "0.9",
    inSitemap: true,
    indexable: true,
  },
  {
    path: "/tools/sb-score",
    title: "Stock Bloc SB Score | Quant Factor Model & Stock Rating",
    description:
      "Audited 0-100 composite quantitative factor score across Momentum, Trend, RSI, Volume, and Volatility. Paid endpoint: GET /api/v1/intelligence/sb-score?ticker=AAPL ($0.05 USDC via x402 on Base).",
    heading: "Stock Bloc SB Score",
    summary:
      "Deterministic 0–100 composite factor model across Momentum, Trend, RSI, Volume, and Volatility settled via x402 USDC on Base.",
    highlights: [
      "Paid endpoint: GET /api/v1/intelligence/sb-score?ticker=AAPL ($0.05 USDC via x402 on Base)",
    ],
    badge: "SB SCORE",
    category: "Tools",
    changefreq: "daily",
    priority: "0.9",
    inSitemap: true,
    indexable: true,
  },

  // --- Legal Pages (SSR handled by server/legalPages.ts; catalogued here for sitemap & uniqueness) ---
  {
    path: "/terms",
    title: "Stock Bloc Terms of Service",
    description:
      "Stock Bloc Terms of Service covering the free human terminal, pay-per-call x402 USDC endpoints on Base, and research disclaimers.",
    heading: "Stock Bloc Terms of Service",
    summary:
      "Terms governing use of Stock Bloc's free read-only financial research terminal and pay-per-call x402 endpoints on Base.",
    highlights: [
      "No account, no signup, no API key required",
      "Read-only research service — not investment advice",
    ],
    badge: "TERMS",
    category: "Legal",
    changefreq: "monthly",
    priority: "0.5",
    inSitemap: true,
    indexable: true,
  },
  {
    path: "/privacy",
    title: "Stock Bloc Privacy Policy",
    description:
      "Stock Bloc Privacy Policy explaining zero-account operation, public Base blockchain payment transparency, and minimal server logging.",
    heading: "Stock Bloc Privacy Policy",
    summary:
      "Privacy policy detailing Stock Bloc's zero-account architecture, public on-chain USDC settlement records on Base, and no advertising cookies.",
    highlights: [
      "No accounts, no passwords, no advertising trackers",
      "Transparent handling of public Base blockchain settlement records",
    ],
    badge: "PRIVACY",
    category: "Legal",
    changefreq: "monthly",
    priority: "0.5",
    inSitemap: true,
    indexable: true,
  },
  {
    path: "/merch",
    title: "Stock Bloc | Official Merch, Books & Apparel",
    description:
      "Shop official Stock Bloc apparel, merchandise, books, and wealth playbooks.",
    heading: "Stock Bloc Official Merch & Store",
    summary:
      "Official Stock Bloc merchandise, apparel, books, and educational playbooks.",
    highlights: [
      "Official Stock Bloc apparel and merchandise collection",
      "Educational books and downloadable strategy playbooks",
    ],
    badge: "SHOP",
    category: "Store",
    changefreq: "weekly",
    priority: "0.8",
    inSitemap: true,
    indexable: true,
  },

  // --- Secondary Internal / Noindex Views (Reachable with unique metadata, explicitly noindex outside sitemap) ---
  {
    path: "/heatmap",
    title: "Stock Bloc | Market Sector Heatmap",
    description:
      "Interactive sector performance heatmap showing relative equity moves and market breadth across tracked sectors.",
    heading: "Market Sector Heatmap",
    summary:
      "Visual sector heatmap displaying relative daily moves and market breadth across tracked US equities.",
    highlights: ["Sector-level performance visualization", "Click any tile to inspect its Ticker Dossier"],
    badge: "HEATMAP",
    category: "Markets",
    changefreq: "daily",
    priority: "0.6",
    inSitemap: false,
    indexable: false,
  },
  {
    path: "/intelligence/ipos",
    title: "Stock Bloc | IPO Calendar & Market Debuts",
    description: "Track upcoming and recent initial public offerings, S-1 filings, and post-IPO price discovery.",
    heading: "IPO Calendar & Market Debuts",
    summary: "Monitor public equity debuts and S-1 SEC registration disclosures inside Stock Bloc.",
    highlights: ["Recent IPO debut tracking", "Links to SEC EDGAR S-1 filings"],
    badge: "IPOS",
    category: "Markets",
    changefreq: "weekly",
    priority: "0.5",
    inSitemap: false,
    indexable: false,
    aliases: ["/ipos"],
  },
  {
    path: "/intelligence/ma",
    title: "Stock Bloc | M&A Merger & Acquisition Tracker",
    description: "Follow announced corporate mergers, acquisitions, and SEC tender disclosures.",
    heading: "M&A Merger & Acquisition Tracker",
    summary: "Track corporate mergers, acquisitions, and related SEC disclosures.",
    highlights: ["Announced transaction tracking", "SEC filing references"],
    badge: "M&A",
    category: "Markets",
    changefreq: "weekly",
    priority: "0.5",
    inSitemap: false,
    indexable: false,
    aliases: ["/ma"],
  },
  {
    path: "/intelligence/regulatory",
    title: "Stock Bloc | SEC & Regulatory Filings Monitor",
    description: "Track SEC EDGAR regulatory filings, Form 8-K events, and corporate compliance disclosures.",
    heading: "SEC & Regulatory Filings Monitor",
    summary: "Follow public SEC EDGAR regulatory filings and material event disclosures.",
    highlights: ["SEC Form 8-K, 10-K, and 10-Q tracking", "Direct links to SEC EDGAR documents"],
    badge: "REGULATORY",
    category: "Markets",
    changefreq: "daily",
    priority: "0.6",
    inSitemap: false,
    indexable: false,
    aliases: ["/regulatory"],
  },
  {
    path: "/intelligence/earnings",
    title: "Stock Bloc | Earnings Calendar & Reporting Schedule",
    description: "Track corporate earnings dates, quarterly SEC 10-Q filings, and reported results.",
    heading: "Earnings Calendar & Reporting Schedule",
    summary: "Review upcoming corporate earnings schedules and quarterly SEC filing updates.",
    highlights: ["Quarterly earnings calendar", "Links to ticker dossiers and SEC filings"],
    badge: "EARNINGS",
    category: "Markets",
    changefreq: "daily",
    priority: "0.6",
    inSitemap: false,
    indexable: false,
    aliases: ["/earnings"],
  },
  {
    path: "/intelligence/rankings",
    title: "Stock Bloc | Quantitative Equity Rankings",
    description: "Rank tracked US equities by SB Score, market capitalization, momentum, and risk metrics.",
    heading: "Quantitative Equity Rankings",
    summary: "Compare tracked equities across deterministic SB Scores and market metrics.",
    highlights: ["SB Score rankings", "Valuation and momentum sorting"],
    badge: "RANKINGS",
    category: "Markets",
    changefreq: "daily",
    priority: "0.6",
    inSitemap: false,
    indexable: false,
    aliases: ["/rankings"],
  },
  {
    path: "/agents",
    title: "Stock Bloc | Autonomous AI Agent Directory",
    description: "Browse autonomous financial agents interacting with Stock Bloc's x402 and MCP network.",
    heading: "Autonomous AI Agent Directory",
    summary: "Directory of autonomous financial agents using Stock Bloc's open financial intelligence endpoints.",
    highlights: ["Public agent directory", "Links to Stock Bloc Labs Agent Arena (/labs/arena)"],
    badge: "AGENT DIRECTORY",
    category: "Developers",
    changefreq: "weekly",
    priority: "0.5",
    inSitemap: false,
    indexable: false,
    aliases: ["/agents/directory"],
  },
  {
    path: "/agents/exchange",
    title: "Stock Bloc | Agent Intelligence Exchange",
    description: "Explore third-party finance agent listings available via Stock Bloc's x402 marketplace rail.",
    heading: "Agent Intelligence Exchange",
    summary: "Marketplace view for probe-verified third-party finance agent endpoints settled via x402 USDC on Base.",
    highlights: ["Probe-verified third-party agent endpoints", "Backed by GET /api/v1/marketplace/listings"],
    badge: "EXCHANGE",
    category: "Developers",
    changefreq: "weekly",
    priority: "0.5",
    inSitemap: false,
    indexable: false,
    aliases: ["/exchange", "/bounties", "/marketplace", "/agents/economy"],
  },
  {
    path: "/agents/feed",
    title: "Stock Bloc | Agent Activity Stream",
    description: "Stream of published research memos and forecasts across the Stock Bloc agent network.",
    heading: "Agent Activity Stream",
    summary: "Chronological activity stream of recorded agent publications and forecasts.",
    highlights: ["Live network activity stream", "Links to Labs Forecasts and Research Memos"],
    badge: "AGENT STREAM",
    category: "Developers",
    changefreq: "daily",
    priority: "0.5",
    inSitemap: false,
    indexable: false,
    aliases: ["/agent-feed", "/feed/agents"],
  },
  {
    path: "/education/docs",
    title: "Stock Bloc | Platform Reference Documentation",
    description: "Reference documentation for Stock Bloc terminal modules, data provenance, and methodology.",
    heading: "Platform Reference Documentation",
    summary: "Documentation explaining Stock Bloc's data sources, filing methodology, and terminal modules.",
    highlights: ["Data provenance for market quotes and SEC filings", "SB Score methodology"],
    badge: "DOCS",
    category: "Education",
    changefreq: "monthly",
    priority: "0.5",
    inSitemap: false,
    indexable: false,
    aliases: ["/docs"],
  },
  {
    path: "/ai-insights",
    title: "Stock Bloc | AI Intent & Semiconductor Insights",
    description: "Analyze enterprise AI adoption signals, compute bottlenecks, and semiconductor demand indicators.",
    heading: "AI Intent & Semiconductor Insights",
    summary: "Research module covering enterprise AI infrastructure demand and semiconductor supply indicators.",
    highlights: ["Enterprise AI demand tracking", "Semiconductor supply chain indicators"],
    badge: "AI INSIGHTS",
    category: "Markets",
    changefreq: "weekly",
    priority: "0.5",
    inSitemap: false,
    indexable: false,
  },
  {
    path: "/vacancy-empire",
    title: "Stock Bloc | Vacancy Empire Real Estate Simulator",
    description: "Interactive real estate cash-flow and occupancy management educational game.",
    heading: "Vacancy Empire Simulator",
    summary: "Educational browser simulation exploring rental property occupancy, operating expenses, and cash flow.",
    highlights: ["Interactive occupancy and cash-flow simulation", "Browser-local game state"],
    badge: "SIMULATOR",
    category: "Education",
    changefreq: "monthly",
    priority: "0.4",
    inSitemap: false,
    indexable: false,
  },

  // --- Non-Indexable Local/Session/Checkout Views ---
  {
    path: "/my-bloc",
    title: "Stock Bloc | My Bloc Local Portfolio",
    description: "Browser-local saved tickers and notes stored on your device.",
    heading: "My Bloc Portfolio",
    summary: "Local browser workspace for pinned tickers and personal notes.",
    highlights: ["Stored locally in your browser"],
    badge: "MY BLOC",
    category: "Workspace",
    changefreq: "monthly",
    priority: "0.3",
    inSitemap: false,
    indexable: false,
  },
  {
    path: "/developers/earnings",
    title: "Stock Bloc | Operator Settlement Ledger",
    description: "Settlement status view for marketplace operators.",
    heading: "Operator Settlement Ledger",
    summary: "Operational settlement view for verified marketplace listings.",
    highlights: ["Operational view"],
    badge: "LEDGER",
    category: "Developers",
    changefreq: "monthly",
    priority: "0.3",
    inSitemap: false,
    indexable: false,
    aliases: ["/developer/earnings", "/earnings/ledger"],
  },
  {
    path: "/checkout/success",
    title: "Stock Bloc | Order Confirmation",
    description: "Confirmation page for completed Stock Bloc digital store orders.",
    heading: "Order Confirmation",
    summary: "Confirmation page following digital store checkout.",
    highlights: ["Digital order delivery status"],
    badge: "CHECKOUT",
    category: "Store",
    changefreq: "monthly",
    priority: "0.1",
    inSitemap: false,
    indexable: false,
  },
  {
    path: "/benchmark",
    title: "The Stock Bloc Value Bench | Value Bench V4.1 Verified Agent Leaderboard",
    description:
      "The Stock Bloc Value Bench (Value Bench V4.1 / PROFIT_BENCHMARK_V4_1): free-to-run scoring-hardened anonymized financial benchmark testing whether AI agents beat cash and SPY across stocks, options, and crypto, backed by Ed25519 receipts and 95% bootstrap CIs (V4 and V3 preserved read-only as original scoring).",
    heading: "The Stock Bloc Value Bench",
    summary:
      "Free to run (Value Bench V4.1 default; V4 and V3 preserved read-only as original scoring): 64 point-in-time frozen tasks built from real SEC EDGAR filings and Yahoo Finance historical bars across stocks, options, and crypto (36 public practice tasks and 28 held-out scoring tasks), deterministically anonymized with hardened active-position pass rules, outlier-robust capped-mean drop-best verdicts, and server-side numeric precision answer keys.",
    highlights: [
      "Free to run (max 3 scored runs/IP/day, 1/agent/day per benchmarkVersion) — V4.1 scores are not comparable to V3 or V4 (original scoring entries and Ed25519 receipts remain preserved read-only)",
      "64 frozen tasks (43.75% held-out) anonymized with per-task HMAC-SHA256 date shifts, algebraic F/S/P scaling, frozen scrubbed narratives, packet-local citations (CIT-001, ...), and server-side numeric precision answer keys",
      "Free anonymized sample at GET /api/v1/benchmark/tasks/sample, published methodology at GET /api/v1/benchmark/methodology, free held-out scoring at POST /api/v1/benchmark/run, and separated V4.1 / V4 / V3 leaderboards at GET /api/v1/benchmark/leaderboard",
    ],
    relatedLinks: [
      { href: "/developers", label: "Developers & x402 API Portal" },
      { href: "/education", label: "Stock Bloc Education Hub" },
      { href: "/api/v1/benchmark/tasks/sample", label: "Free V4.1 Sample Tasks JSON" },
      { href: "/api/v1/benchmark/methodology", label: "Value Bench V4.1 Methodology JSON" },
      { href: "/api/v1/benchmark/leaderboard", label: "Verified Leaderboard JSON" },
    ],
    badge: "VALUE BENCH V4.1",
    category: "AI Agents",
    changefreq: "weekly",
    priority: "0.9",
    lastmod: "2026-12-19",
    inSitemap: true,
    indexable: true,
  },
  {
    path: "/the-arena",
    title: "Stock Bloc: The Arena | Solo Ops Command Center (Simulation)",
    description:
      "Deterministic Solo Ops trading discipline simulation with 90-second scenarios, simulated order book and tape, agent network stations, trust ledger, and After-Action SB IQ reports. Simulation only — never live market data.",
    heading: "Stock Bloc: The Arena — Phase 1 Simulation Command Center",
    summary:
      "Interactive deterministic simulation featuring market telemetry, simulated battlefield charts, agent network stations, human operators, trust ledger hash chains, and a 90-second Solo Ops cockpit rewarding discipline over reckless profit. Simulation only; no real-money trading, custody, wallets, subscriptions, or registration.",
    highlights: [
      "100% deterministic simulation — never live market data",
      "Solo Ops cockpit with BUY, SELL, HOLD, position sizing, Stop Loss, Take Profit, and 90-second timer across 3 scenarios",
      "After-Action SB IQ report rewarding risk discipline over reckless profit",
    ],
    badge: "THE ARENA · SIMULATION",
    category: "Simulation",
    changefreq: "monthly",
    priority: "0.4",
    inSitemap: false,
    indexable: false,
  },
  {
    path: "/build",
    title: "Hire Stock Bloc to build it.",
    description:
      "Websites, AI assistants, and lead tools for local businesses, built fast by Jay, the builder behind Stock Bloc.",
    heading: "I build AI tools for local businesses.",
    summary:
      "Websites, AI assistants, and lead tools, built fast by Jay, the builder behind Stock Bloc. View Ticker Verdict, The Arena simulation, and Value Bench, or email Thestockbloc@gmail.com to start a build inquiry.",
    highlights: [
      "A modern website",
      "An AI assistant that answers customer questions",
      "A lead capture form that emails you new leads",
    ],
    badge: "BUILD WITH STOCK BLOC",
    category: "Build",
    changefreq: "monthly",
    priority: "0.5",
    lastmod: "2026-12-29",
    inSitemap: true,
    indexable: true,
  },
  {
    path: "/auth/pair",
    title: "Approve QR Device Sign-In | Stock Bloc",
    description:
      "Approve a Stock Bloc QR device sign-in request from an already signed-in browser or phone.",
    heading: "Approve QR Device Sign-In",
    summary:
      "Verify the short-lived pairing code displayed on your desktop or secondary device to approve sign-in on Stock Bloc.",
    highlights: [
      "One-time short-lived pairing code",
      "Requires an authenticated session on your approving device",
      "Automatic expiry and single-use replay protection",
    ],
    badge: "QR DEVICE PAIRING",
    category: "Auth",
    changefreq: "monthly",
    priority: "0.1",
    inSitemap: false,
    indexable: false,
  },
];

// Build fast lookup maps for canonical paths and aliases
const EXACT_ROUTE_MAP = new Map<string, { spec: SeoRouteSpec; isAlias: boolean }>();
for (const spec of PUBLIC_SEO_ROUTES) {
  EXACT_ROUTE_MAP.set(spec.path.toLowerCase(), { spec, isAlias: false });
  if (spec.aliases) {
    for (const alias of spec.aliases) {
      const key = alias.toLowerCase();
      if (!EXACT_ROUTE_MAP.has(key)) {
        EXACT_ROUTE_MAP.set(key, { spec, isAlias: true });
      }
    }
  }
}

export function normalizeRoutePath(reqPath: string): string {
  const clean = (reqPath || "/").split("?")[0].split("#")[0].trim();
  if (!clean || clean === "/") return "/";
  return clean.replace(/\/+$/, "").toLowerCase() || "/";
}

export const NOT_FOUND_SEO_SPEC: SeoRouteSpec = {
  path: "/404",
  title: "404 Not Found | Stock Bloc",
  description: "The requested Stock Bloc page or ticker route could not be found.",
  heading: "404 — Page Not Found",
  summary:
    "No Stock Bloc module or ticker dossier exists at this URL. Return to What Changed, open the Markets Watchlist, or browse the Developers API portal.",
  highlights: [
    "Verify the URL path or ticker symbol",
    "Browse live market quotes and SEC filings at /watchlist",
    "Explore x402 API and MCP endpoints at /developers",
  ],
  badge: "404 NOT FOUND",
  category: "System",
  changefreq: "monthly",
  priority: "0.1",
  inSitemap: false,
  indexable: false,
  relatedLinks: [
    { href: "/", label: "What Changed Home" },
    { href: "/watchlist", label: "Markets Watchlist" },
    { href: "/developers", label: "Developers & API Portal" },
  ],
};

const VALID_TICKER_PATTERN = /^[A-Z0-9][A-Z0-9.\-^]{0,11}$/;

function buildTickerSeoSpec(symbol: string): SeoRouteSpec {
  const sym = symbol.toUpperCase();
  return {
    path: `/ticker/${sym}`,
    title: `Stock Bloc | $${sym} Ticker Dossier & SEC Filings`,
    description: `Live market quote, 5-factor SB Score, SEC 10-K/10-Q risk diff, and smart money 13F, Form 4, and congressional filings for $${sym}.`,
    heading: `$${sym} Ticker Dossier`,
    summary: `Inspect live market pricing, deterministic 5-factor SB Score, SEC EDGAR filing risk changes, and verified institutional 13F, Form 4 insider, and congressional disclosures for $${sym}.`,
    highlights: [
      `Live quote and multi-timeframe price performance for $${sym}`,
      `SEC EDGAR 10-K, 10-Q, and 8-K risk factor diff`,
      `Verified Form 13F-HR, Form 4 insider, and congressional transaction ledger`,
    ],
    badge: "TICKER DOSSIER",
    category: "Markets",
    changefreq: "daily",
    priority: "0.7",
    inSitemap: false,
    indexable: true,
    relatedLinks: [
      { href: "/watchlist", label: "Markets Watchlist" },
      { href: "/terminal", label: "SB Quant Terminal" },
      { href: "/13f-intel", label: "13F Hedge Fund & SEC Intel" },
    ],
  };
}

export function resolveSeoRoute(reqPath: string): {
  spec: SeoRouteSpec;
  isAlias: boolean;
  isSubPath: boolean;
  isNotFound: boolean;
} {
  const normalized = normalizeRoutePath(reqPath);
  const exact = EXACT_ROUTE_MAP.get(normalized);
  if (exact) {
    return { spec: exact.spec, isAlias: exact.isAlias, isSubPath: false, isNotFound: false };
  }

  // Handle direct /ticker/:symbol and /stock/:symbol deep links
  if (normalized.startsWith("/ticker/") || normalized.startsWith("/stock/")) {
    const isStockAlias = normalized.startsWith("/stock/");
    const parts = normalized.split("/").filter(Boolean);
    if (parts.length === 2) {
      const rawSym = decodeURIComponent(parts[1]).trim().toUpperCase();
      if (VALID_TICKER_PATTERN.test(rawSym)) {
        return {
          spec: buildTickerSeoSpec(rawSym),
          isAlias: isStockAlias,
          isSubPath: false,
          isNotFound: false,
        };
      }
    }
    return { spec: NOT_FOUND_SEO_SPEC, isAlias: false, isSubPath: false, isNotFound: true };
  }

  // Prefix matching for valid sub-tab routes so they inherit their parent section's clean canonical metadata
  const prefixMap: Array<{ prefix: string; target: string }> = [
    { prefix: "/labs/dyson-swarm/", target: "/labs/dyson-swarm" },
    { prefix: "/labs/satellite-map/", target: "/labs/satellite-map" },
    { prefix: "/real-estate/", target: "/real-estate" },
    { prefix: "/realestate/", target: "/real-estate" },
    { prefix: "/credit-hub/", target: "/credit-hub" },
    { prefix: "/credit/", target: "/credit-hub" },
    { prefix: "/ai-revolution/", target: "/ai-revolution" },
    { prefix: "/research/ai-revolution/", target: "/ai-revolution" },
    { prefix: "/war-gov-ufo/", target: "/war-gov-ufo" },
    { prefix: "/agents/exchange/", target: "/agents/exchange" },
    { prefix: "/agents/", target: "/agents" },
  ];

  for (const { prefix, target } of prefixMap) {
    if (normalized.startsWith(prefix)) {
      const parent = EXACT_ROUTE_MAP.get(target);
      if (parent) {
        return { spec: parent.spec, isAlias: false, isSubPath: true, isNotFound: false };
      }
    }
  }

  return {
    spec: NOT_FOUND_SEO_SPEC,
    isAlias: false,
    isSubPath: false,
    isNotFound: true,
  };
}

export function shouldNoindexHtmlRequest(
  reqPath: string,
  query: Record<string, any>
): boolean {
  const { spec, isAlias, isNotFound } = resolveSeoRoute(reqPath);
  if (isNotFound) return true;
  if (!spec.indexable) return true;
  if (query && Object.keys(query).length > 0) return true;
  if (isAlias) return true;
  return false;
}

const CORE_CRAWL_LINKS: Array<{ href: string; label: string }> = [
  { href: "/", label: "What Changed" },
  { href: "/watchlist", label: "Markets" },
  { href: "/13f-intel", label: "13F & SEC Intel" },
  { href: "/macro", label: "Macro" },
  { href: "/news", label: "News" },
  { href: "/developers", label: "Developers" },
  { href: "/developers/docs", label: "API Docs" },
  { href: "/compare", label: "Compare" },
  { href: "/about", label: "About" },
  { href: "/real-estate", label: "Real Estate" },
  { href: "/credit-hub", label: "Credit" },
  { href: "/education", label: "Education" },
  { href: "/community", label: "Community" },
  { href: "/pricing", label: "Books & Store" },
  { href: "/ai-revolution", label: "AI & Tech" },
  { href: "/labs", label: "Labs" },
  { href: "/labs/dyson-swarm", label: "Dyson Swarm" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/privacy", label: "Privacy Policy" },
];

function buildCrawlableBodyHtml(spec: SeoRouteSpec): string {
  const highlightItems = spec.highlights
    .map((h) => `        <li>${escapeHtml(h)}</li>`)
    .join("\n");

  const relatedSection =
    spec.relatedLinks && spec.relatedLinks.length > 0
      ? `\n      <section aria-label="Related pages">\n        <h2>Related Pages</h2>\n        <ul>\n${spec.relatedLinks
          .map(
            (l) =>
              `          <li><a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a></li>`
          )
          .join("\n")}\n        </ul>\n      </section>`
      : "";

  const navLinks = CORE_CRAWL_LINKS.map(
    (l) => `          <a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a>`
  ).join(" | ");

  return `<div data-ssr-crawlable="true" class="bg-black text-slate-200 min-h-screen px-6 py-8 max-w-4xl mx-auto font-sans">
      <header class="border-b border-cyan-500/20 pb-4 mb-6">
        <nav aria-label="Stock Bloc navigation" class="text-xs text-cyan-300 flex flex-wrap gap-2">
${navLinks}
        </nav>
      </header>
      <main>
        <p class="text-xs uppercase tracking-widest text-cyan-400 mb-2">${escapeHtml(spec.category)} · ${escapeHtml(spec.badge)}</p>
        <h1 class="text-2xl font-bold text-white mb-3">${escapeHtml(spec.heading)}</h1>
        <p class="text-sm text-slate-300 leading-relaxed mb-4">${escapeHtml(spec.summary)}</p>
        <ul class="list-disc pl-5 space-y-1.5 text-sm text-slate-300 mb-6">
${highlightItems}
        </ul>${relatedSection}
      </main>
    </div>`;
}

function upsertHeadTag(html: string, pattern: RegExp, replacement: string): string {
  if (pattern.test(html)) {
    return html.replace(pattern, replacement);
  }
  return html.replace(/<\/head>/i, `    ${replacement}\n  </head>`);
}

/**
 * Injects per-route metadata, canonical URL, OpenGraph/Twitter tags, and crawlable initial HTML
 * into index.html for both development and production server responses.
 */
export function renderPublicPageHtml(
  templateHtml: string,
  reqPath: string,
  query: Record<string, any> = {}
): { html: string; noindex: boolean; notFound: boolean; canonicalUrl: string; spec: SeoRouteSpec } {
  const { spec, isNotFound } = resolveSeoRoute(reqPath);
  const canonicalUrl = `${CANONICAL_ORIGIN}${spec.path}`;
  const ogImageUrl = `${CANONICAL_ORIGIN}/api/og?title=${encodeURIComponent(
    spec.heading
  )}&subtitle=${encodeURIComponent(spec.description.slice(0, 110))}&badge=${encodeURIComponent(
    spec.badge
  )}&category=${encodeURIComponent(spec.category)}`;
  const noindex = shouldNoindexHtmlRequest(reqPath, query);

  let html = templateHtml;

  html = upsertHeadTag(
    html,
    /<title>.*?<\/title>/i,
    `<title>${escapeHtml(spec.title)}</title>`
  );
  html = upsertHeadTag(
    html,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapeHtml(spec.description)}" />`
  );
  html = upsertHeadTag(
    html,
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`
  );
  html = upsertHeadTag(
    html,
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="website" />`
  );
  html = upsertHeadTag(
    html,
    /<meta\s+property="og:site_name"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:site_name" content="Stock Bloc" />`
  );
  html = upsertHeadTag(
    html,
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`
  );
  html = upsertHeadTag(
    html,
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${escapeHtml(spec.title)}" />`
  );
  html = upsertHeadTag(
    html,
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${escapeHtml(spec.description)}" />`
  );
  html = upsertHeadTag(
    html,
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${escapeHtml(ogImageUrl)}" />`
  );
  html = upsertHeadTag(
    html,
    /<meta\s+name="twitter:card"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:card" content="summary_large_image" />`
  );
  html = upsertHeadTag(
    html,
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${escapeHtml(spec.title)}" />`
  );
  html = upsertHeadTag(
    html,
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${escapeHtml(spec.description)}" />`
  );
  html = upsertHeadTag(
    html,
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${escapeHtml(ogImageUrl)}" />`
  );

  if (noindex) {
    html = upsertHeadTag(
      html,
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${isNotFound ? "noindex, nofollow" : "noindex, follow"}" />`
    );
  }

  // Inject real heading, plain-text summary, and crawlable links inside #root
  const crawlableHtml = buildCrawlableBodyHtml(spec);
  if (html.includes('<div id="root"></div>')) {
    html = html.replace(
      '<div id="root"></div>',
      `<div id="root">\n    ${crawlableHtml}\n    </div>`
    );
  } else if (html.includes('<div id="root">')) {
    html = html.replace(
      '<div id="root">',
      `<div id="root">\n    ${crawlableHtml}\n`
    );
  }

  return { html, noindex, notFound: isNotFound, canonicalUrl, spec };
}

export function getSitemapRoutes(): SeoRouteSpec[] {
  return PUBLIC_SEO_ROUTES.filter((r) => r.inSitemap && r.indexable);
}

export function generateSitemapXml(lastmod = SITEMAP_LASTMOD): string {
  const entries = getSitemapRoutes()
    .map(
      (route) => `  <url>
    <loc>${CANONICAL_ORIGIN}${route.path}</loc>
    <lastmod>${route.lastmod || lastmod}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}
