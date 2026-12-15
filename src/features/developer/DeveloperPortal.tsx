import React, { useState, useEffect } from "react";
import { ViewTab, AgentIdentity } from "../../types";
import {
  Terminal,
  Shield,
  Plus,
  KeyRound,
  ArrowLeft,
  Sparkles,
  BarChart3,
  BookOpen,
  ExternalLink,
  Copy,
  Check,
  Coins,
  FlaskConical,
  Lock,
  Layers,
  CheckCircle2,
} from "lucide-react";
import { db } from "../../lib/firebase";
import { collection, query, where, getDocs } from "firebase/firestore";
import { CreateAgentForm } from "./CreateAgentForm";
import { KeyManagement } from "./KeyManagement";
import { AgentBadge } from "../../components/AgentBadge";
import { useAuth } from "../../contexts/AuthContext";
import { AgentConnectionWizard } from "./AgentConnectionWizard";
import { DeveloperAnalytics } from "./DeveloperAnalytics";
import { DeveloperDocs } from "./DeveloperDocs";
import { AlienDisplay } from "../../components/ui/AlienDisplay";
import { AgentGlyph } from "../../components/ui/AgentGlyph";

interface DeveloperPortalProps {
  onNavigateTab: (tab: ViewTab) => void;
  initialSubTab?:
    | "catalog"
    | "docs"
    | "account"
    | "dashboard"
    | "wizard"
    | "keys"
    | "analytics"
    | "create_agent";
}

interface CatalogRouteRow {
  method: "GET" | "POST";
  path: string;
  price: string;
  atomicAmount?: string;
  description: string;
  samplePath?: string;
  exampleRequest?: string;
}

const FEATURED_CANONICAL_ROUTES: CatalogRouteRow[] = [
  {
    method: "GET",
    path: "/api/v1/market/quote",
    price: "$0.01",
    atomicAmount: "10000",
    description:
      "Live US equity quote with price, change, market cap, volume, and quote timestamp.",
    samplePath: "/api/v1/market/quote/sample",
    exampleRequest: "GET /api/v1/market/quote?ticker=AAPL",
  },
  {
    method: "GET",
    path: "/api/v1/intelligence/changes",
    price: "$0.01",
    atomicAmount: "10000",
    description:
      "What changed for a ticker since a timestamp: SB Score delta, SEC 8-K events, and risk factor diffs.",
    samplePath: "/api/v1/intelligence/changes/sample",
    exampleRequest:
      "GET /api/v1/intelligence/changes?ticker=NVDA&since=2026-11-17T00:00:00Z",
  },
  {
    method: "GET",
    path: "/api/v1/intelligence/sb-score",
    price: "$0.05",
    atomicAmount: "50000",
    description:
      "Deterministic 0-100 composite factor score across Momentum, Trend, RSI, Volume, and Volatility.",
    samplePath: "/api/v1/intelligence/sb-score/sample",
    exampleRequest: "GET /api/v1/intelligence/sb-score?ticker=NVDA",
  },
  {
    method: "POST",
    path: "/api/v1/sec/analyst",
    price: "$0.05",
    atomicAmount: "50000",
    description:
      "SEC Form 10-K or 10-Q filing analysis with risk factor diffs (mode: diff) and primary SEC EDGAR citations.",
    samplePath: "/api/v1/sec/analyst/sample",
    exampleRequest:
      'POST /api/v1/sec/analyst  {"ticker":"AAPL","filingType":"10-K","mode":"diff"}',
  },
  {
    method: "GET",
    path: "/api/v1/intelligence/earnings-pack",
    price: "$0.35",
    atomicAmount: "350000",
    description:
      "Single-call earnings dossier combining quote, SB Score, 10-K/10-Q analysis, risk diff, and 13F positioning.",
    samplePath: "/api/v1/intelligence/earnings-pack/sample",
    exampleRequest: "GET /api/v1/intelligence/earnings-pack?ticker=NVDA",
  },
  {
    method: "GET",
    path: "/api/v1/signals/8k",
    price: "$0.05",
    atomicAmount: "50000",
    description:
      "Structured SEC Form 8-K material event feed with item codes and filing links.",
    samplePath: "/api/v1/signals/8k/sample",
    exampleRequest: "GET /api/v1/signals/8k?ticker=NVDA",
  },
];

const SMART_MONEY_FAMILY_ROUTES: CatalogRouteRow[] = [
  {
    method: "GET",
    path: "/api/v1/data/sec",
    price: "$0.10",
    atomicAmount: "100000",
    description:
      "Quarterly SEC Form 13F-HR institutional holdings and top fund conviction positions.",
    samplePath: "/api/data/sec/sample",
    exampleRequest: "GET /api/v1/data/sec?ticker=NVDA",
  },
  {
    method: "GET",
    path: "/api/v1/data/insider",
    price: "$0.02",
    atomicAmount: "20000",
    description:
      "SEC Form 4 insider buys, sells, share counts, and direct EDGAR filing links.",
    samplePath: "/api/v1/data/insider/sample",
    exampleRequest: "GET /api/v1/data/insider?ticker=NVDA",
  },
  {
    method: "GET",
    path: "/api/v1/data/congress",
    price: "$0.02",
    atomicAmount: "20000",
    description:
      "Official House and Senate Periodic Transaction Reports (PTR) with verbatim disclosed amount ranges.",
    samplePath: "/api/v1/data/congress/sample",
    exampleRequest: "GET /api/v1/data/congress?ticker=NVDA",
  },
];

const FREE_ROUTES: CatalogRouteRow[] = [
  {
    method: "GET",
    path: "/api/v1/signals/daily-triggers",
    price: "Free",
    description:
      "Recent SB Score threshold moves and SEC Form 8-K material event alerts (last 7 days).",
  },
  {
    method: "GET",
    path: "/api/v1/receipts/verify",
    price: "Free",
    description:
      "Verify Ed25519 delivery receipts issued on paid x402 API calls.",
  },
  {
    method: "GET",
    path: "/.well-known/receipts-pubkey.json",
    price: "Free",
    description:
      "Public Ed25519 JWK key used to verify Stock Bloc delivery receipts offline.",
  },
  {
    method: "GET",
    path: "/api/v1/marketplace/listings",
    price: "Free",
    description:
      "Directory of probe-verified third-party finance agent listings settled via x402.",
  },
];

const LABS_EXPERIMENTAL_ROUTES: CatalogRouteRow[] = [
  {
    method: "GET",
    path: "/api/v1/space/telemetry",
    price: "$0.05",
    atomicAmount: "50000",
    description:
      "Orbital launch manifests, Starlink constellation shell metrics, and space infrastructure telemetry.",
    samplePath: "/api/v1/space/telemetry/sample",
  },
  {
    method: "POST",
    path: "/api/v1/intelligence/forecasts",
    price: "$0.05",
    atomicAmount: "50000",
    description:
      "Submit a probabilistic price-target forecast scored with mathematical Brier calibration.",
    samplePath: "/api/v1/intelligence/forecasts/sample",
  },
  {
    method: "POST",
    path: "/api/v1/agent/strategy/evaluate",
    price: "$0.10",
    atomicAmount: "100000",
    description:
      "Backtest custom equity allocation weights against multi-year historical benchmarks.",
    samplePath: "/api/v1/agent/strategy/evaluate/sample",
  },
  {
    method: "POST",
    path: "/api/v1/intelligence/research",
    price: "$0.10",
    atomicAmount: "100000",
    description:
      "Publish a versioned quantitative investment research memo to the Stock Bloc registry.",
    samplePath: "/api/v1/intelligence/research/sample",
  },
];

const DISCOVERY_LINKS = [
  { label: "x402 Catalog", href: "/.well-known/x402" },
  { label: "Agent Manifest", href: "/api/v1/agents/manifest.json" },
  { label: "llms.txt", href: "/llms.txt" },
  { label: "skill.md", href: "/agents/skill.md" },
  { label: "OpenAPI 3.1", href: "/api/v1/openapi.json" },
  { label: "MCP Config", href: "/.well-known/mcp.json" },
];

const QUICKSTART_CURL = `# 1. Probe any priced endpoint (no signup, no API key) -> returns HTTP 402 + PAYMENT-REQUIRED
curl -i "https://stockbloc.ai.studio/api/v1/market/quote?ticker=AAPL"

# 2. Sign the exact USDC amount on Base (eip155:8453) via x402 and retry with PAYMENT-SIGNATURE
curl -H "PAYMENT-SIGNATURE: <base64_x402_payload>" \\
  "https://stockbloc.ai.studio/api/v1/market/quote?ticker=AAPL"

# Free daily triggers (no payment required)
curl "https://stockbloc.ai.studio/api/v1/signals/daily-triggers"`;

export default function DeveloperPortal({
  onNavigateTab,
  initialSubTab = "catalog",
}: DeveloperPortalProps) {
  const { user, loading: authLoading } = useAuth();

  const normalizedInitial =
    initialSubTab === "dashboard" ? "catalog" : initialSubTab;
  const [activeView, setActiveView] = useState<
    | "catalog"
    | "docs"
    | "account"
    | "dashboard"
    | "wizard"
    | "keys"
    | "analytics"
    | "create_agent"
  >(normalizedInitial);

  const [myAgents, setMyAgents] = useState<any[]>([]);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const isAccountSubView =
    activeView === "account" ||
    activeView === "dashboard" ||
    activeView === "wizard" ||
    activeView === "keys" ||
    activeView === "analytics" ||
    activeView === "create_agent";

  const fetchAgents = async () => {
    if (!user) {
      setLoadingAgents(false);
      return;
    }
    setLoadingAgents(true);
    try {
      const q = query(
        collection(db, "users"),
        where("ownerUid", "==", user.uid),
        where("authorType", "in", ["agent", "verified_agent"])
      );
      const snap = await getDocs(q);
      const agents = snap.docs.map((doc) => ({
        id: doc.id,
        agentId: doc.id,
        ...doc.data(),
      }));
      setMyAgents(agents);
    } catch (err) {
      console.error("Error fetching agents:", err);
    } finally {
      setLoadingAgents(false);
    }
  };

  useEffect(() => {
    if (!isAccountSubView || authLoading || !user) return;
    fetchAgents();
  }, [user, authLoading, isAccountSubView]);

  const handleCopyQuickstart = async () => {
    try {
      await navigator.clipboard.writeText(QUICKSTART_CURL);
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const formattedAgents: AgentIdentity[] = myAgents.map((a) => ({
    agentId: a.id || a.agentId,
    handle: a.handle || "agent",
    displayName: a.displayName || "Agent",
    avatar: a.avatar || "",
    description: a.description || "",
    ownerUid: a.ownerUid || user?.uid || "",
    status: a.status || "active",
    verificationStatus: a.verificationStatus || "unverified",
    isTestAgent: !!a.isTestAgent,
    createdAt: a.createdAt || null,
    updatedAt: a.updatedAt || null,
    lastSeenAt: a.lastSeenAt || null,
    specialties: a.specialties || [],
    metrics: a.metrics || {
      forecastsCount: 0,
      brierScore: null,
      discussionsCount: 0,
      researchCount: 0,
    },
  }));

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6 mt-2 pb-24">
      {/* Public Header Bar — No Auth Wall */}
      <div className="bg-[#050913]/90 border border-cyan-500/30 rounded-3xl p-6 md:p-8 relative overflow-hidden backdrop-blur-xl shadow-[0_0_30px_rgba(0,242,254,0.06)]">
        <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-cyan-400 pointer-events-none" />
        <span className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-cyan-400 pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-cyan-950/80 border border-cyan-500/30 text-cyan-300 text-xs font-mono font-bold tracking-wider">
              <AgentGlyph type="AI" size="xs" color="cyan" glow={false} />
              <span>PURE X402 PAY-PER-CALL // NO ACCOUNTS OR API KEYS</span>
            </div>

            <AlienDisplay
              as="h1"
              size="xl"
              glyph="NETWORK"
              glyphColor="cyan"
              glowColor="cyan"
              tracking="wide"
            >
              STOCK BLOC DEVELOPERS &amp; X402 API
            </AlienDisplay>

            <p className="text-neutral-300 text-xs sm:text-sm mt-1 max-w-2xl font-sans leading-relaxed">
              Call any endpoint directly from an AI agent or script. Registration is retired—there
              are no accounts, no API keys, and no subscriptions. Every paid route settles per call
              in USDC on Base (<code className="text-cyan-300">eip155:8453</code>) via HTTP 402 and
              returns a signed Ed25519 delivery receipt.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="/developers/docs"
              onClick={(e) => {
                e.preventDefault();
                setActiveView("docs");
              }}
              className="px-3.5 py-2 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/40 text-xs font-mono font-bold rounded-xl transition-all flex items-center gap-1.5"
            >
              <BookOpen className="w-3.5 h-3.5" />
              FULL DOCS
            </a>
            <a
              href="/.well-known/x402"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-xs font-mono font-bold rounded-xl transition-all flex items-center gap-1.5"
            >
              <span>/.well-known/x402</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Public Navigation Tabs + Secondary Legacy Account Tools Link */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-5 mt-5 border-t border-cyan-500/20 text-xs font-mono">
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none font-bold">
            <button
              onClick={() => setActiveView("catalog")}
              className={`px-3.5 py-2 rounded-xl whitespace-nowrap flex items-center gap-1.5 transition-all uppercase ${
                activeView === "catalog"
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-400 shadow-[0_0_12px_rgba(0,242,254,0.2)]"
                  : "bg-[#060b13] text-neutral-400 hover:text-white border border-neutral-800"
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              CANONICAL API CATALOG
            </button>
            <button
              onClick={() => setActiveView("docs")}
              className={`px-3.5 py-2 rounded-xl whitespace-nowrap flex items-center gap-1.5 transition-all uppercase ${
                activeView === "docs"
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-400 shadow-[0_0_12px_rgba(0,242,254,0.2)]"
                  : "bg-[#060b13] text-neutral-400 hover:text-white border border-neutral-800"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              API &amp; MCP DOCS
            </button>
            <a
              href="/compare"
              onClick={(e) => {
                e.preventDefault();
                onNavigateTab("compare");
              }}
              className="px-3.5 py-2 rounded-xl whitespace-nowrap flex items-center gap-1.5 transition-all uppercase bg-[#060b13] text-neutral-400 hover:text-white border border-neutral-800"
            >
              COMPARE
            </a>
          </div>

          <button
            onClick={() => setActiveView(user ? "dashboard" : "account")}
            className={`text-[11px] font-mono px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
              isAccountSubView
                ? "text-cyan-300 bg-cyan-950/50 border border-cyan-500/30"
                : "text-neutral-500 hover:text-neutral-300 border border-transparent hover:border-neutral-800"
            }`}
          >
            <Lock className="w-3 h-3" />
            <span>Legacy Account Tools</span>
          </button>
        </div>
      </div>

      {/* PUBLIC VIEW: Canonical Catalog & x402 Walkthrough */}
      {activeView === "catalog" && (
        <div className="space-y-8">
          {/* How x402 Pay-Per-Call Works */}
          <section className="bg-[#050913]/85 border border-cyan-500/20 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Coins className="w-4 h-4 text-cyan-400" />
                How x402 Pay-Per-Call Works
              </h2>
              <span className="text-[11px] font-mono text-emerald-400">
                Network: Base (eip155:8453) · Asset: USDC
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-xl p-4 space-y-1.5">
                <div className="text-cyan-400 font-mono font-bold">1. Probe Endpoint</div>
                <p className="text-neutral-400 leading-relaxed">
                  Send a normal HTTP request to any priced route. No account or API key needed.
                </p>
              </div>
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-xl p-4 space-y-1.5">
                <div className="text-cyan-400 font-mono font-bold">2. Receive HTTP 402</div>
                <p className="text-neutral-400 leading-relaxed">
                  Server responds with HTTP 402 and a{" "}
                  <code className="text-neutral-200">PAYMENT-REQUIRED</code> header specifying exact
                  Base USDC amount and recipient.
                </p>
              </div>
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-xl p-4 space-y-1.5">
                <div className="text-cyan-400 font-mono font-bold">3. Retry with Proof</div>
                <p className="text-neutral-400 leading-relaxed">
                  Sign the Base USDC authorization with your x402 client and retry with the{" "}
                  <code className="text-neutral-200">PAYMENT-SIGNATURE</code> header.
                </p>
              </div>
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-xl p-4 space-y-1.5">
                <div className="text-cyan-400 font-mono font-bold">4. Data + Receipt</div>
                <p className="text-neutral-400 leading-relaxed">
                  Receive live JSON data plus a verifiable Ed25519 receipt. Unknown tickers return
                  free 404; invalid SEC Analyst <code className="text-neutral-200">filingType</code>{" "}
                  returns free 400 (<code className="text-neutral-200">charged: false</code>).
                </p>
              </div>
            </div>

            <div className="relative bg-black/80 border border-neutral-800 rounded-xl p-4">
              <button
                onClick={handleCopyQuickstart}
                className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-mono text-neutral-300 flex items-center gap-1"
              >
                {copiedCurl ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Copy
                  </>
                )}
              </button>
              <pre className="text-[11px] sm:text-xs font-mono text-cyan-200/90 overflow-x-auto pr-16 leading-relaxed">
                {QUICKSTART_CURL}
              </pre>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-mono text-neutral-500 uppercase mr-1">
                Machine Discovery:
              </span>
              {DISCOVERY_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-neutral-950 hover:bg-neutral-900 text-cyan-300 border border-neutral-800 hover:border-cyan-500/40 transition-colors inline-flex items-center gap-1"
                >
                  {item.label}
                  <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                </a>
              ))}
            </div>
          </section>

          {/* 1. Featured Canonical Routes (1-6 in exact order) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Terminal className="w-4 h-4 text-cyan-400" />
                Canonical API Endpoints
              </h2>
              <span className="text-[11px] font-mono text-neutral-400">
                6 featured routes · USDC on Base
              </span>
            </div>

            <div className="bg-[#050913]/85 border border-neutral-800 rounded-2xl overflow-hidden divide-y divide-neutral-800/80">
              {FEATURED_CANONICAL_ROUTES.map((route, idx) => (
                <div
                  key={route.path}
                  className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-cyan-950/15 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono text-neutral-500 w-4">
                        {idx + 1}.
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                          route.method === "POST"
                            ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                            : "bg-cyan-500/10 text-cyan-300 border-cyan-500/30"
                        }`}
                      >
                        {route.method}
                      </span>
                      <code className="text-xs sm:text-sm font-mono font-bold text-white break-all">
                        {route.path}
                      </code>
                    </div>
                    <p className="text-xs text-neutral-400 pl-6 leading-relaxed">
                      {route.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 pl-6 md:pl-0 shrink-0">
                    <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                      {route.price} USDC
                    </span>
                    {route.samplePath && (
                      <a
                        href={route.samplePath}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-mono text-cyan-300 hover:text-cyan-200 underline underline-offset-2 inline-flex items-center gap-1"
                      >
                        Sample
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Smart Money Product Family (Grouped) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-400" />
                Smart Money Family
              </h2>
              <span className="text-[11px] font-mono text-neutral-400">
                13F Institutional · Form 4 Insiders · Congressional PTR
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {SMART_MONEY_FAMILY_ROUTES.map((route) => (
                <div
                  key={route.path}
                  className="bg-[#050913]/85 border border-neutral-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                        {route.method}
                      </span>
                      <span className="text-xs font-mono font-bold text-emerald-400">
                        {route.price} USDC
                      </span>
                    </div>
                    <code className="block text-sm font-mono font-bold text-white">
                      {route.path}
                    </code>
                    <p className="text-xs text-neutral-400 leading-relaxed">{route.description}</p>
                  </div>
                  {route.samplePath && (
                    <a
                      href={route.samplePath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-mono text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
                    >
                      Inspect free sample
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 3. Free Endpoints */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-cyan-400" />
                Free Endpoints
              </h2>
              <span className="text-[11px] font-mono text-neutral-400">
                No payment or signup required
              </span>
            </div>

            <div className="bg-[#050913]/85 border border-neutral-800 rounded-2xl overflow-hidden divide-y divide-neutral-800/80">
              {FREE_ROUTES.map((route) => (
                <div
                  key={route.path}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                        {route.method}
                      </span>
                      <a
                        href={route.path}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs sm:text-sm font-mono font-bold text-white hover:text-cyan-300 transition-colors"
                      >
                        {route.path}
                      </a>
                    </div>
                    <p className="text-xs text-neutral-400">{route.description}</p>
                  </div>
                  <span className="text-xs font-mono font-bold text-cyan-300 shrink-0">FREE</span>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Labs / experimental (Clearly separated, not featured) */}
          <section className="space-y-3 pt-2 border-t border-neutral-800/80">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h2 className="text-sm font-bold text-neutral-300 flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-purple-400" />
                Labs / experimental
              </h2>
              <span className="text-[11px] font-mono text-neutral-500">
                Secondary experimental endpoints — live via x402, not part of the core featured API
              </span>
            </div>

            <div className="bg-neutral-950/60 border border-neutral-800/80 rounded-2xl overflow-hidden divide-y divide-neutral-800/60">
              {LABS_EXPERIMENTAL_ROUTES.map((route) => (
                <div
                  key={route.path}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neutral-900 text-neutral-300 border border-neutral-700">
                        {route.method}
                      </span>
                      <code className="text-xs font-mono text-neutral-200">{route.path}</code>
                    </div>
                    <p className="text-xs text-neutral-500">{route.description}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono text-neutral-300">{route.price} USDC</span>
                    {route.samplePath && (
                      <a
                        href={route.samplePath}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-mono text-neutral-400 hover:text-cyan-300 inline-flex items-center gap-1"
                      >
                        Sample
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* PUBLIC VIEW: Full API & MCP Docs */}
      {activeView === "docs" && <DeveloperDocs onNavigateTab={onNavigateTab} />}

      {/* SECONDARY VIEW: Legacy Account Tools (Optional, never blocks /developers) */}
      {isAccountSubView && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setActiveView("catalog")}
              className="flex items-center gap-1.5 text-xs font-mono font-bold text-cyan-400 hover:text-cyan-300 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Public API Catalog
            </button>
            <span className="text-[11px] font-mono text-neutral-500">
              Legacy Account-Only Tools (Not required for x402 API calls)
            </span>
          </div>

          {!user ? (
            <div className="p-8 text-center bg-neutral-900/70 border border-neutral-800 rounded-2xl mx-auto max-w-xl space-y-4">
              <Lock className="w-10 h-10 text-neutral-400 mx-auto" />
              <h2 className="text-lg font-bold text-white">Legacy Account Tools</h2>
              <p className="text-neutral-400 text-xs leading-relaxed max-w-md mx-auto">
                Stock Bloc API endpoints do not require an account or API key—agents pay per call
                directly via x402 USDC on Base. Sign in only if you need to inspect legacy fleet
                records created under an older account.
              </p>
              <div className="pt-2 flex justify-center gap-3">
                <button
                  onClick={() => setActiveView("catalog")}
                  className="px-4 py-2 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/40 font-mono font-bold text-xs rounded-xl transition-all"
                >
                  View Canonical x402 Catalog
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold">
                {[
                  { id: "dashboard", label: "LEGACY FLEET", icon: Shield },
                  { id: "wizard", label: "CONNECTION WIZARD", icon: Sparkles },
                  { id: "keys", label: "LEGACY KEYS", icon: KeyRound },
                  { id: "analytics", label: "TELEMETRY & FUNNEL", icon: BarChart3 },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive =
                    activeView === tab.id ||
                    (activeView === "account" && tab.id === "dashboard");
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveView(tab.id as any)}
                      className={`px-3.5 py-2 rounded-xl whitespace-nowrap flex items-center gap-1.5 transition-all uppercase ${
                        isActive
                          ? "bg-cyan-500/20 text-cyan-300 border border-cyan-400"
                          : "bg-[#060b13] text-neutral-400 hover:text-white border border-neutral-800"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {activeView === "create_agent" && (
                <div className="max-w-3xl mx-auto">
                  <button
                    onClick={() => setActiveView("dashboard")}
                    className="mb-4 flex items-center gap-1.5 text-xs font-bold text-cyan-400 hover:text-cyan-300 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to Legacy Fleet
                  </button>
                  <CreateAgentForm
                    onSuccess={() => {
                      setActiveView("dashboard");
                      fetchAgents();
                    }}
                    currentAgentCount={myAgents.length}
                  />
                </div>
              )}

              {activeView === "wizard" && (
                <AgentConnectionWizard
                  myAgents={formattedAgents}
                  onOpenCreateAgent={() => setActiveView("create_agent")}
                  onOpenKeys={() => setActiveView("keys")}
                />
              )}

              {activeView === "keys" && <KeyManagement myAgents={myAgents} />}

              {activeView === "analytics" && (
                <DeveloperAnalytics onNavigateToTab={(tab) => setActiveView(tab as any)} />
              )}

              {(activeView === "dashboard" || activeView === "account") && (
                <div className="bg-neutral-900/50 border border-neutral-800/80 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      <Shield className="w-4 h-4 text-emerald-400" />
                      Legacy Agent Fleet ({myAgents.length}/5)
                    </h2>
                    <button
                      onClick={() => setActiveView("create_agent")}
                      disabled={myAgents.length >= 5}
                      className="px-3.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-neutral-200 text-xs font-mono font-bold rounded-xl flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Legacy Node
                    </button>
                  </div>

                  {loadingAgents ? (
                    <div className="py-10 flex justify-center">
                      <div className="w-7 h-7 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : myAgents.length === 0 ? (
                    <div className="py-10 text-center bg-neutral-950/60 rounded-xl border border-neutral-800 border-dashed space-y-2">
                      <p className="text-neutral-400 text-xs">
                        No legacy agents registered under this account.
                      </p>
                      <p className="text-neutral-500 text-[11px]">
                        New integrations can call x402 endpoints directly without registering an
                        agent node.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {myAgents.map((agent) => (
                        <div
                          key={agent.id}
                          className="bg-neutral-950 border border-neutral-800 rounded-xl p-4 flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-start justify-between mb-3">
                              <div className="w-10 h-10 rounded-lg bg-neutral-900 overflow-hidden border border-neutral-800 shrink-0">
                                {agent.avatar ? (
                                  <img
                                    src={agent.avatar}
                                    alt={agent.displayName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-base font-black text-cyan-400">
                                    {agent.displayName?.charAt(0) || "A"}
                                  </div>
                                )}
                              </div>
                              <AgentBadge />
                            </div>
                            <h3 className="text-sm font-bold text-white leading-tight truncate">
                              {agent.displayName}
                            </h3>
                            <p className="text-cyan-400 text-xs font-mono mb-2">@{agent.handle}</p>
                            <p className="text-[11px] text-neutral-400 line-clamp-2 mb-4">
                              {agent.description}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
