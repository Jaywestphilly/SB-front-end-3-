// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ProofLedgerPanel } from './ProofLedgerPanel';

describe('Step 1 ProofLedgerPanel UI (Honest Empty & Live Proof Verification)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders honest empty state with zero counts and no synthetic TrustScore/InvestScore when ledger is empty', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input);
      if (url.includes('/api/v1/trust/summary')) {
        return new Response(
          JSON.stringify({
            issuer: 'Stock Bloc',
            algorithm: 'Ed25519',
            activeKeyId: 'sb_ed25519_testkey0001',
            publicKeyUrl: 'https://stockbloc.ai.studio/.well-known/receipts-pubkey.json',
            totalEvents: 0,
            fulfilledDeliveries: 0,
            failedDeliveries: 0,
            refundsIssued: 0,
            payoutsSettled: 0,
            uniqueBuyers: 0,
            uniqueProviders: 0,
            lastEventAt: null
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          issuer: 'Stock Bloc',
          algorithm: 'Ed25519',
          keyId: 'sb_ed25519_testkey0001',
          publicKeyUrl: 'https://stockbloc.ai.studio/.well-known/receipts-pubkey.json',
          totalEvents: 0,
          count: 0,
          nextCursor: null,
          events: []
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    render(<ProofLedgerPanel />);

    await waitFor(() => {
      expect(screen.getByTestId('proof-ledger-empty-state')).toBeTruthy();
    });

    expect(screen.getByTestId('proof-ledger-total-events').textContent).toBe('0');
    expect(screen.getByText(/No verified proof events recorded yet/i)).toBeTruthy();
    expect(screen.getByText('sb_ed25519_testkey0001')).toBeTruthy();
    expect(screen.queryByText(/TrustScore/i)).toBeNull();
    expect(screen.queryByText(/InvestScore/i)).toBeNull();
  });

  it('renders verified events with facilitator/provider split, live proof verification, and honest wallet lookup', async () => {
    const sampleEvent = {
      eventId: 'tle_0001_abcd',
      schemaVersion: '1.0',
      eventType: 'delivery_verified',
      outcomeStatus: 'fulfilled',
      roleContext: 'marketplace_listing',
      occurredAt: '2026-12-22T20:00:00.000Z',
      recordedAt: '2026-12-22T20:00:00.000Z',
      buyerWallet: '0x1111111111111111111111111111111111111111',
      providerWallet: '0x2222222222222222222222222222222222222222',
      facilitatorWallet: '0x6a6f526d8686d0c9edefc65252e720bfa5ea5708',
      endpoint: '/api/v1/marketplace/buy',
      listingId: 'lst_alpha',
      listingSlug: 'alpha',
      ticker: 'NVDA',
      amountUsd: 0.15,
      amountAtomic: '150000',
      network: 'eip155:8453',
      asset: 'USDC',
      paymentTxHash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      receiptId: 'rcpt_test_abc',
      payloadHash: 'payload_sha256_abc',
      refundId: null,
      refundTxHash: null,
      payoutId: null,
      payoutTxHash: null,
      deliveryLatencyMs: 310,
      httpStatus: 200,
      failureReason: null,
      prevEventHash: 'genesis',
      eventHash: 'event_hash_abc',
      issuerKeyId: 'sb_ed25519_testkey0001',
      issuerSignature: 'sig_abc'
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input);
      if (url.includes('/api/v1/trust/summary')) {
        return new Response(
          JSON.stringify({
            issuer: 'Stock Bloc',
            algorithm: 'Ed25519',
            activeKeyId: 'sb_ed25519_testkey0001',
            publicKeyUrl: 'https://stockbloc.ai.studio/.well-known/receipts-pubkey.json',
            totalEvents: 1,
            fulfilledDeliveries: 1,
            failedDeliveries: 0,
            refundsIssued: 0,
            payoutsSettled: 0,
            uniqueBuyers: 1,
            uniqueProviders: 1,
            lastEventAt: sampleEvent.occurredAt
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/v1/trust/ledger/tle_0001_abcd')) {
        return new Response(
          JSON.stringify({
            event: sampleEvent,
            verification: {
              verified: true,
              hashValid: true,
              signatureValid: true,
              keyId: 'sb_ed25519_testkey0001',
              expectedEventHash: 'event_hash_abc',
              actualEventHash: 'event_hash_abc',
              publicKeyUrl: 'https://stockbloc.ai.studio/.well-known/receipts-pubkey.json'
            },
            receiptVerifyUrl: 'https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_test_abc'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/v1/trust/entities/')) {
        return new Response(
          JSON.stringify({
            entity: {
              entityId: 'eip155:8453:0x9999999999999999999999999999999999999999',
              walletAddress: '0x9999999999999999999999999999999999999999',
              network: 'eip155:8453',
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
              volumesUsd: { asBuyerFulfilledUsd: 0, asProviderFulfilledUsd: 0, refundedUsd: 0 },
              medianLatencyMs: null,
              firstSeenAt: null,
              lastSeenAt: null,
              lastLedgerEventId: null
            },
            recentEvents: []
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          issuer: 'Stock Bloc',
          algorithm: 'Ed25519',
          keyId: 'sb_ed25519_testkey0001',
          publicKeyUrl: 'https://stockbloc.ai.studio/.well-known/receipts-pubkey.json',
          totalEvents: 1,
          count: 1,
          nextCursor: null,
          events: [sampleEvent]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    render(<ProofLedgerPanel />);

    await waitFor(() => {
      expect(screen.getByText('/api/v1/marketplace/buy')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Verify Proof/i }));
    await waitFor(() => {
      expect(screen.getByTestId('proof-verification-detail')).toBeTruthy();
    });
    expect(screen.getByText(/Ed25519 Signature & SHA-256 Hash Verified/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Wallet address for proof lookup/i), {
      target: { value: '0x9999999999999999999999999999999999999999' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Inspect Wallet/i }));
    await waitFor(() => {
      expect(screen.getByTestId('wallet-proof-summary')).toBeTruthy();
    });
    expect(screen.getByText(/No Verified Evidence Yet/i)).toBeTruthy();
  });
});
