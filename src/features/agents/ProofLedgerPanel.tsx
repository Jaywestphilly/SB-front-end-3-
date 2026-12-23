import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
  XCircle
} from "lucide-react";

export interface ProofLedgerEventItem {
  eventId: string;
  schemaVersion: string;
  eventType: "delivery_verified" | "delivery_failed" | "refund_issued" | "payout_settled";
  outcomeStatus: "fulfilled" | "failed" | "refunded" | "payout_settled";
  roleContext: "direct_api" | "marketplace_listing";
  occurredAt: string;
  recordedAt: string;
  buyerWallet: string;
  providerWallet: string;
  facilitatorWallet: string;
  endpoint: string;
  listingId: string | null;
  listingSlug: string | null;
  ticker: string | null;
  amountUsd: number;
  amountAtomic: string | null;
  network: string;
  asset: string;
  paymentTxHash: string | null;
  receiptId: string | null;
  payloadHash: string | null;
  refundId: string | null;
  refundTxHash: string | null;
  payoutId: string | null;
  payoutTxHash: string | null;
  deliveryLatencyMs: number | null;
  httpStatus: number | null;
  failureReason: string | null;
  prevEventHash: string;
  eventHash: string;
  issuerKeyId: string;
  issuerSignature: string;
}

interface TrustSummaryResponse {
  issuer: string;
  algorithm: string;
  activeKeyId: string;
  publicKeyUrl: string;
  totalEvents: number;
  fulfilledDeliveries: number;
  failedDeliveries: number;
  refundsIssued: number;
  payoutsSettled: number;
  uniqueBuyers: number;
  uniqueProviders: number;
  lastEventAt: string | null;
}

interface TrustEntitySummary {
  entityId: string;
  walletAddress: string;
  network: string;
  status: "has_evidence" | "no_evidence";
  roles: string[];
  counts: {
    totalEvents: number;
    fulfilledDeliveries: number;
    failedDeliveries: number;
    refundsIssued: number;
    payoutsSettled: number;
    asBuyerCount: number;
    asProviderCount: number;
    asFacilitatorCount: number;
    uniqueCounterparties: number;
  };
  volumesUsd: {
    asBuyerFulfilledUsd: number;
    asProviderFulfilledUsd: number;
    refundedUsd: number;
  };
  medianLatencyMs: number | null;
  firstSeenAt: string | null;
  lastSeenAt: string | null;
  lastLedgerEventId: string | null;
}

interface TrustEventVerificationDetail {
  event: ProofLedgerEventItem;
  verification: {
    verified: boolean;
    hashValid: boolean;
    signatureValid: boolean;
    keyId: string | null;
    expectedEventHash: string;
    actualEventHash: string;
    publicKeyUrl: string;
  };
  receiptVerifyUrl: string | null;
}

const OUTCOME_FILTERS: Array<{ id: "" | "fulfilled" | "failed" | "refunded" | "payout_settled"; label: string }> = [
  { id: "", label: "All Outcomes" },
  { id: "fulfilled", label: "Fulfilled" },
  { id: "failed", label: "Failed" },
  { id: "refunded", label: "Refunded" },
  { id: "payout_settled", label: "Payout Settled" }
];

function shortenHex(value?: string | null, start = 8, end = 6): string {
  if (!value) return "—";
  if (value.length <= start + end + 3) return value;
  return `${value.slice(0, start)}…${value.slice(-end)}`;
}

function formatUsd(amount: number): string {
  if (!Number.isFinite(amount)) return "$0.00";
  if (amount > 0 && amount < 0.01) return `$${amount.toFixed(3)}`;
  return `$${amount.toFixed(2)}`;
}

function outcomeBadgeClass(outcome: ProofLedgerEventItem["outcomeStatus"]): string {
  switch (outcome) {
    case "fulfilled":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "payout_settled":
      return "bg-cyan-500/15 text-cyan-300 border-cyan-500/30";
    case "refunded":
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    case "failed":
    default:
      return "bg-rose-500/15 text-rose-300 border-rose-500/30";
  }
}

export const ProofLedgerPanel: React.FC = () => {
  const [summary, setSummary] = useState<TrustSummaryResponse | null>(null);
  const [events, setEvents] = useState<ProofLedgerEventItem[]>([]);
  const [outcomeFilter, setOutcomeFilter] = useState<"" | "fulfilled" | "failed" | "refunded" | "payout_settled">("");
  const [loading, setLoading] = useState(true);

  // Wallet lookup state (honest zero/empty state when no proof exists)
  const [walletQuery, setWalletQuery] = useState("");
  const [entityLoading, setEntityLoading] = useState(false);
  const [entityError, setEntityError] = useState<string | null>(null);
  const [entityResult, setEntityResult] = useState<{
    entity: TrustEntitySummary;
    recentEvents: ProofLedgerEventItem[];
  } | null>(null);

  // Single event live verification drawer
  const [selectedVerification, setSelectedVerification] = useState<TrustEventVerificationDetail | null>(null);
  const [verifyingEventId, setVerifyingEventId] = useState<string | null>(null);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const ledgerUrl = outcomeFilter
        ? `/api/v1/trust/ledger?limit=25&outcome=${encodeURIComponent(outcomeFilter)}`
        : "/api/v1/trust/ledger?limit=25";

      const [summaryRes, ledgerRes] = await Promise.all([
        fetch("/api/v1/trust/summary").then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(ledgerUrl).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      ]);

      if (summaryRes) setSummary(summaryRes);
      if (ledgerRes && Array.isArray(ledgerRes.events)) {
        setEvents(ledgerRes.events);
      } else {
        setEvents([]);
      }
    } finally {
      setLoading(false);
    }
  }, [outcomeFilter]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const handleLookupWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = walletQuery.trim();
    if (!trimmed) return;
    setEntityLoading(true);
    setEntityError(null);
    setEntityResult(null);
    try {
      const res = await fetch(`/api/v1/trust/entities/${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok) {
        setEntityError(data?.message || data?.error || "Invalid wallet address.");
      } else {
        setEntityResult(data);
      }
    } catch (err: any) {
      setEntityError(err?.message || "Failed to query wallet proof summary.");
    } finally {
      setEntityLoading(false);
    }
  };

  const handleVerifyEvent = async (eventId: string) => {
    setVerifyingEventId(eventId);
    try {
      const res = await fetch(`/api/v1/trust/ledger/${encodeURIComponent(eventId)}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedVerification(data);
      }
    } finally {
      setVerifyingEventId(null);
    }
  };

  return (
    <div className="space-y-6" data-testid="proof-ledger-panel">
      {/* Header */}
      <div className="p-6 rounded-2xl bg-neutral-900/70 border border-white/10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-2 max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-cyan-400">
            <ShieldCheck className="w-4 h-4" />
            Append-Only Proof Ledger &bull; x402 Base USDC &bull; Ed25519 Signed
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight">
            Verifiable Payment &amp; Delivery Evidence Ledger
          </h2>
          <p className="text-sm text-neutral-300 leading-relaxed">
            Immutable, hash-chained proof records captured when autonomous agents settle x402 payments and receive or fail deliveries. Every entry separates <code className="text-cyan-300">facilitatorWallet</code> from <code className="text-amber-300">providerWallet</code> and verifies against Stock Bloc&apos;s multi-key JWKS. Raw evidence only — no synthetic scores or defaults.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start lg:self-center">
          <a
            href="/.well-known/receipts-pubkey.json"
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-xl bg-neutral-950 border border-white/10 hover:border-white/25 text-xs font-mono text-neutral-200 flex items-center gap-1.5 transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
            JWKS Public Keys
            <ExternalLink className="w-3 h-3 text-neutral-500" />
          </a>
          <a
            href="/api/v1/trust/ledger"
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-xl bg-neutral-950 border border-white/10 hover:border-white/25 text-xs font-mono text-neutral-200 flex items-center gap-1.5 transition-colors"
          >
            <FileCheck2 className="w-3.5 h-3.5 text-amber-400" />
            Raw JSON API
            <ExternalLink className="w-3 h-3 text-neutral-500" />
          </a>
          <button
            onClick={loadLedger}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-neutral-950 border border-white/10 hover:border-white/25 text-xs font-mono text-neutral-200 flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Honest Live Counters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-neutral-900/60 border border-white/10">
          <div className="text-[11px] font-mono uppercase text-neutral-400">Verified Proof Events</div>
          <div className="text-2xl font-black font-mono text-white mt-1 tabular-nums" data-testid="proof-ledger-total-events">
            {summary?.totalEvents ?? 0}
          </div>
          <div className="text-[11px] font-mono text-neutral-500 mt-1">
            Append-only SHA-256 chain
          </div>
        </div>

        <div className="p-4 rounded-xl bg-neutral-900/60 border border-white/10">
          <div className="text-[11px] font-mono uppercase text-neutral-400">Fulfilled Deliveries</div>
          <div className="text-2xl font-black font-mono text-emerald-400 mt-1 tabular-nums">
            {summary?.fulfilledDeliveries ?? 0}
          </div>
          <div className="text-[11px] font-mono text-neutral-500 mt-1">
            {summary?.payoutsSettled ?? 0} seller payouts settled
          </div>
        </div>

        <div className="p-4 rounded-xl bg-neutral-900/60 border border-white/10">
          <div className="text-[11px] font-mono uppercase text-neutral-400">Failures &amp; Refunds</div>
          <div className="text-2xl font-black font-mono text-amber-400 mt-1 tabular-nums">
            {(summary?.failedDeliveries ?? 0) + (summary?.refundsIssued ?? 0)}
          </div>
          <div className="text-[11px] font-mono text-neutral-500 mt-1">
            {summary?.failedDeliveries ?? 0} failed &bull; {summary?.refundsIssued ?? 0} refunded
          </div>
        </div>

        <div className="p-4 rounded-xl bg-neutral-900/60 border border-white/10">
          <div className="text-[11px] font-mono uppercase text-neutral-400">Active Signing Key</div>
          <div className="text-sm font-bold font-mono text-cyan-300 mt-2 truncate" title={summary?.activeKeyId || ""}>
            {summary?.activeKeyId || "—"}
          </div>
          <div className="text-[11px] font-mono text-neutral-500 mt-1">
            {summary?.uniqueBuyers ?? 0} buyers &bull; {summary?.uniqueProviders ?? 0} providers
          </div>
        </div>
      </div>

      {/* Wallet Proof Lookup (Wallet-Native — Zero Registration) */}
      <div className="rounded-2xl bg-neutral-900/60 border border-white/10 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Wallet className="w-4 h-4 text-cyan-400" />
              Wallet-Native Proof Lookup
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Inspect verified payment &amp; delivery evidence for any Base wallet (<code className="text-neutral-300">0x...</code> or <code className="text-neutral-300">eip155:8453:0x...</code>). No registration required.
            </p>
          </div>
        </div>

        <form onSubmit={handleLookupWallet} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={walletQuery}
            onChange={(e) => setWalletQuery(e.target.value)}
            placeholder="0x... or eip155:8453:0x..."
            aria-label="Wallet address for proof lookup"
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-neutral-950 border border-white/10 focus:border-cyan-500/50 focus:outline-none text-xs font-mono text-white placeholder:text-neutral-600"
          />
          <button
            type="submit"
            disabled={entityLoading || !walletQuery.trim()}
            className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
          >
            <Search className="w-3.5 h-3.5" />
            {entityLoading ? "Checking..." : "Inspect Wallet"}
          </button>
        </form>

        {entityError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-mono text-rose-300">
            {entityError}
          </div>
        )}

        {entityResult && (
          <div className="p-4 rounded-xl bg-neutral-950/90 border border-white/10 space-y-3" data-testid="wallet-proof-summary">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="text-xs font-mono text-cyan-300 break-all">{entityResult.entity.entityId}</div>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono border w-fit ${
                  entityResult.entity.status === "has_evidence"
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    : "bg-neutral-800 text-neutral-300 border-white/10"
                }`}
              >
                {entityResult.entity.status === "has_evidence" ? "Verified Evidence Recorded" : "No Verified Evidence Yet"}
              </span>
            </div>

            {entityResult.entity.status === "no_evidence" ? (
              <p className="text-xs text-neutral-400 font-mono">
                0 verified x402 payment or delivery proof events recorded for this wallet on Base (eip155:8453).
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                <div className="p-2.5 rounded-lg bg-neutral-900 border border-white/5">
                  <div className="text-neutral-500 text-[10px] uppercase">Fulfilled / Failed</div>
                  <div className="text-white font-bold mt-0.5 tabular-nums">
                    {entityResult.entity.counts.fulfilledDeliveries} / {entityResult.entity.counts.failedDeliveries}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-neutral-900 border border-white/5">
                  <div className="text-neutral-500 text-[10px] uppercase">Counterparties</div>
                  <div className="text-white font-bold mt-0.5 tabular-nums">
                    {entityResult.entity.counts.uniqueCounterparties}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-neutral-900 border border-white/5">
                  <div className="text-neutral-500 text-[10px] uppercase">Median Latency</div>
                  <div className="text-white font-bold mt-0.5 tabular-nums">
                    {entityResult.entity.medianLatencyMs !== null ? `${entityResult.entity.medianLatencyMs} ms` : "—"}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-neutral-900 border border-white/5">
                  <div className="text-neutral-500 text-[10px] uppercase">Settled Vol (Buy / Prov)</div>
                  <div className="text-white font-bold mt-0.5 tabular-nums">
                    {formatUsd(entityResult.entity.volumesUsd.asBuyerFulfilledUsd)} / {formatUsd(entityResult.entity.volumesUsd.asProviderFulfilledUsd)}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Proof Event Feed */}
      <div className="rounded-2xl bg-neutral-900/60 border border-white/10 overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              Recorded Proof Events
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Click any event to verify its SHA-256 hash chain and Ed25519 signature live.
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {OUTCOME_FILTERS.map((f) => (
              <button
                key={f.id || "all"}
                onClick={() => setOutcomeFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono transition-colors ${
                  outcomeFilter === f.id
                    ? "bg-cyan-500 text-black font-bold"
                    : "bg-neutral-950 text-neutral-400 hover:text-white border border-white/10"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {events.length === 0 ? (
          <div className="p-8 text-center space-y-2" data-testid="proof-ledger-empty-state">
            <div className="text-sm font-bold text-neutral-200">
              No verified proof events recorded yet.
            </div>
            <p className="text-xs text-neutral-400 max-w-xl mx-auto leading-relaxed">
              This ledger only records real settled x402 Base USDC calls and marketplace deliveries/refunds — zero synthetic agents or demo transactions. Once an external agent pays and receives a signed delivery receipt, its cryptographic proof appears here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {events.map((ev) => (
              <div
                key={ev.eventId}
                className="px-5 py-4 hover:bg-white/[0.02] transition-colors flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono uppercase border ${outcomeBadgeClass(ev.outcomeStatus)}`}>
                      {ev.outcomeStatus}
                    </span>
                    <span className="text-xs font-mono text-cyan-300 truncate">{ev.endpoint}</span>
                    {ev.ticker && (
                      <span className="px-1.5 py-0.5 rounded bg-white/5 text-[10px] font-mono text-neutral-300">
                        {ev.ticker}
                      </span>
                    )}
                    <span className="text-xs font-mono text-emerald-300 tabular-nums">
                      {formatUsd(ev.amountUsd)} USDC
                    </span>
                    {ev.deliveryLatencyMs !== null && (
                      <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                        {ev.deliveryLatencyMs} ms
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] font-mono text-neutral-400 flex flex-wrap gap-x-4 gap-y-1">
                    <span>Buyer: {shortenHex(ev.buyerWallet)}</span>
                    <span>Provider: {shortenHex(ev.providerWallet)}</span>
                    <span>Facilitator: {shortenHex(ev.facilitatorWallet)}</span>
                    {ev.receiptId && <span>Receipt: {ev.receiptId}</span>}
                    {ev.paymentTxHash && <span>Tx: {shortenHex(ev.paymentTxHash)}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-mono text-neutral-500">
                    {new Date(ev.occurredAt).toLocaleString()}
                  </span>
                  <button
                    onClick={() => handleVerifyEvent(ev.eventId)}
                    disabled={verifyingEventId === ev.eventId}
                    className="px-3 py-1.5 rounded-lg bg-neutral-950 border border-white/10 hover:border-cyan-500/40 text-[11px] font-mono text-cyan-300 transition-colors"
                  >
                    {verifyingEventId === ev.eventId ? "Verifying..." : "Verify Proof"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Cryptographic Verification Result */}
      {selectedVerification && (
        <div className="p-5 rounded-2xl bg-neutral-950 border border-cyan-500/30 space-y-3" data-testid="proof-verification-detail">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono">
              {selectedVerification.verification.verified ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-400" />
              )}
              <span className={selectedVerification.verification.verified ? "text-emerald-300 font-bold" : "text-rose-300 font-bold"}>
                {selectedVerification.verification.verified
                  ? "Ed25519 Signature & SHA-256 Hash Verified"
                  : "Cryptographic Verification Failed"}
              </span>
            </div>
            <button
              onClick={() => setSelectedVerification(null)}
              className="text-xs font-mono text-neutral-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] font-mono text-neutral-300 break-all">
            <div><span className="text-neutral-500">Event ID:</span> {selectedVerification.event.eventId}</div>
            <div><span className="text-neutral-500">Key ID:</span> {selectedVerification.verification.keyId || "—"}</div>
            <div><span className="text-neutral-500">Event Hash:</span> {selectedVerification.event.eventHash}</div>
            <div><span className="text-neutral-500">Prev Hash:</span> {selectedVerification.event.prevEventHash}</div>
            <div><span className="text-neutral-500">Provider Wallet:</span> {selectedVerification.event.providerWallet}</div>
            <div><span className="text-neutral-500">Facilitator Wallet:</span> {selectedVerification.event.facilitatorWallet}</div>
          </div>
          {selectedVerification.receiptVerifyUrl && (
            <a
              href={selectedVerification.receiptVerifyUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-cyan-300 hover:underline"
            >
              Open Delivery Receipt Verification
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}
    </div>
  );
};
