/**
 * Stock Bloc Durable Ed25519 Public Key Registry & JWKS Service
 *
 * Security invariants:
 * - Stores ONLY public keys (publicKeyPem + JWK) in Firestore (`trust_signing_keys`).
 * - Private signing keys NEVER leave server memory / environment secrets.
 * - Preserves historical retired public keys so receipts and ledger events signed
 *   prior to key rotation remain cryptographically verifiable forever.
 * - Missing `RECEIPT_SIGNING_PRIVATE_KEY` emits a loud warning in production,
 *   and hard-fails startup ONLY when `REQUIRE_PERSISTENT_RECEIPT_KEY === 'true'`.
 */

import crypto from 'crypto';
import { db } from '../firebaseAdmin.js';

export const TRUST_SIGNING_KEYS_COLLECTION = 'trust_signing_keys' as const;

export interface PublicSigningJwk extends JsonWebKey {
  kid: string;
  use: 'sig';
  alg: 'EdDSA';
  status?: 'active' | 'retired';
}

export interface PublicSigningKeyRecord {
  keyId: string;
  algorithm: 'Ed25519';
  issuer: 'Stock Bloc';
  status: 'active' | 'retired';
  publicKeyPem: string;
  jwk: PublicSigningJwk;
  createdAt: string;
  retiredAt?: string;
}

interface CachedPublicKeyEntry {
  record: PublicSigningKeyRecord;
  publicKey: crypto.KeyObject;
}

const publicKeysById = new Map<string, CachedPublicKeyEntry>();
let keysHydrated = false;
let keyRegistryIsolatedForTest = false;

function compilePublicKey(publicKeyPem: string): crypto.KeyObject | null {
  try {
    return crypto.createPublicKey(publicKeyPem);
  } catch {
    return null;
  }
}

export function resetKeyRegistryForTest(isolateDb: boolean = true): void {
  publicKeysById.clear();
  keysHydrated = false;
  keyRegistryIsolatedForTest = isolateDb;
}

/**
 * Validates `RECEIPT_SIGNING_PRIVATE_KEY` configuration.
 * - Missing/invalid key with `REQUIRE_PERSISTENT_RECEIPT_KEY=true` -> hard error (fails boot).
 * - Missing/invalid key in production without that flag -> loud warning (non-fatal).
 */
export function validatePersistentReceiptKeyConfig(): {
  configured: boolean;
  valid: boolean;
  requirePersistent: boolean;
  warning?: string;
  error?: string;
} {
  const requirePersistent = String(process.env.REQUIRE_PERSISTENT_RECEIPT_KEY || '').trim().toLowerCase() === 'true';
  const isProd = process.env.NODE_ENV === 'production';
  const rawEnv = process.env.RECEIPT_SIGNING_PRIVATE_KEY?.replace(/\\n/g, '\n').trim() || '';

  if (!rawEnv) {
    if (requirePersistent) {
      return {
        configured: false,
        valid: false,
        requirePersistent,
        error:
          'CRITICAL: REQUIRE_PERSISTENT_RECEIPT_KEY=true is enabled, but RECEIPT_SIGNING_PRIVATE_KEY is missing. Set a persistent Ed25519 PKCS#8 private key PEM in environment secrets.'
      };
    }
    if (isProd) {
      return {
        configured: false,
        valid: false,
        requirePersistent,
        warning:
          'WARNING: RECEIPT_SIGNING_PRIVATE_KEY is not set in production. Ephemeral container restarts will rotate the Ed25519 signing key. Set RECEIPT_SIGNING_PRIVATE_KEY and REQUIRE_PERSISTENT_RECEIPT_KEY=true to enforce durable signing.'
      };
    }
    return {
      configured: false,
      valid: false,
      requirePersistent
    };
  }

  try {
    const privateKey = crypto.createPrivateKey(rawEnv);
    if (privateKey.asymmetricKeyType !== 'ed25519') {
      throw new Error(`Expected ed25519 key, got ${privateKey.asymmetricKeyType || 'unknown'}`);
    }
    return {
      configured: true,
      valid: true,
      requirePersistent
    };
  } catch (err: any) {
    const reason = err?.message || 'Invalid PEM format';
    if (requirePersistent) {
      return {
        configured: true,
        valid: false,
        requirePersistent,
        error: `CRITICAL: REQUIRE_PERSISTENT_RECEIPT_KEY=true is enabled, but RECEIPT_SIGNING_PRIVATE_KEY is invalid (${reason}).`
      };
    }
    return {
      configured: true,
      valid: false,
      requirePersistent,
      warning: `WARNING: RECEIPT_SIGNING_PRIVATE_KEY is invalid (${reason}); falling back to persisted/generated runtime Ed25519 key.`
    };
  }
}

/**
 * Registers a public Ed25519 key in memory and persists the public metadata to
 * Firestore `trust_signing_keys` (strictly public key material only).
 */
export function registerPublicSigningKey(input: {
  keyId: string;
  publicKeyPem: string;
  jwk: JsonWebKey;
  status?: 'active' | 'retired';
  createdAt?: string;
}): PublicSigningKeyRecord | null {
  const publicKey = compilePublicKey(input.publicKeyPem);
  if (!publicKey) return null;

  const now = input.createdAt || new Date().toISOString();
  const status = input.status || 'active';

  // If activating a new key, retire any previously active key in memory (preserving it for historical verification)
  if (status === 'active') {
    for (const [existingId, entry] of publicKeysById.entries()) {
      if (existingId !== input.keyId && entry.record.status === 'active') {
        const retired: PublicSigningKeyRecord = {
          ...entry.record,
          status: 'retired',
          retiredAt: now,
          jwk: {
            ...entry.record.jwk,
            status: 'retired'
          }
        };
        publicKeysById.set(existingId, { record: retired, publicKey: entry.publicKey });
        if (!keyRegistryIsolatedForTest) {
          persistPublicKeyRecord(retired);
        }
      }
    }
  }

  const existing = publicKeysById.get(input.keyId);
  const record: PublicSigningKeyRecord = {
    keyId: input.keyId,
    algorithm: 'Ed25519',
    issuer: 'Stock Bloc',
    status,
    publicKeyPem: input.publicKeyPem,
    jwk: {
      ...(input.jwk as PublicSigningJwk),
      kid: input.keyId,
      use: 'sig',
      alg: 'EdDSA',
      status
    },
    createdAt: existing?.record.createdAt || now,
    ...(status === 'retired' ? { retiredAt: existing?.record.retiredAt || now } : {})
  };

  publicKeysById.set(input.keyId, { record, publicKey });
  if (!keyRegistryIsolatedForTest) {
    persistPublicKeyRecord(record);
  }
  return record;
}

function persistPublicKeyRecord(record: PublicSigningKeyRecord): void {
  try {
    const maybePromise = db
      .collection(TRUST_SIGNING_KEYS_COLLECTION)
      .doc(record.keyId)
      .set(record, { merge: true });
    if (maybePromise && typeof maybePromise.catch === 'function') {
      maybePromise.catch((err: any) => {
        console.error(
          `[TrustKeyRegistry] Failed to persist public key ${record.keyId} to Firestore:`,
          err?.message || err
        );
      });
    }
  } catch (err: any) {
    console.error(
      `[TrustKeyRegistry] Synchronous error persisting public key ${record.keyId}:`,
      err?.message || err
    );
  }
}

export async function hydratePublicSigningKeys(): Promise<void> {
  if (keysHydrated || keyRegistryIsolatedForTest) return;
  keysHydrated = true;
  try {
    const snap = await db
      .collection(TRUST_SIGNING_KEYS_COLLECTION)
      .orderBy('createdAt', 'desc')
      .limit(50)
      .get();
    if (snap && Array.isArray(snap.docs)) {
      for (const doc of snap.docs) {
        const data = doc.data() as Partial<PublicSigningKeyRecord> | undefined;
        if (!data?.keyId || !data.publicKeyPem || !data.jwk) continue;
        if (publicKeysById.has(data.keyId)) continue;
        const publicKey = compilePublicKey(data.publicKeyPem);
        if (!publicKey) continue;
        const record: PublicSigningKeyRecord = {
          keyId: data.keyId,
          algorithm: 'Ed25519',
          issuer: 'Stock Bloc',
          status: data.status === 'active' ? 'active' : 'retired',
          publicKeyPem: data.publicKeyPem,
          jwk: {
            ...(data.jwk as PublicSigningJwk),
            kid: data.keyId,
            use: 'sig',
            alg: 'EdDSA',
            status: data.status === 'active' ? 'active' : 'retired'
          },
          createdAt: data.createdAt || new Date().toISOString(),
          ...(data.retiredAt ? { retiredAt: data.retiredAt } : {})
        };
        publicKeysById.set(record.keyId, { record, publicKey });
      }
    }
  } catch (err: any) {
    console.warn('[TrustKeyRegistry] Could not hydrate historical public keys:', err?.message || err);
  }
}

export async function getPublicSigningKeyById(keyId: string): Promise<CachedPublicKeyEntry | null> {
  if (!keyId || typeof keyId !== 'string') return null;
  const cached = publicKeysById.get(keyId);
  if (cached) return cached;
  if (keyRegistryIsolatedForTest) return null;

  try {
    const snap = await db.collection(TRUST_SIGNING_KEYS_COLLECTION).doc(keyId).get();
    if (snap?.exists) {
      const data = snap.data() as Partial<PublicSigningKeyRecord> | undefined;
      if (data?.keyId && data.publicKeyPem && data.jwk) {
        const publicKey = compilePublicKey(data.publicKeyPem);
        if (publicKey) {
          const record: PublicSigningKeyRecord = {
            keyId: data.keyId,
            algorithm: 'Ed25519',
            issuer: 'Stock Bloc',
            status: data.status === 'active' ? 'active' : 'retired',
            publicKeyPem: data.publicKeyPem,
            jwk: {
              ...(data.jwk as PublicSigningJwk),
              kid: data.keyId,
              use: 'sig',
              alg: 'EdDSA',
              status: data.status === 'active' ? 'active' : 'retired'
            },
            createdAt: data.createdAt || new Date().toISOString(),
            ...(data.retiredAt ? { retiredAt: data.retiredAt } : {})
          };
          const entry = { record, publicKey };
          publicKeysById.set(record.keyId, entry);
          return entry;
        }
      }
    }
  } catch (err: any) {
    console.warn(`[TrustKeyRegistry] Lookup failed for keyId ${keyId}:`, err?.message || err);
  }
  return null;
}

export function getCachedPublicSigningKeys(): PublicSigningKeyRecord[] {
  return Array.from(publicKeysById.values())
    .map((entry) => entry.record)
    .sort((a, b) => {
      if (a.status === 'active' && b.status !== 'active') return -1;
      if (a.status !== 'active' && b.status === 'active') return 1;
      return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
    });
}

export async function getAllPublicSigningKeys(): Promise<PublicSigningKeyRecord[]> {
  await hydratePublicSigningKeys();
  return getCachedPublicSigningKeys();
}

export async function verifyWithKeyRegistry(
  canonicalMessage: Buffer,
  signatureBase64: string,
  preferredKeyId?: string
): Promise<{ valid: boolean; matchedKeyId: string | null }> {
  if (!signatureBase64 || typeof signatureBase64 !== 'string') {
    return { valid: false, matchedKeyId: null };
  }

  let sigBuf: Buffer;
  try {
    sigBuf = Buffer.from(signatureBase64, 'base64');
  } catch {
    return { valid: false, matchedKeyId: null };
  }

  const tried = new Set<string>();

  if (preferredKeyId) {
    const preferred = await getPublicSigningKeyById(preferredKeyId);
    if (preferred) {
      tried.add(preferred.record.keyId);
      try {
        if (crypto.verify(null, canonicalMessage, preferred.publicKey, sigBuf)) {
          return { valid: true, matchedKeyId: preferred.record.keyId };
        }
      } catch {
        // continue checking other keys
      }
    }
  }

  await hydratePublicSigningKeys();

  const orderedEntries = Array.from(publicKeysById.values()).sort((a, b) => {
    if (a.record.status === 'active' && b.record.status !== 'active') return -1;
    if (a.record.status !== 'active' && b.record.status === 'active') return 1;
    return (Date.parse(b.record.createdAt) || 0) - (Date.parse(a.record.createdAt) || 0);
  });

  for (const entry of orderedEntries) {
    if (tried.has(entry.record.keyId)) continue;
    tried.add(entry.record.keyId);
    try {
      if (crypto.verify(null, canonicalMessage, entry.publicKey, sigBuf)) {
        return { valid: true, matchedKeyId: entry.record.keyId };
      }
    } catch {
      // continue
    }
  }

  return { valid: false, matchedKeyId: null };
}
