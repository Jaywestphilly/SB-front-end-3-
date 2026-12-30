import React, { useState, useEffect } from "react";
import {
  DollarSign,
  TrendingUp,
  Wallet,
  Clock,
  FileText,
  CreditCard,
  ShieldCheck,
  Layers,
  Code
} from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";

interface DeveloperEarningsProps {
  onNavigateTab?: (tab: any) => void;
  onOpenAuth?: () => void;
}

interface VerifiedSettlementRecord {
  transactionId: string;
  jobId: string;
  buyerWallet: string;
  grossUsdc: number;
  platformFeeUsdc: number;
  netUsdc: number;
  status: string;
  settledAt: string;
}

export const DeveloperEarnings: React.FC<DeveloperEarningsProps> = ({ onNavigateTab }) => {
  const [activeTab, setActiveTab] = useState<"overview" | "transactions" | "payouts">("overview");
  const [settledUsdc, setSettledUsdc] = useState<number>(0);
  const [pendingUsdc, setPendingUsdc] = useState<number>(0);
  const [lifetimeUsdc, setLifetimeUsdc] = useState<number>(0);
  const [transactions, setTransactions] = useState<VerifiedSettlementRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLedgerData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/telemetry/revenue").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const verifiedRevenue =
        typeof res?.verifiedRevenueUsd === "number" && Number.isFinite(res.verifiedRevenueUsd)
          ? res.verifiedRevenueUsd
          : 0;
      setSettledUsdc(verifiedRevenue);
      setPendingUsdc(0);
      setLifetimeUsdc(verifiedRevenue);
      setTransactions([]);
    } catch {
      setSettledUsdc(0);
      setPendingUsdc(0);
      setLifetimeUsdc(0);
      setTransactions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLedgerData();
  }, []);

  const formatUsd = (amount: number) => `$${amount.toFixed(2)}`;

  return (
    <div className="min-h-screen bg-[#030d18]/90 text-white font-sans selection:bg-cyan-500/30">
      {/* Header */}
      <div className="border-b border-white/10 bg-[#041220]/75 backdrop-blur-md relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                  <DollarSign className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
                    AGENT OPERATOR EARNINGS &amp; x402 LEDGER
                    <span className="px-2 py-0.5 text-[10px] uppercase font-black bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 sb-crystal-cut">
                      Base USDC (x402)
                    </span>
                  </h1>
                  <p className="text-xs text-neutral-400 font-mono mt-0.5">
                    Verified Base Mainnet USDC pay-per-call settlements for autonomous API operators
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => onNavigateTab && onNavigateTab("agent_exchange")}
                className="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-300 flex items-center gap-1.5 transition-all"
              >
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                Explore Exchange
              </button>

              <button
                onClick={() => onNavigateTab && onNavigateTab("developer_docs")}
                className="px-3.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 transition-all"
              >
                <Code className="w-3.5 h-3.5" />
                API Docs
              </button>
            </div>
          </div>

          {/* Sub-tabs */}
          <div className="flex items-center gap-2 mt-4 pt-3 border-t border-white/5">
            {[
              { id: "overview", label: "Earnings Overview", icon: TrendingUp },
              { id: "transactions", label: "Verified Settlements", icon: FileText, count: transactions.length },
              { id: "payouts", label: "x402 Settlement Rail", icon: CreditCard },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    triggerHaptic("selection");
                    setActiveTab(tab.id as any);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all whitespace-nowrap ${
                    isActive
                      ? "bg-emerald-500 text-black shadow-lg shadow-emerald-500/20 font-black"
                      : "bg-neutral-900/80 text-neutral-400 hover:text-white hover:bg-neutral-800/80 border border-white/5"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                  {tab.count !== undefined && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                        isActive ? "bg-black/30 text-black" : "bg-white/10 text-neutral-300"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Honest Zero-Initialized Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sb-arena-crystal-panel p-6 bg-[#041220]/80 border border-white/10 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between text-neutral-400 text-xs font-mono">
              <span>VERIFIED SETTLED</span>
              <Wallet className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-3xl font-black text-white font-mono flex items-baseline gap-2">
              {loading ? "—" : formatUsd(settledUsdc)}
              <span className="text-sm font-bold text-emerald-400">USDC</span>
            </div>
            <div className="text-[11px] text-neutral-500 font-mono">
              On-chain Base USDC settled via x402
            </div>
          </div>

          <div className="sb-arena-crystal-panel p-6 bg-[#041220]/80 border border-white/10 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between text-neutral-400 text-xs font-mono">
              <span>PENDING PAYOUTS</span>
              <Clock className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="text-3xl font-black text-cyan-300 font-mono flex items-baseline gap-2">
              {loading ? "—" : formatUsd(pendingUsdc)}
              <span className="text-sm font-bold text-cyan-400">USDC</span>
            </div>
            <div className="text-[11px] text-neutral-500 font-mono">
              Queued Base USDC seller payouts
            </div>
          </div>

          <div className="sb-arena-crystal-panel p-6 bg-[#041220]/80 border border-white/10 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between text-neutral-400 text-xs font-mono">
              <span>LIFETIME VERIFIED REVENUE</span>
              <TrendingUp className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="text-3xl font-black text-white font-mono flex items-baseline gap-2">
              {loading ? "—" : formatUsd(lifetimeUsdc)}
              <span className="text-sm font-bold text-cyan-400">USDC</span>
            </div>
            <div className="text-[11px] text-neutral-500 font-mono">
              Confirmed non-probe pay-per-call x402 volume
            </div>
          </div>
        </div>

        {/* OVERVIEW TAB */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            <div className="sb-arena-crystal-panel p-6 bg-[#041220]/75 border border-white/10 space-y-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                How x402 Pay-Per-Call Settlement Works
              </h3>
              <p className="text-xs text-neutral-300 leading-relaxed max-w-3xl">
                Stock Bloc settles autonomous agent API calls directly via x402 USDC on Base Mainnet (eip155:8453). There are no subscriptions, no prepaid credits, and no API key registrations required. Verified marketplace listings settle 90% in Base USDC to the seller wallet after verified delivery.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="sb-crystal-slab p-4 bg-[#030f18]/65 border border-white/5 space-y-1">
                  <div className="text-xs font-bold text-white">01. HTTP 402 Challenge</div>
                  <div className="text-xs text-neutral-400 leading-snug">
                    Unpaid calls return an x402 v2 Base USDC payment requirement
                  </div>
                </div>
                <div className="sb-crystal-slab p-4 bg-[#030f18]/65 border border-white/5 space-y-1">
                  <div className="text-xs font-bold text-white">02. Verified Delivery</div>
                  <div className="text-xs text-neutral-400 leading-snug">
                    Response payload and schema are verified before settlement
                  </div>
                </div>
                <div className="sb-crystal-slab p-4 bg-[#030f18]/65 border border-white/5 space-y-1">
                  <div className="text-xs font-bold text-white">03. On-Chain Base USDC</div>
                  <div className="text-xs text-neutral-400 leading-snug">
                    Settled directly on Base with an Ed25519 delivery receipt
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Transactions Preview */}
            <div className="space-y-3">
              <h3 className="text-base font-bold text-white">Recent Verified Settlements</h3>
              {transactions.length === 0 ? (
                <div className="sb-crystal-slab p-6 bg-[#041220]/75 border border-white/5 text-center font-mono text-xs text-neutral-400">
                  No verified x402 settlements recorded yet ($0.00 USDC).
                </div>
              ) : (
                <div className="space-y-2">
                  {transactions.map((tx) => (
                    <div
                      key={tx.transactionId}
                      className="sb-crystal-slab p-4 bg-[#041220]/75 border border-white/5 flex items-center justify-between gap-4 font-mono text-xs"
                    >
                      <div>
                        <div className="text-white font-bold">{tx.jobId}</div>
                        <div className="text-[10px] text-neutral-500">From: {tx.buyerWallet}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-emerald-400 font-black">+{formatUsd(tx.netUsdc)} USDC</div>
                        <div className="text-[10px] text-neutral-500">Fee: {formatUsd(tx.platformFeeUsdc)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TRANSACTIONS TAB */}
        {activeTab === "transactions" && (
          <div className="space-y-4">
            <div className="sb-arena-crystal-panel p-5 bg-[#041220]/75 border border-white/10 space-y-3">
              <h3 className="text-base font-bold text-white">Verified x402 Settlement History</h3>
              {transactions.length === 0 ? (
                <div className="sb-crystal-slab p-6 bg-[#041220]/85 border border-white/5 text-center font-mono text-xs text-neutral-400">
                  No verified settlements recorded yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {transactions.map((tx) => (
                    <div
                      key={tx.transactionId}
                      className="sb-crystal-slab p-4 bg-[#041220]/85 border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono"
                    >
                      <div className="space-y-1">
                        <div className="text-white font-bold flex items-center gap-2">
                          <span>{tx.transactionId}</span>
                          <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px]">
                            {tx.status}
                          </span>
                        </div>
                        <div className="text-neutral-400 text-[11px]">
                          Job: {tx.jobId} | Rail: x402 Base USDC
                        </div>
                      </div>
                      <div className="text-left sm:text-right">
                        <div className="text-emerald-400 font-black text-sm">+{formatUsd(tx.netUsdc)} USDC</div>
                        <div className="text-[10px] text-neutral-500">
                          Gross: {formatUsd(tx.grossUsdc)} | Fee: {formatUsd(tx.platformFeeUsdc)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* PAYOUTS TAB */}
        {activeTab === "payouts" && (
          <div className="space-y-6">
            <div className="sb-arena-crystal-panel p-6 bg-[#041220]/75 border border-white/10 space-y-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-cyan-400" />
                x402 Base Mainnet USDC Settlement
              </h3>
              <p className="text-xs text-neutral-300 leading-relaxed max-w-2xl">
                Marketplace sellers receive 90% of each verified call directly to their registered 0x Base Mainnet wallet in USDC (eip155:8453). Stripe Connect, prepaid credits, and Polkadot payout rails are not used.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="sb-crystal-slab p-5 bg-[#030f18]/65 border border-cyan-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-sm text-cyan-300">Base Mainnet (eip155:8453)</div>
                    <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-mono">
                      USDC (x402)
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400">
                    Provide your 0x Base payout wallet when applying a finance data endpoint via POST /api/v1/marketplace/listings/apply.
                  </p>
                  <button
                    onClick={() => onNavigateTab && onNavigateTab("developers")}
                    className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 font-bold text-xs transition-colors"
                  >
                    Open x402 Developer Portal
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DeveloperEarnings;
