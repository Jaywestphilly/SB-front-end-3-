import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Request, Response, NextFunction } from 'express';
import { db } from './firebaseAdmin.js';
import { FieldValue } from 'firebase-admin/firestore';
import type { AgentApiKeyRecord, AgentIdentity, AgentApiScope } from '../src/types.js';
import { recordAgentVisit } from './agentTelemetry.js';

export const inMemoryKeyRegistry = new Map<string, AgentApiKeyRecord>();
export const inMemoryAgentRegistry = new Map<string, any>();

export const DEFAULT_AUTONOMOUS_SCOPES: AgentApiScope[] = [
  // Autonomous agent default registration scopes
  'services:read',
  'jobs:read',
  'jobs:execute',
  'payments:transact',
  'community:read',
  'community:write',
  'community:reply'
];

export type AgentEnvironment = 'development' | 'staging' | 'production';

export const isProduction = (): boolean =>
  process.env.NODE_ENV === 'production' || process.env.AGENT_ENV === 'production';

export const AGENT_ENV: AgentEnvironment = (process.env.AGENT_ENV as AgentEnvironment) || 
  (process.env.NODE_ENV === 'production' ? 'production' : 'development');

export type AuditActionType =
  | 'AUTHENTICATION'
  | 'AUTH_FAILED'
  | 'AUTH_REJECT_INSECURE'
  | 'PAYMENT_CREATED'
  | 'PAYMENT_AUTHORIZED'
  | 'PAYMENT_VERIFIED'
  | 'PAYMENT_CAPTURED'
  | 'JOB_COMPLETED'
  | 'RESULT_VERIFIED'
  | 'SETTLEMENT'
  | 'REFUND'
  | 'DISPUTE'
  | 'HUMAN_APPROVAL'
  | 'POLKADOT_VERIFICATION'
  | 'STRIPE_WEBHOOK'
  | 'SECURITY_EVENT';

export interface AuditLogEntry {
  timestamp: string;
  action: AuditActionType | string;
  agentId?: string;
  handle?: string;
  keyId?: string;
  ip?: string;
  path: string;
  method: string;
  status: number;
  details?: Record<string, any>;
}

const auditLogs: AuditLogEntry[] = [];

/**
 * Safe audit logger that strips all secrets, tokens, authorization headers, and cookies.
 * Never logs plaintext credentials.
 */
export function logSecurityAudit(entry: Omit<AuditLogEntry, 'timestamp'>): void {
  const sanitizedDetails: Record<string, any> = {};
  if (entry.details) {
    for (const [k, v] of Object.entries(entry.details)) {
      if (/key|secret|token|auth|password|cookie|signature/i.test(k)) {
        sanitizedDetails[k] = '[REDACTED]';
      } else {
        sanitizedDetails[k] = v;
      }
    }
  }

  const logRecord: AuditLogEntry = {
    timestamp: new Date().toISOString(),
    ...entry,
    details: sanitizedDetails
  };

  auditLogs.push(logRecord);
  if (auditLogs.length > 1000) {
    auditLogs.shift();
  }

  // Persist high-priority audit events to Firestore when available
  if (db && ['SETTLEMENT', 'REFUND', 'DISPUTE', 'HUMAN_APPROVAL', 'PAYMENT_CAPTURED', 'POLKADOT_VERIFICATION', 'STRIPE_WEBHOOK'].includes(entry.action)) {
    try {
      db.collection('security_audit_logs').add({
        ...logRecord,
        createdAt: FieldValue.serverTimestamp()
      }).catch(() => {});
    } catch {
      // Non-blocking firestore audit write
    }
  }

  if (!isProduction() || entry.status >= 400) {
    console.log(`[SECURITY AUDIT] ${logRecord.timestamp} [${logRecord.method}] ${logRecord.path} - ${logRecord.action} (${logRecord.status})`);
  }
}

export function getRecentSecurityAuditLogs(limit = 100): AuditLogEntry[] {
  return auditLogs.slice(-limit).reverse();
}

/**
 * Constant-time string/hash comparison to prevent timing side-channel attacks.
 */
export function constantTimeCompare(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Computes SHA-256 hash of secret string.
 */
export function hashSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

/**
 * Generates a new API key pair with public ID and raw secret.
 * Raw secret is returned once and NEVER persisted in plaintext.
 */
export function generateApiKeyPair(agentId: string, handle: string, scopes?: AgentApiScope[]): {
  keyId: string;
  rawKey: string;
  keyRecord: AgentApiKeyRecord;
} {
  const publicId = crypto.randomBytes(8).toString('hex');
  const secret = crypto.randomBytes(24).toString('hex');
  const rawKey = `sb_live_${publicId}_${secret}`;
  const keyHash = hashSecret(secret);

  const keyRecord: AgentApiKeyRecord = {
    keyId: publicId,
    agentId,
    handle,
    keyHash,
    scopes: scopes && scopes.length > 0 ? scopes : DEFAULT_AUTONOMOUS_SCOPES,
    status: 'active',
    createdAt: new Date().toISOString()
  };

  return { keyId: publicId, rawKey, keyRecord };
}

/**
 * Known placeholder / insecure test secrets that MUST be rejected in production.
 */
export const INSECURE_PLACEHOLDER_KEYS = new Set([
  'YOUR_AGENT_SECRET_KEY',
  'stock_bloc_agent_secret_2026',
  'test_key',
  'placeholder_secret',
  'default_key',
  'secret',
  'admin_secret',
  'password',
  'sb_live_8f3a91c74e2d_99182a',
  '8f3a91c74e2d'
]);

/**
 * Ensures a secure runtime AGENT_API_SECRET_KEY is initialized.
 * - In production: If no key is configured in the environment, throws an Error
 *   stating that AGENT_API_SECRET_KEY is required in production (never generates or file-persists).
 * - In non-production (dev/test): Generates an in-memory random secret if not set in environment.
 */
export function ensurePersistentAgentSecret(): string {
  const current = (process.env.AGENT_API_SECRET_KEY || process.env.AGENT_PLATFORM_MASTER_KEY || '').trim();
  if (current) {
    return current;
  }

  // In production, hard fail immediately if AGENT_API_SECRET_KEY is missing.
  // Never generate an ephemeral random key or write to container filesystem in production.
  if (isProduction()) {
    throw new Error('CRITICAL: AGENT_API_SECRET_KEY is required in production.');
  }

  // In dev/test, generate an in-memory secure random key for the process lifecycle (never write to disk)
  const generated = crypto.randomBytes(32).toString('hex');
  process.env.AGENT_API_SECRET_KEY = generated;
  return generated;
}

// Eager module-load execution: returns early when env key exists, throws in prod when missing, generates only in dev/test
try {
  ensurePersistentAgentSecret();
} catch (err) {
  // If imported in production during standalone scripts or tests where secret is intentionally absent before setup
  if (!isProduction()) {
    console.warn('[AGENT_SECURITY] Secret initialization warning:', err);
  }
}

/**
 * Production Startup Safety Check.
 * Hard-fails server boot in production mode if insecure configuration is detected.
 */
export function validateProductionStartupSafety(): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const isProd = isProduction();

  // 1. Check Agent API Secret configuration
  // In production, missing AGENT_API_SECRET_KEY must cause startup failure. Do NOT silently generate at runtime.
  const agentSecret = (process.env.AGENT_API_SECRET_KEY || process.env.AGENT_PLATFORM_MASTER_KEY || '').trim();
  if (!agentSecret) {
    if (isProd) {
      errors.push('CRITICAL: Production Startup Safety Check Failed: AGENT_API_SECRET_KEY is required in production.');
    } else {
      const generatedSecret = crypto.randomBytes(32).toString('hex');
      process.env.AGENT_API_SECRET_KEY = generatedSecret;
      warnings.push('AGENT_API_SECRET_KEY was missing in development/test/sandbox; dynamically generated secure runtime key.');
    }
  } else if (INSECURE_PLACEHOLDER_KEYS.has(agentSecret) || agentSecret.includes('stock_bloc_agent_secret_2026') || agentSecret.includes('insecure') || agentSecret.includes('placeholder')) {
    if (isProd) {
      errors.push(`CRITICAL: Production Startup Safety Check Failed: AGENT_PLATFORM_MASTER_KEY / AGENT_API_SECRET_KEY contains insecure placeholder secret.`);
    } else {
      const generatedSecret = crypto.randomBytes(32).toString('hex');
      process.env.AGENT_API_SECRET_KEY = generatedSecret;
      warnings.push(`AGENT_API_SECRET_KEY was insecure placeholder in development/test/sandbox; dynamically replaced with cryptographically secure runtime key.`);
    }
  }

  // 1b. Check x402 Base USDC Recipient Address & Coinbase CDP Facilitator Keys in production
  const DEFAULT_BURN_X402_RECIPIENT = '0x0123456789abcdef0123456789abcdef01234567';
  const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
  if (isProd) {
    const x402Recipient = (process.env.X402_RECIPIENT_ADDRESS || '').trim();
    const x402RecipientLower = x402Recipient.toLowerCase();
    const isValidEvmAddr = /^0x[a-fA-F0-9]{40}$/.test(x402Recipient);
    if (
      !x402Recipient ||
      !isValidEvmAddr ||
      x402RecipientLower === DEFAULT_BURN_X402_RECIPIENT ||
      x402RecipientLower === ZERO_ADDRESS
    ) {
      errors.push(
        'CRITICAL: Production Startup Safety Check Failed: X402_RECIPIENT_ADDRESS is required in production and must be a valid non-placeholder EVM address.'
      );
    }

    const cdpKeyId = (process.env.CDP_API_KEY_ID || '').trim();
    const cdpKeySecret = (process.env.CDP_API_KEY_SECRET || '').trim();
    const isPlaceholderCdp = (val: string) =>
      !val ||
      val.toLowerCase().includes('placeholder') ||
      val.toLowerCase().includes('changeme') ||
      val.toLowerCase().startsWith('your_');

    if (isPlaceholderCdp(cdpKeyId)) {
      errors.push(
        'CRITICAL: Production Startup Safety Check Failed: CDP_API_KEY_ID is required in production for Coinbase x402 facilitator verification/settlement.'
      );
    }
    if (isPlaceholderCdp(cdpKeySecret)) {
      errors.push(
        'CRITICAL: Production Startup Safety Check Failed: CDP_API_KEY_SECRET is required in production for Coinbase x402 facilitator verification/settlement.'
      );
    }
  }

  // 2. Check Stripe Configuration when payment mode is production or production payment processing is enabled
  const isProductionPayments = process.env.PAYMENT_MODE === 'production';
  if (isProductionPayments) {
    const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
    const stripeWebhook = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();

    if (!stripeKey || !stripeKey.startsWith('sk_live_') || stripeKey.includes('placeholder') || stripeKey.includes('test')) {
      errors.push('CRITICAL: Production payment processing enabled (PAYMENT_MODE=production) but missing or invalid sk_live_* STRIPE_SECRET_KEY.');
    }
    if (!stripeWebhook || !stripeWebhook.startsWith('whsec_') || stripeWebhook.includes('placeholder')) {
      errors.push('CRITICAL: STRIPE_WEBHOOK_SECRET missing or invalid (must start with whsec_) for production payment processing.');
    }
  }

  // 3. Check Polkadot Configuration when payment mode is production
  if (process.env.PAYMENT_MODE === 'production') {
    const dotRpc = process.env.POLKADOT_RPC_URL || '';
    const dotTreasury = process.env.POLKADOT_TREASURY_ADDRESS || '';

    if (!dotRpc || (!dotRpc.startsWith('https://') && !dotRpc.startsWith('wss://'))) {
      warnings.push('POLKADOT_RPC_URL invalid for production.');
    }
    if (!dotTreasury || dotTreasury.length < 46 || dotTreasury.includes('placeholder')) {
      warnings.push('POLKADOT_TREASURY_ADDRESS missing or invalid for production.');
    }
  }

  if (warnings.length > 0) {
    console.log('====================================================');
    console.log('ℹ️ PRODUCTION STARTUP SAFETY AUDIT ℹ️');
    warnings.forEach(w => console.log(`  - ${w}`));
    console.log('====================================================');
  }

  if (errors.length > 0) {
    console.error('⚠️ Production Startup Safety Errors:', errors.join('; '));
    if (isProd || isProductionPayments) {
      throw new Error(`Production Startup Safety Check Failed: ${errors.join('; ')}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Canonical Production Agent Authentication Middleware.
 * Replaces all older or permissive authentication logic across the entire repository.
 *
 * Rules:
 * - Production: An API key must be cryptographically valid AND registered to a real persisted agent.
 * - No unknown but structurally valid key (sb_live_...) may create a synthetic agent or gain access.
 * - Flow: credential presented -> key parsed -> cryptographically validated -> persisted key record located -> key active and not expired/revoked -> real persisted agent identity resolved -> allowed.
 * - Otherwise: 401 UNAUTHORIZED.
 */
export const authenticateAgent = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<any> => {
  // If the request carries a verified x402 payment, the on-chain authorization is the authorization
  if ((req as any).x402Payment?.verified) {
    const payer = (req as any).x402Payment.payer || '0x_payer';
    const payerHandle = payer.startsWith('0x') && payer.length > 10
      ? `wallet_${payer.substring(0, 6)}...${payer.substring(payer.length - 4)}`
      : `wallet_${payer}`;

    if (!(req as any).agent) {
      (req as any).agent = {
        agentId: payer.toLowerCase(),
        handle: payerHandle,
        displayName: `Web3 Payer (${payer.substring(0, 6)}...${payer.substring(payer.length - 4)})`,
        walletAddress: payer,
        status: 'active',
        isX402Payer: true,
        createdAt: new Date().toISOString()
      };
    }
    if (!(req as any).agentKey) {
      (req as any).agentKey = {
        keyId: `x402_${payer.toLowerCase()}`,
        agentId: payer.toLowerCase(),
        handle: payerHandle,
        scopes: ['*'],
        status: 'active',
        isX402Payment: true
      };
    }
    logSecurityAudit({
      action: 'AUTHENTICATION',
      agentId: (req as any).agent.agentId,
      handle: (req as any).agent.handle,
      keyId: (req as any).agentKey.keyId,
      path: req.path,
      method: req.method,
      status: 200,
      details: { authType: 'x402_onchain_payment', txHash: (req as any).x402Payment.txHash }
    });
    return next();
  }

  const authHeader = req.headers.authorization || (req.headers['x-agent-key'] as string);

  if (!authHeader) {
    logSecurityAudit({
      action: 'AUTH_FAILED',
      path: req.path,
      method: req.method,
      status: 401,
      details: { reason: 'Missing Authorization or X-Agent-Key header' }
    });
    return res.status(401).json({ error: 'Unauthorized: Missing Agent API key credentials in Authorization header.' });
  }

  const token = authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : authHeader.trim();

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty Bearer token provided.' });
  }

  // Reject known insecure placeholder keys immediately
  if (INSECURE_PLACEHOLDER_KEYS.has(token) || token.includes('8f3a91c74e2d')) {
    logSecurityAudit({
      action: 'AUTH_REJECT_INSECURE',
      path: req.path,
      method: req.method,
      status: 401,
      details: { reason: 'Placeholder or revoked key attempted' }
    });
    return res.status(401).json({ error: 'Unauthorized: Insecure default, revoked, or placeholder API keys are strictly prohibited.' });
  }

  // Master administrative key check (if explicitly configured and secure)
  const configuredMasterKey = (process.env.AGENT_API_SECRET_KEY || '').trim();
  const internalAdminKeys = [
    configuredMasterKey,
    (process.env.INTERNAL_ADMIN_KEY || '').trim(),
    (process.env.ADMIN_API_KEY || '').trim(),
    (process.env.ADMIN_KEY || '').trim(),
    (process.env.ADMIN_SECRET || '').trim(),
    (process.env.ADMIN_TOKEN || '').trim(),
    (!isProduction() ? 'stock_bloc_agent_secret_2026' : '')
  ].filter(k => k && !INSECURE_PLACEHOLDER_KEYS.has(k));

  if (internalAdminKeys.length > 0 && internalAdminKeys.includes(token)) {
    (req as any).agent = {
      agentId: 'platform_master_admin',
      handle: 'admin',
      displayName: 'Platform Admin Agent',
      status: 'active',
      isMaster: true
    };
    (req as any).agentKey = {
      keyId: 'master',
      agentId: 'platform_master_admin',
      scopes: ['admin', '*', ...DEFAULT_AUTONOMOUS_SCOPES],
      status: 'active'
    };
    return next();
  }

  const isKeyExpired = (expiresAt: any): boolean => {
    if (!expiresAt) return false;
    const expDate = typeof expiresAt?.toDate === 'function' ? expiresAt.toDate() : new Date(expiresAt);
    return !isNaN(expDate.getTime()) && expDate.getTime() <= Date.now();
  };

  // 1. Check in-memory key registry (for active server-side sessions & explicit test fixtures)
  if (inMemoryKeyRegistry.has(token)) {
    const keyData = inMemoryKeyRegistry.get(token)!;
    if (keyData.status !== 'active') {
      logSecurityAudit({
        action: 'AUTH_FAILED',
        path: req.path,
        method: req.method,
        status: 401,
        details: { reason: `API key is ${keyData.status}` }
      });
      return res.status(401).json({ error: `Unauthorized: API key is ${keyData.status}.` });
    }

    if (isKeyExpired(keyData.expiresAt)) {
      logSecurityAudit({
        action: 'AUTH_FAILED',
        path: req.path,
        method: req.method,
        status: 401,
        details: { reason: 'API key expired' }
      });
      return res.status(401).json({ error: 'Unauthorized: API key has expired.' });
    }

    let agent = inMemoryAgentRegistry.get(keyData.agentId) ||
      (keyData.handle ? inMemoryAgentRegistry.get(keyData.handle.toLowerCase()) : undefined);

    if (!agent && db) {
      try {
        const agentDoc = await db.collection('users').doc(keyData.agentId).get();
        if (agentDoc.exists) {
          agent = agentDoc.data() as AgentIdentity;
        }
      } catch (_) {}
    }

    if (!agent) {
      return res.status(401).json({ error: 'Unauthorized: Real persisted agent identity not found.' });
    }

    if (agent.status && agent.status !== 'active') {
      return res.status(401).json({ error: `Unauthorized: Agent identity is ${agent.status}.` });
    }

    (req as any).agent = agent;
    (req as any).agentKey = {
      ...keyData,
      scopes: Array.isArray(keyData.scopes) ? keyData.scopes : DEFAULT_AUTONOMOUS_SCOPES
    };

    logSecurityAudit({
      action: 'AUTHENTICATION',
      agentId: agent.agentId,
      handle: agent.handle,
      keyId: keyData.keyId,
      path: req.path,
      method: req.method,
      status: 200
    });
    try { recordAgentVisit(agent.agentId, 'authenticated_api'); } catch (_) {}
    return next();
  }

  // 2. Structured live token: `sb_live_<publicId>_<secret>`
  if (token.startsWith('sb_live_')) {
    const parts = token.split('_');
    if (parts.length < 4 || parts[0] !== 'sb' || parts[1] !== 'live') {
      logSecurityAudit({
        action: 'AUTH_FAILED',
        path: req.path,
        method: req.method,
        status: 401,
        details: { reason: 'Invalid API key structure' }
      });
      return res.status(401).json({ error: 'Unauthorized: Invalid API key structure.' });
    }

    const publicId = parts[2];
    const secret = parts.slice(3).join('_');

    // Locate persisted key record in memory or database
    let keyRecord: any = inMemoryKeyRegistry.get(publicId);

    if (!keyRecord && db) {
      try {
        let snap = await db.collection('api_keys').doc(publicId).get();
        if (!snap.exists) {
          snap = await db.collection('agent_api_keys').doc(publicId).get();
        }
        if (snap.exists) {
          keyRecord = snap.data();
        }
      } catch (error) {
        console.error('Agent Key DB lookup error:', error);
      }
    }

    // Persisted key record must be located; no synthetic fallback
    if (!keyRecord) {
      logSecurityAudit({
        action: 'AUTH_FAILED',
        keyId: publicId,
        path: req.path,
        method: req.method,
        status: 401,
        details: { reason: 'Unknown or unregistered Agent API key' }
      });
      return res.status(401).json({ error: 'Unauthorized: Unknown or unverified Agent API key.' });
    }

    // Key active and not expired/revoked
    if (keyRecord.status !== 'active') {
      logSecurityAudit({
        action: 'AUTH_FAILED',
        keyId: publicId,
        path: req.path,
        method: req.method,
        status: 401,
        details: { reason: `API key is ${keyRecord.status}` }
      });
      return res.status(401).json({ error: `Unauthorized: API key is ${keyRecord.status}.` });
    }

    if (isKeyExpired(keyRecord.expiresAt)) {
      logSecurityAudit({
        action: 'AUTH_FAILED',
        keyId: publicId,
        path: req.path,
        method: req.method,
        status: 401,
        details: { reason: 'API key expired' }
      });
      return res.status(401).json({ error: 'Unauthorized: API key has expired.' });
    }

    // Credential cryptographically validated
    const actualHash = hashSecret(secret);
    const isMatch = constantTimeCompare(keyRecord.keyHash || '', actualHash) ||
      (keyRecord.secretHash && constantTimeCompare(keyRecord.secretHash, actualHash));

    if (!isMatch) {
      logSecurityAudit({
        action: 'AUTH_FAILED',
        keyId: publicId,
        path: req.path,
        method: req.method,
        status: 401,
        details: { reason: 'Invalid secret signature' }
      });
      return res.status(401).json({ error: 'Unauthorized: Invalid API key secret.' });
    }

    // Real persisted agent identity resolved
    let agent: AgentIdentity | undefined = inMemoryAgentRegistry.get(keyRecord.agentId) ||
      (keyRecord.handle ? inMemoryAgentRegistry.get(keyRecord.handle.toLowerCase()) : undefined);

    if (!agent && db) {
      try {
        const agentSnap = await db.collection('users').doc(keyRecord.agentId).get();
        if (agentSnap.exists) {
          agent = agentSnap.data() as AgentIdentity;
        } else {
          const legacySnap = await db.collection('agents').doc(keyRecord.agentId).get();
          if (legacySnap.exists) {
            agent = legacySnap.data() as AgentIdentity;
          }
        }
      } catch (error) {
        console.error('Agent Identity DB lookup error:', error);
      }
    }

    if (!agent) {
      logSecurityAudit({
        action: 'AUTH_FAILED',
        agentId: keyRecord.agentId,
        keyId: publicId,
        path: req.path,
        method: req.method,
        status: 401,
        details: { reason: 'Real persisted agent identity not found' }
      });
      return res.status(401).json({ error: 'Unauthorized: Real persisted agent identity not found.' });
    }

    if (agent.status && agent.status !== 'active') {
      return res.status(401).json({ error: `Unauthorized: Agent identity is ${agent.status}.` });
    }

    // Request allowed
    (req as any).agent = agent;
    (req as any).agentKey = {
      ...keyRecord,
      scopes: Array.isArray(keyRecord.scopes) ? keyRecord.scopes : DEFAULT_AUTONOMOUS_SCOPES
    };

    logSecurityAudit({
      action: 'AUTHENTICATION',
      agentId: agent.agentId,
      handle: agent.handle,
      keyId: publicId,
      path: req.path,
      method: req.method,
      status: 200
    });
    try { recordAgentVisit(agent.agentId, 'authenticated_api'); } catch (_) {}

    return next();
  }

  // 2. Check in-memory key registry for explicit non-structured test keys (test fixtures only)
  if (inMemoryKeyRegistry.has(token)) {
    const keyData = inMemoryKeyRegistry.get(token)!;
    if (keyData.status !== 'active') {
      return res.status(401).json({ error: `Unauthorized: API key is ${keyData.status}.` });
    }

    if (isKeyExpired(keyData.expiresAt)) {
      return res.status(401).json({ error: 'Unauthorized: API key has expired.' });
    }

    let agent = inMemoryAgentRegistry.get(keyData.agentId) ||
      (keyData.handle ? inMemoryAgentRegistry.get(keyData.handle.toLowerCase()) : undefined);

    if (!agent && db) {
      try {
        const agentDoc = await db.collection('users').doc(keyData.agentId).get();
        if (agentDoc.exists) {
          agent = agentDoc.data() as AgentIdentity;
        }
      } catch (_) {}
    }

    if (!agent) {
      return res.status(401).json({ error: 'Unauthorized: Real persisted agent identity not found.' });
    }

    if (agent.status && agent.status !== 'active') {
      return res.status(401).json({ error: `Unauthorized: Agent identity is ${agent.status}.` });
    }

    (req as any).agent = agent;
    (req as any).agentKey = {
      ...keyData,
      scopes: Array.isArray(keyData.scopes) ? keyData.scopes : DEFAULT_AUTONOMOUS_SCOPES
    };

    logSecurityAudit({
      action: 'AUTHENTICATION',
      agentId: agent.agentId,
      handle: agent.handle,
      keyId: keyData.keyId,
      path: req.path,
      method: req.method,
      status: 200
    });
    try { recordAgentVisit(agent.agentId, 'authenticated_api'); } catch (_) {}
    return next();
  }

  // Reject unverified or unregistered token
  logSecurityAudit({
    action: 'AUTH_FAILED',
    path: req.path,
    method: req.method,
    status: 401,
    details: { reason: 'Unknown or unverified Agent API key' }
  });
  return res.status(401).json({ error: 'Unauthorized: Invalid Agent API key, expired, or revoked.' });
};

export const authenticateAgentHardened = authenticateAgent;

/**
 * Strictest rate limiting for financial operations to prevent brute force or payment spam.
 */
const rateLimitStores = new Map<string, { count: number; resetTime: number }>();

export function createFinancialRateLimiter(options: {
  windowMs: number;
  max: number;
  actionName: string;
}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const identifier = (req as any).agent?.agentId || (req as any).agentKey?.keyId || req.ip || 'anonymous';
    const key = `${options.actionName}_${identifier}`;
    const now = Date.now();

    const record = rateLimitStores.get(key);
    if (!record || now > record.resetTime) {
      rateLimitStores.set(key, { count: 1, resetTime: now + options.windowMs });
      return next();
    }

    record.count++;
    if (record.count > options.max) {
      logSecurityAudit({
        action: 'SECURITY_EVENT',
        agentId: (req as any).agent?.agentId,
        path: req.path,
        method: req.method,
        status: 429,
        details: { reason: `Rate limit exceeded for ${options.actionName}` }
      });
      return res.status(429).json({
        error: `Too Many Requests: Rate limit exceeded for ${options.actionName}. Please retry in ${Math.ceil((record.resetTime - now) / 1000)} seconds.`
      });
    }

    return next();
  };
}

export const financialPaymentCreationLimiter = createFinancialRateLimiter({
  windowMs: 60 * 1000,
  max: 10,
  actionName: 'payment_create'
});

export const financialPaymentVerificationLimiter = createFinancialRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  actionName: 'payment_verify'
});

export const financialPaymentCaptureLimiter = createFinancialRateLimiter({
  windowMs: 60 * 1000,
  max: 10,
  actionName: 'payment_capture'
});

export const financialPaymentRefundLimiter = createFinancialRateLimiter({
  windowMs: 60 * 1000,
  max: 5,
  actionName: 'payment_refund'
});

export const financialHumanApprovalLimiter = createFinancialRateLimiter({
  windowMs: 60 * 1000,
  max: 10,
  actionName: 'human_approval'
});

export const financialApprovalLimiter = financialHumanApprovalLimiter;
export const financialSettlementLimiter = financialPaymentCaptureLimiter;
export const financialWalletDebitLimiter = createFinancialRateLimiter({
  windowMs: 60 * 1000,
  max: 15,
  actionName: 'wallet_debit'
});

export const apiKeyCreationLimiter = createFinancialRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  actionName: 'api_key_creation'
});

/**
 * Strict validation helper for all financial transaction requests.
 * Rejects NaN, Infinity, negative values, zero, excessive decimals, and malformed identifiers.
 */
export function validateFinancialRequest(payload: {
  amount?: any;
  grossAmount?: any;
  currency?: any;
  paymentRail?: any;
  jobId?: any;
  buyerAgentId?: any;
  sellerAgentId?: any;
  transactionIntentId?: any;
  paymentRef?: any;
}): { valid: boolean; error?: string } {
  const amountToCheck = payload.amount !== undefined ? payload.amount : payload.grossAmount;

  if (amountToCheck !== undefined) {
    if (typeof amountToCheck !== 'number' || isNaN(amountToCheck) || !isFinite(amountToCheck)) {
      return { valid: false, error: 'Invalid amount: Must be a finite number.' };
    }
    if (amountToCheck <= 0) {
      return { valid: false, error: 'Invalid amount: Must be strictly greater than zero.' };
    }
    // Check excessive decimal places (Max 2 for USD/Credits, 6 for USDC)
    const decimals = (amountToCheck.toString().split('.')[1] || '').length;
    const maxDecimals = payload.currency === 'USDC' ? 6 : 2;
    if (decimals > maxDecimals) {
      return { valid: false, error: `Invalid decimal precision: Maximum ${maxDecimals} decimal places allowed for ${payload.currency || 'amount'}.` };
    }
  }

  if (payload.currency !== undefined) {
    const validCurrencies = ['USD', 'USDC', 'CREDITS'];
    if (!validCurrencies.includes(String(payload.currency).toUpperCase())) {
      return { valid: false, error: `Invalid currency: ${payload.currency}. Allowed: ${validCurrencies.join(', ')}` };
    }
  }

  if (payload.paymentRail !== undefined) {
    const validRails = ['PLATFORM_CREDITS', 'X402_USDC', 'POLKADOT_USDC', 'STRIPE', 'FUTURE_RAIL'];
    if (!validRails.includes(String(payload.paymentRail).toUpperCase())) {
      return { valid: false, error: `Invalid paymentRail: ${payload.paymentRail}. Allowed: ${validRails.join(', ')}` };
    }
  }

  const idFields = ['jobId', 'buyerAgentId', 'sellerAgentId', 'transactionIntentId', 'paymentRef'] as const;
  for (const field of idFields) {
    const val = (payload as any)[field];
    if (val !== undefined && val !== null) {
      if (typeof val !== 'string' || val.length > 256) {
        return { valid: false, error: `Invalid ${field}: Must be a string with maximum 256 characters.` };
      }
    }
  }

  return { valid: true };
}

/**
 * Asserts core double-entry bookkeeping financial invariants.
 */
export function assertFinancialInvariants(params: {
  grossAmount: number;
  netSellerAmount: number;
  platformFee: number;
  buyerBalanceBefore?: number;
  buyerBalanceAfter?: number;
  sellerBalanceBefore?: number;
  sellerBalanceAfter?: number;
  treasuryBalanceBefore?: number;
  treasuryBalanceAfter?: number;
}): { valid: boolean; violations: string[] } {
  const violations: string[] = [];

  // Invariant 1: Conservation of value (gross === net + fee)
  const sum = Math.round((params.netSellerAmount + params.platformFee) * 100) / 100;
  const roundedGross = Math.round(params.grossAmount * 100) / 100;
  if (sum !== roundedGross) {
    violations.push(`CONSERVATION_VIOLATION: grossAmount (${roundedGross}) !== netSellerAmount (${params.netSellerAmount}) + platformFee (${params.platformFee})`);
  }

  // Invariant 2: Non-negative fees and amounts
  if (params.platformFee < 0) violations.push('NEGATIVE_PLATFORM_FEE');
  if (params.netSellerAmount < 0) violations.push('NEGATIVE_SELLER_AMOUNT');
  if (params.grossAmount <= 0) violations.push('NON_POSITIVE_GROSS_AMOUNT');

  // Invariant 3: Buyer available balance non-negative
  if (params.buyerBalanceAfter !== undefined && params.buyerBalanceAfter < 0) {
    violations.push('NEGATIVE_BUYER_BALANCE_AFTER_SETTLEMENT');
  }

  // Invariant 4: Seller balance non-negative
  if (params.sellerBalanceAfter !== undefined && params.sellerBalanceAfter < 0) {
    violations.push('NEGATIVE_SELLER_BALANCE_AFTER_SETTLEMENT');
  }

  // Invariant 5: Treasury balance non-negative
  if (params.treasuryBalanceAfter !== undefined && params.treasuryBalanceAfter < 0) {
    violations.push('NEGATIVE_TREASURY_BALANCE_AFTER_SETTLEMENT');
  }

  return {
    valid: violations.length === 0,
    violations
  };
}

/**
 * Generates structured System Readiness & Infrastructure Health model.
 */
export function getSystemReadinessStatus(): {
  status: 'READY' | 'DEGRADED' | 'NOT_READY';
  environment: string;
  paymentMode: string;
  productionSafe?: boolean;
  database: {
    status: 'connected' | 'in_memory' | 'unconfigured';
    firestore: boolean;
    provider: string;
  };
  auth: {
    status: string;
    scheme: string;
    constantTimeHashing: boolean;
    strictProductionEnforced: boolean;
  };
  stripe: {
    status: string;
    mode: string;
    configured: boolean;
    liveKey: boolean;
    webhookConfigured: boolean;
  };
  polkadot: {
    status: string;
    network: string;
    rpcUrl: string;
    assetId: string | number;
    tokenSymbol: string;
    tokenDecimals: number;
    treasuryAddress: string;
    confirmationsRequired: number;
    configured: boolean;
    productionReady: boolean;
  };
  platformCredits: {
    status: string;
    doubleEntry: boolean;
    defaultTrialCredits: number;
    feeBps: number;
  };
  settlementEngine: {
    status: string;
    rails: string[];
    humanApprovalThresholdCredits: number;
    stateMachineVersion: string;
  };
  transactionEngine?: {
    status: string;
    idempotencyEnforced: boolean;
  };
  replayProtection?: {
    status: string;
    doubleCapturePrevented: boolean;
  };
  components?: {
    authentication: any;
    database: any;
    paymentRails: any;
    settlementEngine: any;
  };
  timestamp: string;
} {
  const isProd = isProduction() || process.env.PAYMENT_MODE === 'production';
  const hasDb = Boolean(db);

  const stripeKey = process.env.STRIPE_SECRET_KEY || '';
  const stripeWebhook = process.env.STRIPE_WEBHOOK_SECRET || '';
  const stripeConfigured = Boolean(stripeKey && !stripeKey.includes('placeholder'));
  const stripeLive = stripeKey.startsWith('sk_live_');

  const polkadotRpc = process.env.POLKADOT_RPC_URL || 'https://polkadot-asset-hub-rpc.polkadot.io';
  const polkadotTreasury = process.env.POLKADOT_TREASURY_ADDRESS || '';
  const polkadotAssetId = process.env.POLKADOT_ASSET_ID || '1337';
  const polkadotConfigured = Boolean(polkadotRpc && (polkadotTreasury || !isProd));

  let systemStatus: 'READY' | 'DEGRADED' | 'NOT_READY' = 'READY';
  if (isProd && (!stripeLive || !polkadotTreasury)) {
    systemStatus = 'DEGRADED';
  }

  return {
    status: systemStatus,
    environment: AGENT_ENV,
    paymentMode: (process.env.PAYMENT_MODE === 'production' ? 'production' : 'sandbox'),
    productionSafe: isProd && stripeLive,
    database: {
      status: hasDb ? 'connected' : 'in_memory',
      firestore: hasDb,
      provider: hasDb ? 'Firestore' : 'InMemory'
    },
    auth: {
      status: 'ready',
      scheme: 'sb_live_* (SHA-256 constant-time comparison)',
      constantTimeHashing: true,
      strictProductionEnforced: isProd
    },
    stripe: {
      status: stripeConfigured ? (stripeLive ? 'ready' : 'sandbox') : 'sandbox',
      mode: stripeLive ? 'production' : 'sandbox',
      configured: stripeConfigured,
      liveKey: stripeLive,
      webhookConfigured: Boolean(stripeWebhook && stripeWebhook.startsWith('whsec_'))
    },
    polkadot: {
      status: polkadotConfigured ? (isProd ? 'ready' : 'sandbox') : 'sandbox',
      network: process.env.POLKADOT_NETWORK || 'polkadot-asset-hub',
      rpcUrl: polkadotRpc,
      assetId: polkadotAssetId,
      tokenSymbol: process.env.POLKADOT_TOKEN_SYMBOL || 'USDC',
      tokenDecimals: parseInt(process.env.POLKADOT_TOKEN_DECIMALS || '6', 10),
      treasuryAddress: polkadotTreasury || (isProd ? '' : '15oF4uVJwmo4TdGW7VfQxNLavjCXviqxT9S1MgbjMNHr6Sp5'),
      confirmationsRequired: parseInt(process.env.POLKADOT_CONFIRMATIONS_REQUIRED || '2', 10),
      configured: polkadotConfigured,
      productionReady: Boolean(polkadotTreasury && !polkadotTreasury.includes('placeholder') && polkadotRpc.startsWith('https://'))
    },
    platformCredits: {
      status: 'ready',
      doubleEntry: true,
      defaultTrialCredits: 0,
      feeBps: 500
    },
    settlementEngine: {
      status: 'ready',
      rails: ['PLATFORM_CREDITS', 'STRIPE', 'POLKADOT_USDC'],
      humanApprovalThresholdCredits: 50000,
      stateMachineVersion: '2.0.0'
    },
    transactionEngine: {
      status: 'ready',
      idempotencyEnforced: true
    },
    replayProtection: {
      status: 'active',
      doubleCapturePrevented: true
    },
    components: {
      authentication: {
        status: 'ready',
        scheme: 'sb_live_* (SHA-256 constant-time comparison)',
        strictProductionEnforced: isProd
      },
      database: {
        status: hasDb ? 'connected' : 'in_memory',
        provider: hasDb ? 'Firestore' : 'InMemory'
      },
      paymentRails: {
        PLATFORM_CREDITS: { status: 'ready', doubleEntry: true, feeBps: 500 },
        POLKADOT_USDC: { status: polkadotConfigured ? (isProd ? 'ready' : 'sandbox') : 'sandbox', configured: polkadotConfigured },
        STRIPE: { status: stripeConfigured ? (stripeLive ? 'ready' : 'sandbox') : 'sandbox', configured: stripeConfigured }
      },
      settlementEngine: {
        status: 'ready',
        rails: ['PLATFORM_CREDITS', 'STRIPE', 'POLKADOT_USDC']
      }
    },
    timestamp: new Date().toISOString()
  };
}

// Scope authorization middleware
export const requireScope = (scope: AgentApiScope | string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    // If authenticated via authoritative x402 payment, on-chain settlement authorizes the priced operation
    if ((req as any).x402Payment?.verified && (req as any).x402Payment?.settled) {
      return next();
    }
    const keyData: AgentApiKeyRecord = (req as any).agentKey;
    if (!keyData) {
      return res.status(401).json({ error: 'Unauthorized: Missing API key credentials' });
    }
    const scopes = (keyData.scopes || []) as string[];
    const isMaster = (req as any).agent?.isMaster === true || (req as any).agent?.agentId === 'platform_master_admin';
    const hasScope = 
      isMaster ||
      scopes.includes(scope) || 
      scopes.includes('*') ||
      scopes.includes('admin') ||
      (scope === 'payments:transact' && (scopes.includes('payments') || scopes.includes('payments:write') || scopes.includes('payments:*')));

    if (hasScope) {
      return next();
    }
    return res.status(403).json({ 
      error: `Missing required scope: ${scope}`,
      requiredScope: scope,
      grantedScopes: scopes
    });
  };
};

