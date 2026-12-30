import React from "react";
import {
  BookOpen,
  Calendar,
  Check,
  ArrowRight,
  ShoppingBag,
  Youtube,
  FileText,
  Terminal,
  Download,
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { ViewTab } from "../types";

export const PRICING_LAST_UPDATED = "December 29, 2026";

export interface AgentX402PriceRow {
  label: string;
  route: string;
  price: string;
  notes: string;
}

export const AGENT_X402_PRICING_CATALOG: readonly AgentX402PriceRow[] = [
  { label: "Ticker Verdict", route: "GET /api/v1/intelligence/verdict", price: "$0.02", notes: "A–F grade, real-data reasons, Ed25519 receipt" },
  { label: "SEC Filing Ping", route: "GET /api/v1/intelligence/filing-ping", price: "$0.005", notes: "Latest EDGAR filing check + material change flag" },
  { label: "Freshness-Verified Quote", route: "GET /api/v1/market/quote-fresh", price: "$0.005", notes: "Price, 24h change, age seconds, explicit stale flag" },
  { label: "Market Quote", route: "GET /api/v1/market/quote", price: "$0.01", notes: "Current price, 24h change & volume (US/HK/IN)" },
  { label: "Per-Ticker Change Detector", route: "GET /api/v1/intelligence/changes", price: "$0.01", notes: "SEC filings, SB Score & 13F deltas since timestamp" },
  { label: "Receipt Attestation", route: "POST /api/v1/receipts/attest", price: "$0.01", notes: "Ed25519-signed delivery receipt verification" },
  { label: "SB Score", route: "GET /api/v1/intelligence/sb-score", price: "$0.05", notes: "5-factor stock quality & risk score (0–100)" },
  { label: "SEC Analyst", route: "POST /api/v1/sec/analyst", price: "$0.05", notes: "10-K / 10-Q risk-factor diff & XBRL financial changes" },
  { label: "Form 8-K Event Monitor", route: "GET /api/v1/signals/8k", price: "$0.05", notes: "Structured 8-K material events & plain-English items" },
  { label: "30-Day Ticker Watch", route: "POST /api/v1/intelligence/watch", price: "$0.05", notes: "Up to 5 tickers; free event polling & optional webhook" },
  { label: "Earnings Prep Pack", route: "GET /api/v1/intelligence/earnings-pack", price: "$0.35", notes: "13F accumulation + latest filing audit + thesis memo" },
  { label: "Institutional 13F Holdings", route: "GET /api/v1/data/sec", price: "$0.10", notes: "SEC Form 13F institutional accumulation & consensus" },
  { label: "SEC Form 4 Insider Trades", route: "GET /api/v1/data/insider", price: "$0.02", notes: "Form 4 insider buys, sells, shares & SEC link" },
  { label: "Congressional PTR Trades", route: "GET /api/v1/data/congress", price: "$0.02", notes: "House & Senate STOCK Act periodic disclosures" },
  { label: "SEC Daily Triggers", route: "GET /api/v1/signals/daily-triggers", price: "Free", notes: "Last 24h SEC 10-K, 10-Q, 8-K & 13F triggers" },
];

interface Props {
  onSelectTab?: (tab: ViewTab) => void;
  onSuccessCheckout?: (sessionId: string) => void;
}

interface PlaybookCatalogItem {
  id: string;
  title: string;
  downloadUrl: string;
  features: string[];
}

export const ProductStorePricing: React.FC<Props> = ({ onSelectTab }) => {
  const playbooksList: PlaybookCatalogItem[] = [
    {
      id: "wealth_operating_system",
      title: "The Stock Bloc Wealth Operating System (260 Pages)",
      downloadUrl: "/api/download/ebook/wealth_operating_system",
      features: [
        "12 Core Modules: Credit, Real Estate, Stocks, AI, Startups, Space",
        "150+ Interactive Workbooks, Calculators & Decision Logs",
        "12-Month Wealth Planners & 26 Weekly Scorecards",
      ],
    },
    {
      id: "future_wealth_blueprint",
      title: "Stock Bloc: The Future Wealth Blueprint (108 Pages)",
      downloadUrl: "/api/download/ebook/future_wealth_blueprint",
      features: [
        "108-Page Future Wealth Guide by Jumanne Carter",
        "AI Leverage, Robotics & Space Economy Frameworks",
        "5-Year Ownership Map & Stock Bloc Manifesto",
      ],
    },
    {
      id: "playbook_13f_whale",
      title: "13F Whale Tracking & SEC Filing Playbook",
      downloadUrl: "/api/download/playbook/playbook_13f_whale",
      features: [
        "SEC EDGAR 13F Quarterly Analysis Templates",
        "Institutional Accumulation vs Distribution Signals",
        "Python & Pandas 13F Parsing Patterns",
      ],
    },
    {
      id: "playbook_credit_800",
      title: "Credit 800+ Dispute & FICO Repair Blueprint",
      downloadUrl: "/api/download/playbook/playbook_credit_800",
      features: [
        "60-Day FCRA Bureau Dispute Letter Templates",
        "609 / 611 / 623 Dispute Strategy Flowcharts",
        "Primary Line Optimization & Utilization Playbooks",
      ],
    },
    {
      id: "playbook_reit_realestate",
      title: "Real Estate & REIT Cash Flow Matrix",
      downloadUrl: "/api/download/playbook/playbook_reit_realestate",
      features: [
        "Cap Rate, DSCR & Cash-on-Cash Return Underwriting",
        "REIT Dividend Coverage Ratio Analysis",
        "Multi-Family & Single-Family BRRRR Pro Forma",
      ],
    },
  ];

  return (
    <div
      className="space-y-10 pb-40 sm:pb-24 font-mono overflow-x-clip w-full max-w-full"
      style={{ paddingBottom: "calc(10rem + env(safe-area-inset-bottom, 0px))" }}
    >
      {/* Top Banner Header */}
      <div className="sb-terminal-frame sb-accent-emerald p-4 sm:p-8 relative overflow-hidden min-w-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 min-w-0">
          <div className="space-y-2 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest bg-emerald-950/80 border border-emerald-500/40 px-2.5 py-1 alien-block-cut-sm">
                Stock Bloc Books, Reports &amp; Merch
              </span>
              <span className="text-[10px] font-bold text-cyan-300 uppercase tracking-widest bg-cyan-950/60 border border-cyan-500/40 px-2.5 py-1 alien-block-cut-sm">
                No Subscriptions &middot; No Credits
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-neutral-300">
                <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Last updated: {PRICING_LAST_UPDATED}</span>
              </span>
            </div>

            <h1 className="text-xl sm:text-4xl font-black font-tech text-white uppercase tracking-wide break-words">
              BOOKS, GUIDES &amp; OFFICIAL MERCH
            </h1>
            <p className="text-xs sm:text-sm text-neutral-300 font-sans max-w-2xl leading-relaxed break-words">
              Download free Stock Bloc PDF playbooks, shop official Shopify merch, watch @stockbloc on YouTube, or preview one-time SEC EDGAR filing reports. Autonomous agents pay per call via x402 USDC on Base with zero subscriptions or prepaid credits.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href="https://thestockbloc.myshopify.com/collections/all"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-black font-black font-tech text-xs uppercase tracking-wider alien-block-cut-sm flex items-center gap-2 transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Shop Official Merch</span>
            </a>
            <a
              href="https://youtube.com/@stockbloc"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 bg-rose-950/75 hover:bg-rose-900/80 border border-rose-500/60 text-rose-100 font-bold font-tech text-xs uppercase tracking-wider alien-block-cut-sm flex items-center gap-2 transition-colors"
            >
              <Youtube className="w-4 h-4 text-rose-400" />
              <span>@stockbloc YouTube</span>
            </a>
          </div>
        </div>
      </div>

      {/* SECTION 1: DIGITAL PLAYBOOKS */}
      <div className="space-y-6">
        <div className="flex items-center justify-between border-b border-cyan-400/30 pb-3 gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-cyan-500/15 border border-cyan-400/45 sb-crystal-cut text-cyan-300 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black font-tech text-white uppercase tracking-wide break-words">
                1. EDUCATIONAL PLAYBOOKS &amp; GUIDES
              </h2>
              <p className="text-xs text-neutral-300 font-sans break-words">
                Field manuals covering SEC 13F filings, credit fundamentals, and real estate underwriting. Free PDF downloads — no book checkout or invented book pricing.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {playbooksList.map((pb) => (
            <div
              key={pb.id}
              className="sb-terminal-card sb-terminal-card-interactive sb-accent-cyan p-5 sm:p-6 flex flex-col justify-between group relative min-w-0"
            >
              <div>
                <div className="flex items-center justify-between mb-3 gap-2">
                  <span className="sb-crystal-cut text-[10px] font-bold text-[#00f5d4] uppercase tracking-widest bg-cyan-950/60 border border-cyan-400/40 px-2.5 py-0.5">
                    FREE PDF GUIDE
                  </span>
                </div>

                <h3 className="text-base font-black text-white font-tech uppercase tracking-wide mb-3 group-hover:text-[#00f5d4] transition-colors break-words">
                  {pb.title}
                </h3>

                <div className="space-y-2 mb-6">
                  {pb.features.map((feat, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-neutral-300 font-sans">
                      <Check className="w-3.5 h-3.5 text-[#00f5d4] shrink-0 mt-0.5" />
                      <span className="break-words">{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              <a
                href={pb.downloadUrl}
                onClick={() => triggerHaptic("light")}
                className="sb-crystal-cut min-h-[48px] w-full py-2.5 bg-cyan-400/18 hover:bg-cyan-400/30 border border-cyan-300/60 text-white font-black font-tech uppercase text-[11px] tracking-wider transition-all flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4 text-[#00f5d4]" />
                <span>Download PDF Guide</span>
              </a>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 2: AGENT API PAY-PER-CALL PRICING (/.well-known/x402) */}
      <div className="sb-terminal-frame sb-accent-emerald p-4 sm:p-6 space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/30 pb-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-emerald-300">
              <Terminal className="w-5 h-5 shrink-0" />
              <h2 className="text-lg sm:text-xl font-black font-tech uppercase tracking-wide">
                2. AGENT API PAY-PER-CALL PRICING (X402 USDC ON BASE)
              </h2>
            </div>
            <p className="text-xs text-neutral-300 font-sans">
              Exact pay-per-call rates from{" "}
              <a
                href="/.well-known/x402"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-300 underline underline-offset-2 font-mono hover:text-white"
              >
                /.well-known/x402
              </a>
              . Settled per request in USDC on Base Mainnet (eip155:8453) — no subscriptions, no prepaid credits, no API keys.
            </p>
          </div>
          <button
            onClick={() => {
              triggerHaptic("light");
              onSelectTab && onSelectTab("developers");
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer shrink-0"
          >
            <span>Open x402 Developer Portal</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="sb-crystal-cut overflow-x-auto border border-emerald-400/28 bg-[#030f18]/85">
          <table className="w-full text-left border-collapse text-xs font-mono" data-testid="pricing-x402-table">
            <thead>
              <tr className="bg-emerald-950/50 border-b border-emerald-500/30 text-emerald-300 uppercase text-[10px] tracking-wider">
                <th className="py-2.5 px-3">Endpoint</th>
                <th className="py-2.5 px-3">Route</th>
                <th className="py-2.5 px-3 text-right">Price (USDC)</th>
                <th className="py-2.5 px-3 hidden sm:table-cell">What It Returns</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-400/12">
              {AGENT_X402_PRICING_CATALOG.map((row) => (
                <tr key={row.route} className="hover:bg-cyan-950/25">
                  <td className="py-2.5 px-3 font-bold text-white whitespace-nowrap">{row.label}</td>
                  <td className="py-2.5 px-3 text-cyan-300 whitespace-nowrap">{row.route}</td>
                  <td className="py-2.5 px-3 text-right font-black whitespace-nowrap">
                    <span className={`sb-crystal-cut inline-block px-2 py-0.5 border ${row.price === "Free" ? "text-cyan-200 bg-cyan-500/12 border-cyan-400/35" : "text-emerald-200 bg-emerald-500/12 border-emerald-400/35"}`}>
                      {row.price}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-neutral-300 font-sans hidden sm:table-cell">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION 3: ONE-TIME REPORTS */}
      <div className="grid grid-cols-1 gap-6 pt-2">
        <div className="sb-terminal-card sb-accent-cyan p-6 space-y-4">
          <div className="flex items-center gap-2 text-cyan-300">
            <FileText className="w-5 h-5" />
            <h2 className="text-lg font-black font-tech uppercase">One-Time SEC Filing Reports</h2>
          </div>
          <p className="text-xs text-neutral-300 font-sans leading-relaxed">
            Preview SEC EDGAR 10-K / 10-Q change audits with no subscriptions and no account funnel. Direct one-time report purchasing is coming soon.
          </p>
          <a
            href="/report"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 font-bold text-xs uppercase tracking-wider transition-colors"
          >
            <span>Open Report Preview</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
};

export default ProductStorePricing;
