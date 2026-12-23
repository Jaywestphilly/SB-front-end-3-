/**
 * Stock Bloc Step 1: Durable Agent Proof & Reputation Evidence Ledger
 *
 * Records immutable, hash-chained, Ed25519-signed proof events whenever agents
 * pay via x402 and receive (or fail to receive / get refunded for) deliverables
 * across Stock Bloc direct endpoints and the curated marketplace rail.
 *
 * Design invariants (Step 1):
 * - Append-only evidence ONLY: strictly decoupled from any future scoring algorithm.
 * - NO TrustScore, NO InvestScore, NO Negotiation, NO synthetic defaults.
 * - Wallet-native identity (`eip155:8453:0x...`) — zero registration required.
 * - Explicit seller attribution split: preserves `payTo` in VerifiedDeliveryReceipt
 *   while recording both `facilitatorWallet` (Stock Bloc) and `providerWallet`
 *   (Stock Bloc for direct APIs, `listing.sellerWallet` for marketplace calls).
 * - Never stores PII (no emails, no IPs, no private keys).
 * - Never silently swallows Firestore write errors.
 */

import crypto from 'crypto';
import { db } from '../firebaseAdmin.js';
import {
  RECEIPT_ALGORITHM,
  RECEIPT_ISSUER,
  RECEIPT_PUBKEY_URL,
  RECEIPT_VERIFY_BASE_URL,
  canonicalJsonStringify,
  getActiveSigningKeyId,
  sha256Hex,
  signCanonicalPayload
} from '../verifiedReceiptsService.js';
import { verifyWithKeyRegistry } from './keyRegistryService.js';

export const TRUST_LEDGER_COLLECTION = 'trust_ledger_events' as const;
export const TRUST_ENTITIES_COLLECTION = 'trust_entities' as const;
export const TRUST_COUNTERS_COLLECTION = 'trust_counters' as const;
export const TRUST_LEDGER_SCHEMA_VERSION = '1.0' as const;
export const BASE_NETWORK_CAIP2 = 'eip155:8453' as const;

export type TrustLedgerEventType =
  | 'delivery_verified'
  | 'delivery_failed'
  | 'refund_issued'
  | 'payout_settled';

export type TrustOutcomeStatus = 'fulfilled' | 'failed' | 'refunded' | 'payout_settled';

export type TrustRoleContext = 'direct_api' | 'marketplace_listing';

export type TrustEntityRole = 'buyer' | 'provider' | 'facilitator';

export interface UnsignedTrustLedgerEvent {
  eventId: string;
  schemaVersion: typeof TRUST_LEDGER_SCHEMA_VERSION;
  eventType: TrustLedgerEventType;
  outcomeStatus: TrustOutcomeStatus;
  roleContext: TrustRoleContext;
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
  network: typeof BASE_NETWORK_CAIP2;
  asset: 'USDC';
  paymentTxHash: string | null;
  x402BindingHash: string | null;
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
}

export interface TrustLedgerEvent extends UnsignedTrustLedgerEvent {
  eventHash: string;
  issuerKeyId: string;
  issuerSignature: string;
  /** Top-level normalized fields for indexed Firestore queries */
  buyerWalletLower?: string;
  providerWalletLower?: string;
  facilitatorWalletLower?: string;
  endpointLower?: string;
  paymentTxHashLower?: string | null;
  listingIdLower?: string | null;
}

export interface RecordTrustLedgerEventInput {
  eventType: TrustLedgerEventType;
  outcomeStatus: TrustOutcomeStatus;
  roleContext: TrustRoleContext;
  occurredAt?: string;
  buyerWallet: string;
  providerWallet: string;
  facilitatorWallet: string;
  endpoint: string;
  listingId?: string | null;
  listingSlug?: string | null;
  ticker?: string | null;
  amountUsd: number;
  amountAtomic?: string | null;
  paymentTxHash?: string | null;
  x402BindingHash?: string | null;
  receiptId?: string | null;
  payloadHash?: string | null;
  refundId?: string | null;
  refundTxHash?: string | null;
  payoutId?: string | null;
  payoutTxHash?: string | null;
  deliveryLatencyMs?: number | null;
  httpStatus?: number | null;
  failureReason?: string | null;
}

export interface TrustLedgerVerificationResult {
  verified: boolean;
  hashValid: boolean;
  signatureValid: boolean;
  keyId: string | null;
  expectedEventHash: string;
  actualEventHash: string;
  publicKeyUrl: string;
}

export interface TrustEntitySummary {
  entityId: string;
  walletAddress: string;
  network: typeof BASE_NETWORK_CAIP2;
  status: 'has_evidence' | 'no_evidence';
  roles: TrustEntityRole[];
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

export interface TrustLedgerFilter {
  wallet?: string;
  role?: TrustEntityRole;
  txHash?: string;
  receiptId?: string;
  endpoint?: string;
  outcome?: TrustOutcomeStatus;
  limit?: number;
  cursor?: string;
}

export interface TrustLedgerListResult {
  issuer: typeof RECEIPT_ISSUER;
  algorithm: typeof RECEIPT_ALGORITHM;
  keyId: string;
  publicKeyUrl: string;
  totalEvents: number;
  count: number;
  nextCursor: string | null;
  events: TrustLedgerEvent[];
}

export interface TrustLedgerSummaryStats {
  issuer: typeof RECEIPT_ISSUER;
  algorithm: typeof RECEIPT_ALGORITHM;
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

// ============================================================================
// IN-MEMORY BOUNDED RING BUFFER + CHAIN HEAD STATE
// ============================================================================

const MAX_IN_MEMORY_LEDGER_EVENTS = 2000;
const ZERO_WALLET = '0x0000000000000000000000000000000000000000';

const eventsById = new Map<string, TrustLedgerEvent>();
const eventOrder: string[] = [];
let latestEventHash = 'genesis';
let cachedTotalEventsCount: number | null = null;
let ledgerDbIsolatedForTest = false;

export function clearTrustEvidenceLedgerForTest(isolateDb: boolean = true): void {
  eventsById.clear();
  eventOrder.length = 0;
  latestEventHash = 'genesis';
  cachedTotalEventsCount = null;
  ledgerDbIsolatedForTest = isolateDb;
}

/**
 * Normalizes either a raw 0x EVM address or CAIP-10 `eip155:8453:0x...`
 * into `{ walletAddress, entityId }`, or returns null if invalid.
 */
export function parseCanonicalWalletParam(raw: string): { walletAddress: string; entityId: string } | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const caipPrefix = `${BASE_NETWORK_CAIP2}:`;
  const addr = trimmed.toLowerCase().startsWith(caipPrefix)
    ? trimmed.slice(caipPrefix.length).trim()
    : trimmed;

  if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
    return null;
  }
  const walletAddress = addr.toLowerCase();
  return {
    walletAddress,
    entityId: `${BASE_NETWORK_CAIP2}:${walletAddress}`
  };
}

function normalizeWalletOrZero(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return ZERO_WALLET;
  const trimmed = raw.trim();
  if (/^0x[a-fA-F0-9]{40}$/.test(trimmed)) return trimmed.toLowerCase();
  return trimmed || ZERO_WALLET;
}

function sanitizeShortText(raw?: string | null, maxLen: number = 240): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen)}…` : cleaned;
}

export function computeDeliveryLatencyMs(paidAt?: string | null, deliveredAt?: string | null): number | null {
  if (!paidAt || !deliveredAt) return null;
  const tPaid = Date.parse(paidAt);
  const tDel = Date.parse(deliveredAt);
  if (!Number.isFinite(tPaid) || !Number.isFinite(tDel)) return null;
  return Math.max(0, Math.round(tDel - tPaid));
}

function extractUnsignedEvent(event: TrustLedgerEvent): UnsignedTrustLedgerEvent {
  return {
    eventId: event.eventId,
    schemaVersion: event.schemaVersion,
    eventType: event.eventType,
    outcomeStatus: event.outcomeStatus,
    roleContext: event.roleContext,
    occurredAt: event.occurredAt,
    recordedAt: event.recordedAt,
    buyerWallet: event.buyerWallet,
    providerWallet: event.providerWallet,
    facilitatorWallet: event.facilitatorWallet,
    endpoint: event.endpoint,
    listingId: event.listingId,
    listingSlug: event.listingSlug,
    ticker: event.ticker,
    amountUsd: event.amountUsd,
    amountAtomic: event.amountAtomic,
    network: event.network,
    asset: event.asset,
    paymentTxHash: event.paymentTxHash,
    x402BindingHash: event.x402BindingHash,
    receiptId: event.receiptId,
    payloadHash: event.payloadHash,
    refundId: event.refundId,
    refundTxHash: event.refundTxHash,
    payoutId: event.payoutId,
    payoutTxHash: event.payoutTxHash,
    deliveryLatencyMs: event.deliveryLatencyMs,
    httpStatus: event.httpStatus,
    failureReason: event.failureReason,
    prevEventHash: event.prevEventHash
  };
}

function stripInternalIndexFields(event: TrustLedgerEvent): TrustLedgerEvent {
  const unsigned = extractUnsignedEvent(event);
  return {
    ...unsigned,
    eventHash: event.eventHash,
    issuerKeyId: event.issuerKeyId,
    issuerSignature: event.issuerSignature
  };
}

function buildStoredLedgerEvent(input: RecordTrustLedgerEventInput): TrustLedgerEvent {
  const nowIso = new Date().toISOString();
  const occurredAt = input.occurredAt || nowIso;
  const tsHex = Date.now().toString(16).padStart(12, '0');
  const eventId = `tle_${tsHex}_${crypto.randomBytes(8).toString('hex')}`;

  const buyerWallet = normalizeWalletOrZero(input.buyerWallet);
  const providerWallet = normalizeWalletOrZero(input.providerWallet);
  const facilitatorWallet = normalizeWalletOrZero(input.facilitatorWallet);
  const normalizedTicker =
    typeof input.ticker === 'string' && input.ticker.trim().length > 0
      ? input.ticker.trim().toUpperCase()
      : null;

  const unsigned: UnsignedTrustLedgerEvent = {
    eventId,
    schemaVersion: TRUST_LEDGER_SCHEMA_VERSION,
    eventType: input.eventType,
    outcomeStatus: input.outcomeStatus,
    roleContext: input.roleContext,
    occurredAt,
    recordedAt: nowIso,
    buyerWallet,
    providerWallet,
    facilitatorWallet,
    endpoint: input.endpoint,
    listingId: input.listingId ? String(input.listingId) : null,
    listingSlug: input.listingSlug ? String(input.listingSlug) : null,
    ticker: normalizedTicker,
    amountUsd: Number.isFinite(Number(input.amountUsd)) ? Number(input.amountUsd) : 0,
    amountAtomic: input.amountAtomic ? String(input.amountAtomic) : null,
    network: BASE_NETWORK_CAIP2,
    asset: 'USDC',
    paymentTxHash: input.paymentTxHash ? String(input.paymentTxHash) : null,
    x402BindingHash: input.x402BindingHash ? String(input.x402BindingHash) : null,
    receiptId: input.receiptId ? String(input.receiptId) : null,
    payloadHash: input.payloadHash ? String(input.payloadHash) : null,
    refundId: input.refundId ? String(input.refundId) : null,
    refundTxHash: input.refundTxHash ? String(input.refundTxHash) : null,
    payoutId: input.payoutId ? String(input.payoutId) : null,
    payoutTxHash: input.payoutTxHash ? String(input.payoutTxHash) : null,
    deliveryLatencyMs:
      typeof input.deliveryLatencyMs === 'number' && Number.isFinite(input.deliveryLatencyMs)
        ? Math.max(0, Math.round(input.deliveryLatencyMs))
        : null,
    httpStatus: typeof input.httpStatus === 'number' ? input.httpStatus : null,
    failureReason: sanitizeShortText(input.failureReason),
    prevEventHash: latestEventHash
  };

  const canonical = canonicalJsonStringify(unsigned);
  const eventHash = sha256Hex(canonical);
  const { keyId, signature } = signCanonicalPayload(unsigned);

  latestEventHash = eventHash;

  const stored: TrustLedgerEvent = {
    ...unsigned,
    eventHash,
    issuerKeyId: keyId,
    issuerSignature: signature,
    buyerWalletLower: buyerWallet.toLowerCase(),
    providerWalletLower: providerWallet.toLowerCase(),
    facilitatorWalletLower: facilitatorWallet.toLowerCase(),
    endpointLower: input.endpoint.toLowerCase(),
    paymentTxHashLower: unsigned.paymentTxHash ? unsigned.paymentTxHash.toLowerCase() : null,
    listingIdLower: unsigned.listingId ? unsigned.listingId.toLowerCase() : null
  };

  eventsById.set(eventId, stored);
  eventOrder.unshift(eventId);
  if (eventOrder.length > MAX_IN_MEMORY_LEDGER_EVENTS) {
    const evicted = eventOrder.pop();
    if (evicted) eventsById.delete(evicted);
  }
  if (typeof cachedTotalEventsCount === 'number') {
    cachedTotalEventsCount += 1;
  }

  return stored;
}

async function persistLedgerEventDurable(event: TrustLedgerEvent): Promise<void> {
  if (ledgerDbIsolatedForTest) return;

  // 1. Append-only write (`create` ensures immutability; falls back to `set` only if mock lacks create)
  try {
    const ref = db.collection(TRUST_LEDGER_COLLECTION).doc(event.eventId);
    if (typeof ref.create === 'function') {
      await ref.create(event);
    } else {
      await ref.set(event);
    }
  } catch (err: any) {
    console.error(
      `[TrustLedger] CRITICAL: Failed to persist ledger event ${event.eventId} (tx=${event.paymentTxHash || 'none'}, receipt=${event.receiptId || 'none'}):`,
      err?.message || err
    );
  }

  // 2. Increment ledger counter doc
  try {
    const counterRef = db.collection(TRUST_COUNTERS_COLLECTION).doc(TRUST_LEDGER_COLLECTION);
    await db.runTransaction(async (tx: any) => {
      const snap = await tx.get(counterRef);
      const prev = snap?.exists && typeof snap.data()?.count === 'number' ? snap.data().count : 0;
      const next = prev + 1;
      tx.set(
        counterRef,
        { count: next, lastEventHash: event.eventHash, lastEventId: event.eventId, updatedAt: event.recordedAt },
        { merge: true }
      );
      cachedTotalEventsCount = Math.max(cachedTotalEventsCount ?? 0, next);
    });
  } catch (err: any) {
    console.error(
      `[TrustLedger] Failed to update trust_counters/${TRUST_LEDGER_COLLECTION} for ${event.eventId}:`,
      err?.message || err
    );
  }

  // 3. Update materialized entity docs for buyer, provider, facilitator (non-zero wallets)
  const touchedWallets = new Set<string>();
  for (const w of [event.buyerWallet, event.providerWallet, event.facilitatorWallet]) {
    const parsed = parseCanonicalWalletParam(w);
    if (parsed && parsed.walletAddress !== ZERO_WALLET) {
      touchedWallets.add(parsed.walletAddress);
    }
  }
  for (const walletAddress of touchedWallets) {
    try {
      const summary = await computeEntitySummaryFromLedger(walletAddress);
      await db
        .collection(TRUST_ENTITIES_COLLECTION)
        .doc(summary.entityId)
        .set({ ...summary, updatedAt: event.recordedAt }, { merge: true });
    } catch (err: any) {
      console.error(
        `[TrustLedger] Failed to update trust_entities rollup for ${walletAddress}:`,
        err?.message || err
      );
    }
  }
}

/**
 * Synchronous entry point for Express hot paths (returns immediately with signed event
 * while persisting durably in background with explicit structured error logging).
 */
export function recordTrustLedgerEvent(input: RecordTrustLedgerEventInput): TrustLedgerEvent {
  const stored = buildStoredLedgerEvent(input);
  void persistLedgerEventDurable(stored);
  return stripInternalIndexFields(stored);
}

/**
 * Async entry point for callers/tests that want to await durable Firestore persistence.
 */
export async function recordTrustLedgerEventAsync(input: RecordTrustLedgerEventInput): Promise<TrustLedgerEvent> {
  const stored = buildStoredLedgerEvent(input);
  await persistLedgerEventDurable(stored);
  return stripInternalIndexFields(stored);
}

export async function verifyTrustLedgerEvent(event: TrustLedgerEvent): Promise<TrustLedgerVerificationResult> {
  const unsigned = extractUnsignedEvent(event);
  const canonical = canonicalJsonStringify(unsigned);
  const actualEventHash = sha256Hex(canonical);
  const hashValid = actualEventHash === event.eventHash;

  const sigCheck = await verifyWithKeyRegistry(
    Buffer.from(canonical, 'utf8'),
    event.issuerSignature,
    event.issuerKeyId
  );

  return {
    verified: hashValid && sigCheck.valid,
    hashValid,
    signatureValid: sigCheck.valid,
    keyId: sigCheck.matchedKeyId || event.issuerKeyId || null,
    expectedEventHash: event.eventHash,
    actualEventHash,
    publicKeyUrl: RECEIPT_PUBKEY_URL
  };
}

export async function getTrustLedgerEvent(eventId: string): Promise<TrustLedgerEvent | null> {
  if (!eventId || typeof eventId !== 'string') return null;
  const cached = eventsById.get(eventId);
  if (cached) return stripInternalIndexFields(cached);
  if (ledgerDbIsolatedForTest) return null;

  try {
    const snap = await db.collection(TRUST_LEDGER_COLLECTION).doc(eventId).get();
    if (snap?.exists) {
      const data = snap.data() as TrustLedgerEvent | undefined;
      if (data?.eventId) {
        eventsById.set(data.eventId, data);
        return stripInternalIndexFields(data);
      }
    }
  } catch (err: any) {
    console.warn(`[TrustLedger] Lookup failed for event ${eventId}:`, err?.message || err);
  }
  return null;
}

async function fetchIndexedEventsFromDb(filter: TrustLedgerFilter, fetchLimit: number): Promise<TrustLedgerEvent[]> {
  if (ledgerDbIsolatedForTest) return [];
  const results: TrustLedgerEvent[] = [];
  const seen = new Set<string>();

  const runQuery = async (queryRef: any) => {
    try {
      const snap = await queryRef.get();
      if (snap && Array.isArray(snap.docs)) {
        for (const doc of snap.docs) {
          const data = doc.data() as TrustLedgerEvent | undefined;
          if (data?.eventId && !seen.has(data.eventId)) {
            seen.add(data.eventId);
            results.push(data);
          }
        }
      }
    } catch (err: any) {
      console.warn('[TrustLedger] Indexed ledger query failed:', err?.message || err);
    }
  };

  const col = db.collection(TRUST_LEDGER_COLLECTION);

  if (filter.receiptId) {
    await runQuery(col.where('receiptId', '==', filter.receiptId).limit(fetchLimit));
  } else if (filter.txHash) {
    await runQuery(col.where('paymentTxHashLower', '==', filter.txHash.toLowerCase()).limit(fetchLimit));
  } else if (filter.wallet) {
    const parsed = parseCanonicalWalletParam(filter.wallet);
    const targetWallet = parsed ? parsed.walletAddress : filter.wallet.toLowerCase();
    if (filter.role === 'buyer') {
      await runQuery(col.where('buyerWalletLower', '==', targetWallet).orderBy('occurredAt', 'desc').limit(fetchLimit));
    } else if (filter.role === 'provider') {
      await runQuery(col.where('providerWalletLower', '==', targetWallet).orderBy('occurredAt', 'desc').limit(fetchLimit));
    } else if (filter.role === 'facilitator') {
      await runQuery(col.where('facilitatorWalletLower', '==', targetWallet).limit(fetchLimit));
    } else {
      // Wallet across buyer OR provider roles using two indexed queries
      await Promise.all([
        runQuery(col.where('buyerWalletLower', '==', targetWallet).orderBy('occurredAt', 'desc').limit(fetchLimit)),
        runQuery(col.where('providerWalletLower', '==', targetWallet).orderBy('occurredAt', 'desc').limit(fetchLimit))
      ]);
    }
  } else if (filter.outcome) {
    await runQuery(col.where('outcomeStatus', '==', filter.outcome).orderBy('occurredAt', 'desc').limit(fetchLimit));
  } else if (filter.endpoint) {
    await runQuery(col.where('endpointLower', '==', filter.endpoint.toLowerCase()).orderBy('occurredAt', 'desc').limit(fetchLimit));
  } else {
    await runQuery(col.orderBy('occurredAt', 'desc').limit(fetchLimit));
  }

  return results;
}

export async function getTotalTrustLedgerEventsCount(): Promise<number> {
  const localCount = eventsById.size;
  if (ledgerDbIsolatedForTest) return localCount;
  try {
    const snap = await db.collection(TRUST_COUNTERS_COLLECTION).doc(TRUST_LEDGER_COLLECTION).get();
    if (snap?.exists && typeof snap.data()?.count === 'number') {
      cachedTotalEventsCount = snap.data().count;
      return Math.max(localCount, snap.data().count);
    }
  } catch (err: any) {
    console.warn('[TrustLedger] Failed to read counter doc:', err?.message || err);
  }
  return Math.max(localCount, cachedTotalEventsCount ?? 0);
}

export async function listTrustLedgerEvents(filter: TrustLedgerFilter = {}): Promise<TrustLedgerListResult> {
  const limit = Math.min(Math.max(Number(filter.limit) || 25, 1), 100);
  const fetchLimit = Math.min(limit * 4, 250);

  const merged = new Map<string, TrustLedgerEvent>();
  for (const id of eventOrder) {
    const ev = eventsById.get(id);
    if (ev) merged.set(ev.eventId, ev);
  }

  const dbEvents = await fetchIndexedEventsFromDb(filter, fetchLimit);
  for (const ev of dbEvents) {
    if (!merged.has(ev.eventId)) {
      merged.set(ev.eventId, ev);
    }
  }

  let results = Array.from(merged.values());

  if (filter.wallet) {
    const parsed = parseCanonicalWalletParam(filter.wallet);
    const target = parsed ? parsed.walletAddress : filter.wallet.toLowerCase();
    if (filter.role === 'buyer') {
      results = results.filter((e) => e.buyerWallet.toLowerCase() === target);
    } else if (filter.role === 'provider') {
      results = results.filter((e) => e.providerWallet.toLowerCase() === target);
    } else if (filter.role === 'facilitator') {
      results = results.filter((e) => e.facilitatorWallet.toLowerCase() === target);
    } else {
      results = results.filter(
        (e) =>
          e.buyerWallet.toLowerCase() === target ||
          e.providerWallet.toLowerCase() === target ||
          e.facilitatorWallet.toLowerCase() === target
      );
    }
  }

  if (filter.txHash) {
    const target = filter.txHash.toLowerCase();
    results = results.filter((e) => e.paymentTxHash?.toLowerCase() === target);
  }
  if (filter.receiptId) {
    const target = filter.receiptId.trim();
    results = results.filter((e) => e.receiptId === target);
  }
  if (filter.endpoint) {
    const target = filter.endpoint.toLowerCase();
    results = results.filter((e) => e.endpoint.toLowerCase() === target);
  }
  if (filter.outcome) {
    results = results.filter((e) => e.outcomeStatus === filter.outcome);
  }

  results.sort((a, b) => {
    const ta = Date.parse(a.occurredAt || '') || 0;
    const tb = Date.parse(b.occurredAt || '') || 0;
    if (tb !== ta) return tb - ta;
    return b.eventId.localeCompare(a.eventId);
  });

  if (filter.cursor) {
    const idx = results.findIndex((e) => e.eventId === filter.cursor);
    if (idx >= 0) {
      results = results.slice(idx + 1);
    }
  }

  const page = results.slice(0, limit).map(stripInternalIndexFields);
  const nextCursor = results.length > limit && page.length > 0 ? page[page.length - 1].eventId : null;
  const totalEvents = await getTotalTrustLedgerEventsCount();

  return {
    issuer: RECEIPT_ISSUER,
    algorithm: RECEIPT_ALGORITHM,
    keyId: getActiveSigningKeyId(),
    publicKeyUrl: RECEIPT_PUBKEY_URL,
    totalEvents: Math.max(totalEvents, results.length),
    count: page.length,
    nextCursor,
    events: page
  };
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export async function computeEntitySummaryFromLedger(rawWallet: string): Promise<TrustEntitySummary> {
  const parsed = parseCanonicalWalletParam(rawWallet);
  const walletAddress = parsed ? parsed.walletAddress : rawWallet.toLowerCase();
  const entityId = parsed ? parsed.entityId : `${BASE_NETWORK_CAIP2}:${walletAddress}`;

  const { events } = await listTrustLedgerEvents({ wallet: walletAddress, limit: 100 });

  if (events.length === 0) {
    return {
      entityId,
      walletAddress,
      network: BASE_NETWORK_CAIP2,
      status: 'no_evidence',
      roles: [],
      counts: {
        totalEvents: 0,
        fulfilledDeliveries: 0,
        failedDeliveries: 0,
        refundsIssued: 0,
        payoutsSettled: 0,
        asBuyerCount: 0,
        asProviderCount: 0,
        asFacilitatorCount: 0,
        uniqueCounterparties: 0
      },
      volumesUsd: {
        asBuyerFulfilledUsd: 0,
        asProviderFulfilledUsd: 0,
        refundedUsd: 0
      },
      medianLatencyMs: null,
      firstSeenAt: null,
      lastSeenAt: null,
      lastLedgerEventId: null
    };
  }

  const roleSet = new Set<TrustEntityRole>();
  const counterparties = new Set<string>();
  const latencies: number[] = [];

  let fulfilledDeliveries = 0;
  let failedDeliveries = 0;
  let refundsIssued = 0;
  let payoutsSettled = 0;
  let asBuyerCount = 0;
  let asProviderCount = 0;
  let asFacilitatorCount = 0;
  let asBuyerFulfilledUsd = 0;
  let asProviderFulfilledUsd = 0;
  let refundedUsd = 0;
  let firstSeenAt: string | null = null;
  let lastSeenAt: string | null = null;

  for (const ev of events) {
    const buyer = ev.buyerWallet.toLowerCase();
    const provider = ev.providerWallet.toLowerCase();
    const facilitator = ev.facilitatorWallet.toLowerCase();

    const isBuyer = buyer === walletAddress;
    const isProvider = provider === walletAddress;
    const isFacilitator = facilitator === walletAddress;

    if (isBuyer) {
      roleSet.add('buyer');
      asBuyerCount += 1;
      if (provider !== walletAddress && provider !== ZERO_WALLET) counterparties.add(provider);
    }
    if (isProvider) {
      roleSet.add('provider');
      asProviderCount += 1;
      if (buyer !== walletAddress && buyer !== ZERO_WALLET) counterparties.add(buyer);
    }
    if (isFacilitator) {
      roleSet.add('facilitator');
      asFacilitatorCount += 1;
    }

    if (ev.outcomeStatus === 'fulfilled') {
      fulfilledDeliveries += 1;
      if (isBuyer) asBuyerFulfilledUsd += ev.amountUsd;
      if (isProvider) asProviderFulfilledUsd += ev.amountUsd;
      if (typeof ev.deliveryLatencyMs === 'number') latencies.push(ev.deliveryLatencyMs);
    } else if (ev.outcomeStatus === 'failed') {
      failedDeliveries += 1;
    } else if (ev.outcomeStatus === 'refunded') {
      refundsIssued += 1;
      refundedUsd += ev.amountUsd;
    } else if (ev.outcomeStatus === 'payout_settled') {
      payoutsSettled += 1;
    }

    if (!firstSeenAt || ev.occurredAt < firstSeenAt) firstSeenAt = ev.occurredAt;
    if (!lastSeenAt || ev.occurredAt > lastSeenAt) lastSeenAt = ev.occurredAt;
  }

  const roundUsd = (v: number) => Math.round(v * 1_000_000) / 1_000_000;

  return {
    entityId,
    walletAddress,
    network: BASE_NETWORK_CAIP2,
    status: 'has_evidence',
    roles: Array.from(roleSet),
    counts: {
      totalEvents: events.length,
      fulfilledDeliveries,
      failedDeliveries,
      refundsIssued,
      payoutsSettled,
      asBuyerCount,
      asProviderCount,
      asFacilitatorCount,
      uniqueCounterparties: counterparties.size
    },
    volumesUsd: {
      asBuyerFulfilledUsd: roundUsd(asBuyerFulfilledUsd),
      asProviderFulfilledUsd: roundUsd(asProviderFulfilledUsd),
      refundedUsd: roundUsd(refundedUsd)
    },
    medianLatencyMs: computeMedian(latencies),
    firstSeenAt,
    lastSeenAt,
    lastLedgerEventId: events[0]?.eventId || null
  };
}

export async function getTrustEntityProfile(rawWallet: string, recentLimit: number = 20): Promise<{
  entity: TrustEntitySummary;
  recentEvents: TrustLedgerEvent[];
}> {
  const clampedLimit = Math.min(Math.max(Number(recentLimit) || 20, 1), 50);
  const entity = await computeEntitySummaryFromLedger(rawWallet);
  const { events } = await listTrustLedgerEvents({ wallet: entity.walletAddress, limit: clampedLimit });
  return {
    entity,
    recentEvents: events
  };
}

export async function getTrustLedgerSummaryStats(): Promise<TrustLedgerSummaryStats> {
  const { events, totalEvents } = await listTrustLedgerEvents({ limit: 100 });
  const buyers = new Set<string>();
  const providers = new Set<string>();
  let fulfilledDeliveries = 0;
  let failedDeliveries = 0;
  let refundsIssued = 0;
  let payoutsSettled = 0;

  for (const ev of events) {
    if (ev.buyerWallet && ev.buyerWallet.toLowerCase() !== ZERO_WALLET) {
      buyers.add(ev.buyerWallet.toLowerCase());
    }
    if (ev.providerWallet && ev.providerWallet.toLowerCase() !== ZERO_WALLET) {
      providers.add(ev.providerWallet.toLowerCase());
    }
    if (ev.outcomeStatus === 'fulfilled') fulfilledDeliveries += 1;
    else if (ev.outcomeStatus === 'failed') failedDeliveries += 1;
    else if (ev.outcomeStatus === 'refunded') refundsIssued += 1;
    else if (ev.outcomeStatus === 'payout_settled') payoutsSettled += 1;
  }

  return {
    issuer: RECEIPT_ISSUER,
    algorithm: RECEIPT_ALGORITHM,
    activeKeyId: getActiveSigningKeyId(),
    publicKeyUrl: RECEIPT_PUBKEY_URL,
    totalEvents,
    fulfilledDeliveries,
    failedDeliveries,
    refundsIssued,
    payoutsSettled,
    uniqueBuyers: buyers.size,
    uniqueProviders: providers.size,
    lastEventAt: events[0]?.occurredAt || null
  };
}

export function buildReceiptVerifyUrl(receiptId: string | null): string | null {
  if (!receiptId) return null;
  return `${RECEIPT_VERIFY_BASE_URL}/verify?receiptId=${encodeURIComponent(receiptId)}`;
}
