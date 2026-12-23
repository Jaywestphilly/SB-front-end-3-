import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearVerifiedReceiptsStore,
  getPublicReceiptKey,
  getPublicReceiptKeyJwks,
  getTotalVerifiedReceiptsCount,
  issueVerifiedDeliveryReceipt,
  listVerifiedReceipts,
  resetSigningKeyCacheForTest,
  verifyDeliveryReceipt
} from './verifiedReceiptsService.js';
import {
  resetKeyRegistryForTest,
  validatePersistentReceiptKeyConfig
} from './trust/keyRegistryService.js';
import {
  clearTrustEvidenceLedgerForTest,
  computeDeliveryLatencyMs,
  getTrustEntityProfile,
  recordTrustLedgerEventAsync,
  verifyTrustLedgerEvent
} from './trust/evidenceLedgerService.js';
import { createTrustLedgerRouter } from './trust/trustLedgerRouter.js';
import { validateProductionStartupSafety } from './agentSecurity.js';

function generateEd25519PrivateKeyPem(): string {
  const { privateKey } = crypto.generateKeyPairSync('ed25519');
  return privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
}

const BUYER_WALLET = '0x1111111111111111111111111111111111111111';
const SELLER_WALLET = '0x2222222222222222222222222222222222222222';
const FACILITATOR_WALLET = '0x6a6f526d8686d0c9edefc65252e720bfa5ea5708';
const UNSEEN_WALLET = '0x9999999999999999999999999999999999999999';

describe('Step 1: Durable Trust Evidence Ledger, Multi-Key JWKS & Indexed Receipts', () => {
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const k of [
      'NODE_ENV',
      'RECEIPT_SIGNING_PRIVATE_KEY',
      'REQUIRE_PERSISTENT_RECEIPT_KEY',
      'AGENT_API_SECRET_KEY',
      'X402_RECIPIENT_ADDRESS',
      'CDP_API_KEY_ID',
      'CDP_API_KEY_SECRET'
    ]) {
      savedEnv[k] = process.env[k];
    }
    delete process.env.REQUIRE_PERSISTENT_RECEIPT_KEY;
    delete process.env.RECEIPT_SIGNING_PRIVATE_KEY;
    resetSigningKeyCacheForTest();
    resetKeyRegistryForTest(true);
    clearVerifiedReceiptsStore();
    clearTrustEvidenceLedgerForTest(true);
  });

  afterEach(() => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    resetSigningKeyCacheForTest();
    resetKeyRegistryForTest(true);
    clearVerifiedReceiptsStore();
    clearTrustEvidenceLedgerForTest(true);
  });

  it('keeps historical receipts verifiable across Ed25519 key rotation via multi-key JWKS', async () => {
    const keyPemA = generateEd25519PrivateKeyPem();
    const keyPemB = generateEd25519PrivateKeyPem();

    process.env.RECEIPT_SIGNING_PRIVATE_KEY = keyPemA;
    resetSigningKeyCacheForTest();
    const keyInfoA = getPublicReceiptKey();

    const payload = { ticker: 'NVDA', price: 142.5 };
    const receiptA = issueVerifiedDeliveryReceipt({
      endpoint: '/api/v1/intelligence/verdict',
      ticker: 'NVDA',
      payer: BUYER_WALLET,
      payTo: FACILITATOR_WALLET,
      amountUsd: 0.02,
      paymentTxHash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      rawPayload: JSON.stringify(payload),
      parsedPayload: payload
    });

    // Rotate active signing key to Key B
    process.env.RECEIPT_SIGNING_PRIVATE_KEY = keyPemB;
    resetSigningKeyCacheForTest();
    const jwks = await getPublicReceiptKeyJwks();

    expect(jwks.keyId).not.toBe(keyInfoA.keyId);
    expect(jwks.keys.length).toBeGreaterThanOrEqual(2);
    const keyKids = jwks.keys.map((k) => k.kid);
    expect(keyKids).toContain(keyInfoA.keyId);
    expect(keyKids).toContain(jwks.keyId);
    expect(jwks.keys.find((k) => k.kid === keyInfoA.keyId)?.status).toBe('retired');
    expect(jwks.keys.find((k) => k.kid === jwks.keyId)?.status).toBe('active');

    // Verify historical receipt signed by Key A still verifies after rotating to Key B
    const verification = await verifyDeliveryReceipt({
      receipt: receiptA,
      payload
    });
    expect(verification.verified).toBe(true);
    expect(verification.signatureValid).toBe(true);
    expect(verification.payloadHashMatches).toBe(true);
    expect(verification.keyId).toBe(keyInfoA.keyId);
  });

  it('warns in production when RECEIPT_SIGNING_PRIVATE_KEY is missing, and hard-fails ONLY when REQUIRE_PERSISTENT_RECEIPT_KEY=true', () => {
    process.env.NODE_ENV = 'production';
    process.env.AGENT_API_SECRET_KEY = 'prod_strong_secret_value_for_test_only_123456';
    process.env.X402_RECIPIENT_ADDRESS = FACILITATOR_WALLET;
    process.env.CDP_API_KEY_ID = 'organizations/test/apiKeys/real-id';
    process.env.CDP_API_KEY_SECRET = 'real-cdp-secret-key-value';
    delete process.env.RECEIPT_SIGNING_PRIVATE_KEY;
    delete process.env.REQUIRE_PERSISTENT_RECEIPT_KEY;

    // 1. Default in production: loud warning, NOT fatal
    const warnOnly = validatePersistentReceiptKeyConfig();
    expect(warnOnly.error).toBeUndefined();
    expect(warnOnly.warning).toMatch(/RECEIPT_SIGNING_PRIVATE_KEY is not set in production/i);

    const startupWarnOnly = validateProductionStartupSafety();
    expect(startupWarnOnly.valid).toBe(true);
    expect(startupWarnOnly.warnings.some((w) => /RECEIPT_SIGNING_PRIVATE_KEY/i.test(w))).toBe(true);

    // 2. With REQUIRE_PERSISTENT_RECEIPT_KEY=true: hard-fails startup and signing
    process.env.REQUIRE_PERSISTENT_RECEIPT_KEY = 'true';
    const hardFail = validatePersistentReceiptKeyConfig();
    expect(hardFail.error).toMatch(/REQUIRE_PERSISTENT_RECEIPT_KEY=true/i);

    expect(() => validateProductionStartupSafety()).toThrow(/REQUIRE_PERSISTENT_RECEIPT_KEY=true/i);
    expect(() => getPublicReceiptKey()).toThrow(/REQUIRE_PERSISTENT_RECEIPT_KEY=true/i);

    // 3. Valid persistent Ed25519 key satisfies REQUIRE_PERSISTENT_RECEIPT_KEY=true
    process.env.RECEIPT_SIGNING_PRIVATE_KEY = generateEd25519PrivateKeyPem();
    resetSigningKeyCacheForTest();
    const okConfig = validatePersistentReceiptKeyConfig();
    expect(okConfig.valid).toBe(true);
    expect(okConfig.error).toBeUndefined();
    expect(okConfig.warning).toBeUndefined();
    expect(validateProductionStartupSafety().valid).toBe(true);
  });

  it('builds a tamper-evident SHA-256 hash chain and Ed25519-signed proof events with facilitator/provider wallet split while keeping receipt payTo unchanged', async () => {
    process.env.RECEIPT_SIGNING_PRIVATE_KEY = generateEd25519PrivateKeyPem();
    resetSigningKeyCacheForTest();

    // Marketplace sale receipt keeps payTo = facilitator wallet (unchanged!)
    const receipt = issueVerifiedDeliveryReceipt({
      listingId: 'lst_sec_alpha',
      endpoint: '/api/v1/marketplace/buy',
      ticker: 'AAPL',
      payer: BUYER_WALLET,
      payTo: FACILITATOR_WALLET,
      amountUsd: 0.15,
      paymentTxHash: '0x1111222233334444555566667777888899990000aaaabbbbccccddddeeeeffff',
      rawPayload: JSON.stringify({ ticker: 'AAPL', ok: true }),
      paidAt: '2026-12-22T20:00:00.000Z',
      deliveredAt: '2026-12-22T20:00:00.420Z'
    });
    expect(receipt.payTo).toBe(FACILITATOR_WALLET);

    const event1 = await recordTrustLedgerEventAsync({
      eventType: 'delivery_verified',
      outcomeStatus: 'fulfilled',
      roleContext: 'marketplace_listing',
      occurredAt: receipt.deliveredAt,
      buyerWallet: BUYER_WALLET,
      providerWallet: SELLER_WALLET,
      facilitatorWallet: FACILITATOR_WALLET,
      endpoint: '/api/v1/marketplace/buy',
      listingId: 'lst_sec_alpha',
      listingSlug: 'sec-alpha',
      ticker: 'AAPL',
      amountUsd: 0.15,
      amountAtomic: '150000',
      paymentTxHash: receipt.paymentTxHash,
      receiptId: receipt.receiptId,
      payloadHash: receipt.payloadHash,
      deliveryLatencyMs: computeDeliveryLatencyMs(receipt.paidAt, receipt.deliveredAt),
      httpStatus: 200
    });

    const event2 = await recordTrustLedgerEventAsync({
      eventType: 'delivery_failed',
      outcomeStatus: 'failed',
      roleContext: 'marketplace_listing',
      occurredAt: '2026-12-22T20:01:00.000Z',
      buyerWallet: BUYER_WALLET,
      providerWallet: SELLER_WALLET,
      facilitatorWallet: FACILITATOR_WALLET,
      endpoint: '/api/v1/marketplace/buy',
      listingId: 'lst_sec_alpha',
      listingSlug: 'sec-alpha',
      amountUsd: 0.15,
      amountAtomic: '150000',
      paymentTxHash: '0x2222333344445555666677778888999900001111aaaabbbbccccddddeeeeffff',
      httpStatus: 502,
      failureReason: 'Upstream seller returned HTTP 500'
    });

    expect(event1.prevEventHash).toBe('genesis');
    expect(event2.prevEventHash).toBe(event1.eventHash);
    expect(event1.providerWallet).toBe(SELLER_WALLET);
    expect(event1.facilitatorWallet).toBe(FACILITATOR_WALLET);
    expect(event1.deliveryLatencyMs).toBe(420);

    const v1 = await verifyTrustLedgerEvent(event1);
    expect(v1.verified).toBe(true);
    expect(v1.hashValid).toBe(true);
    expect(v1.signatureValid).toBe(true);

    // Tampering fails verification
    const tampered = { ...event1, amountUsd: 999.99 };
    const vTampered = await verifyTrustLedgerEvent(tampered);
    expect(vTampered.verified).toBe(false);
    expect(vTampered.hashValid).toBe(false);
    expect(vTampered.signatureValid).toBe(false);

    // Seller entity profile reflects provider attribution accurately without TrustScore/synthetic defaults
    const sellerProfile = await getTrustEntityProfile(SELLER_WALLET);
    expect(sellerProfile.entity.status).toBe('has_evidence');
    expect(sellerProfile.entity.roles).toContain('provider');
    expect(sellerProfile.entity.counts.fulfilledDeliveries).toBe(1);
    expect(sellerProfile.entity.counts.failedDeliveries).toBe(1);
    expect(sellerProfile.entity.counts.uniqueCounterparties).toBe(1);
    expect(sellerProfile.entity.medianLatencyMs).toBe(420);
    expect((sellerProfile.entity as any).trustScore).toBeUndefined();
    expect((sellerProfile.entity as any).compositeScore).toBeUndefined();
  });

  it('serves honest empty and populated responses via /api/v1/trust read APIs and validates parameters', async () => {
    process.env.RECEIPT_SIGNING_PRIVATE_KEY = generateEd25519PrivateKeyPem();
    resetSigningKeyCacheForTest();

    const app = express();
    app.use('/api/v1/trust', createTrustLedgerRouter());

    // 1. Honest empty state before any events
    const emptySummary = await request(app).get('/api/v1/trust/summary').expect(200);
    expect(emptySummary.body.totalEvents).toBe(0);
    expect(emptySummary.body.fulfilledDeliveries).toBe(0);
    expect(emptySummary.body.uniqueBuyers).toBe(0);

    const emptyLedger = await request(app).get('/api/v1/trust/ledger').expect(200);
    expect(emptyLedger.body.events).toEqual([]);
    expect(emptyLedger.body.totalEvents).toBe(0);

    const emptyEntity = await request(app).get(`/api/v1/trust/entities/${UNSEEN_WALLET}`).expect(200);
    expect(emptyEntity.body.entity.status).toBe('no_evidence');
    expect(emptyEntity.body.entity.counts.totalEvents).toBe(0);
    expect(emptyEntity.body.recentEvents).toEqual([]);
    expect(emptyEntity.body.entity.trustScore).toBeUndefined();

    // Invalid params return 400
    await request(app).get('/api/v1/trust/entities/not-a-wallet').expect(400);
    await request(app).get('/api/v1/trust/ledger?wallet=bad').expect(400);
    await request(app).get('/api/v1/trust/ledger?role=invalid').expect(400);
    await request(app).get('/api/v1/trust/ledger?outcome=bogus').expect(400);
    await request(app).get('/api/v1/trust/ledger/tle_missing').expect(404);

    // 2. Record two events and verify filtering, CAIP-10 entity lookup, and live verification endpoint
    const ev1 = await recordTrustLedgerEventAsync({
      eventType: 'delivery_verified',
      outcomeStatus: 'fulfilled',
      roleContext: 'direct_api',
      occurredAt: '2026-12-22T21:00:00.000Z',
      buyerWallet: BUYER_WALLET,
      providerWallet: FACILITATOR_WALLET,
      facilitatorWallet: FACILITATOR_WALLET,
      endpoint: '/api/v1/intelligence/verdict',
      ticker: 'MSFT',
      amountUsd: 0.02,
      paymentTxHash: '0xaaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111',
      receiptId: 'rcpt_test_1',
      payloadHash: 'hash_1',
      deliveryLatencyMs: 180,
      httpStatus: 200
    });

    await recordTrustLedgerEventAsync({
      eventType: 'refund_issued',
      outcomeStatus: 'refunded',
      roleContext: 'marketplace_listing',
      occurredAt: '2026-12-22T21:05:00.000Z',
      buyerWallet: BUYER_WALLET,
      providerWallet: SELLER_WALLET,
      facilitatorWallet: FACILITATOR_WALLET,
      endpoint: '/api/v1/marketplace/buy',
      amountUsd: 0.1,
      paymentTxHash: '0xbbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222',
      refundId: 'ref_1',
      refundTxHash: '0xcccc3333cccc3333cccc3333cccc3333cccc3333cccc3333cccc3333cccc3333',
      httpStatus: 502,
      failureReason: 'Seller timeout'
    });

    const filteredRefund = await request(app).get('/api/v1/trust/ledger?outcome=refunded').expect(200);
    expect(filteredRefund.body.events).toHaveLength(1);
    expect(filteredRefund.body.events[0].outcomeStatus).toBe('refunded');

    const eventDetail = await request(app).get(`/api/v1/trust/ledger/${ev1.eventId}`).expect(200);
    expect(eventDetail.body.verification.verified).toBe(true);
    expect(eventDetail.body.verification.signatureValid).toBe(true);
    expect(eventDetail.body.receiptVerifyUrl).toContain('receiptId=rcpt_test_1');

    const caipEntity = await request(app)
      .get(`/api/v1/trust/entities/${encodeURIComponent(`eip155:8453:${BUYER_WALLET}`)}`)
      .expect(200);
    expect(caipEntity.body.entity.status).toBe('has_evidence');
    expect(caipEntity.body.entity.counts.fulfilledDeliveries).toBe(1);
    expect(caipEntity.body.entity.counts.refundsIssued).toBe(1);
    expect(caipEntity.body.entity.counts.uniqueCounterparties).toBe(2);
  });

  it('eliminates full-collection Firestore scans in verifiedReceiptsService and locks new collections in firestore.rules', async () => {
    const receiptSrc = fs.readFileSync(path.resolve(process.cwd(), 'server/verifiedReceiptsService.ts'), 'utf8');
    // Ensure zero unbounded `.collection('verified_delivery_receipts').get()` full-collection scans remain
    expect(receiptSrc).not.toMatch(/collection\(['"]verified_delivery_receipts['"]\)\.get\(\)/);

    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    for (const col of [
      'verified_delivery_receipts',
      'trust_ledger_events',
      'trust_entities',
      'trust_signing_keys',
      'trust_counters'
    ]) {
      expect(rulesSrc).toContain(`match /${col}/`);
    }

    // Verify indexed list & count helpers still work cleanly in memory
    issueVerifiedDeliveryReceipt({
      endpoint: '/api/v1/intelligence/verdict',
      ticker: 'NVDA',
      payer: BUYER_WALLET,
      payTo: FACILITATOR_WALLET,
      amountUsd: 0.02,
      paymentTxHash: '0xdddd4444dddd4444dddd4444dddd4444dddd4444dddd4444dddd4444dddd4444',
      rawPayload: JSON.stringify({ ticker: 'NVDA' })
    });
    const list = await listVerifiedReceipts({ payer: BUYER_WALLET });
    expect(list).toHaveLength(1);
    expect(await getTotalVerifiedReceiptsCount()).toBe(1);
  });
});
