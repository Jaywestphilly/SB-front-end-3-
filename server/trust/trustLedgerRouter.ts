/**
 * Stock Bloc Step 1: Read-Only Trust Evidence Ledger & Entity API Router
 *
 * Mounted at `/api/v1/trust`:
 * - GET /api/v1/trust/summary             — Honest aggregate counts & active Ed25519 keyId
 * - GET /api/v1/trust/ledger              — Paginated, filtered proof events (honest empty array when 0)
 * - GET /api/v1/trust/ledger/:eventId     — Single signed ledger event + live cryptographic verification
 * - GET /api/v1/trust/entities/:wallet    — Wallet-native raw evidence rollup (NO TrustScore, NO synthetic defaults)
 */

import { Router, Request, Response } from 'express';
import {
  TrustEntityRole,
  TrustOutcomeStatus,
  buildReceiptVerifyUrl,
  getTrustEntityProfile,
  getTrustLedgerEvent,
  getTrustLedgerSummaryStats,
  listTrustLedgerEvents,
  parseCanonicalWalletParam,
  verifyTrustLedgerEvent
} from './evidenceLedgerService.js';

const VALID_ROLES = new Set<TrustEntityRole>(['buyer', 'provider', 'facilitator']);
const VALID_OUTCOMES = new Set<TrustOutcomeStatus>(['fulfilled', 'failed', 'refunded', 'payout_settled']);

export function createTrustLedgerRouter(): Router {
  const router = Router();

  // Honest aggregate summary for the Proof Ledger UI & machine discovery
  router.get('/summary', async (_req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const summary = await getTrustLedgerSummaryStats();
      return res.status(200).json(summary);
    } catch (err: any) {
      return res.status(500).json({
        error: 'Failed to load trust ledger summary',
        message: err?.message
      });
    }
  });

  // Paginated, filterable proof ledger feed
  router.get('/ledger', async (req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');

      const rawWallet = typeof req.query.wallet === 'string' ? req.query.wallet.trim() : undefined;
      if (rawWallet && !parseCanonicalWalletParam(rawWallet)) {
        return res.status(400).json({
          error: 'invalid_wallet',
          message: 'wallet must be a valid EVM address (0x...) or CAIP-10 Base address (eip155:8453:0x...).'
        });
      }

      const rawRole = typeof req.query.role === 'string' ? req.query.role.trim().toLowerCase() : undefined;
      if (rawRole && !VALID_ROLES.has(rawRole as TrustEntityRole)) {
        return res.status(400).json({
          error: 'invalid_role',
          message: 'role must be one of: buyer, provider, facilitator.'
        });
      }

      const rawOutcome = typeof req.query.outcome === 'string' ? req.query.outcome.trim().toLowerCase() : undefined;
      if (rawOutcome && !VALID_OUTCOMES.has(rawOutcome as TrustOutcomeStatus)) {
        return res.status(400).json({
          error: 'invalid_outcome',
          message: 'outcome must be one of: fulfilled, failed, refunded, payout_settled.'
        });
      }

      const result = await listTrustLedgerEvents({
        wallet: rawWallet,
        role: rawRole as TrustEntityRole | undefined,
        txHash: typeof req.query.txHash === 'string' ? req.query.txHash.trim() : undefined,
        receiptId: typeof req.query.receiptId === 'string' ? req.query.receiptId.trim() : undefined,
        endpoint: typeof req.query.endpoint === 'string' ? req.query.endpoint.trim() : undefined,
        outcome: rawOutcome as TrustOutcomeStatus | undefined,
        limit: typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 25,
        cursor: typeof req.query.cursor === 'string' ? req.query.cursor.trim() : undefined
      });

      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({
        error: 'Failed to query trust evidence ledger',
        message: err?.message
      });
    }
  });

  // Single signed ledger event with live hash & Ed25519 signature verification
  router.get('/ledger/:eventId', async (req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const eventId = String(req.params.eventId || '').trim();
      if (!eventId) {
        return res.status(400).json({ error: 'Missing eventId' });
      }
      const event = await getTrustLedgerEvent(eventId);
      if (!event) {
        return res.status(404).json({
          error: 'Trust ledger event not found',
          eventId
        });
      }
      const verification = await verifyTrustLedgerEvent(event);
      return res.status(200).json({
        event,
        verification,
        receiptVerifyUrl: buildReceiptVerifyUrl(event.receiptId)
      });
    } catch (err: any) {
      return res.status(500).json({
        error: 'Failed to load trust ledger event',
        message: err?.message
      });
    }
  });

  // Wallet-native raw proof summary (honest zero/empty state — NO TrustScore)
  router.get('/entities/:wallet', async (req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const parsed = parseCanonicalWalletParam(String(req.params.wallet || ''));
      if (!parsed) {
        return res.status(400).json({
          error: 'invalid_wallet',
          message: 'wallet must be a valid EVM address (0x...) or CAIP-10 Base address (eip155:8453:0x...).'
        });
      }
      const limit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 20;
      const profile = await getTrustEntityProfile(parsed.walletAddress, limit);
      return res.status(200).json(profile);
    } catch (err: any) {
      return res.status(500).json({
        error: 'Failed to load trust entity summary',
        message: err?.message
      });
    }
  });

  return router;
}
