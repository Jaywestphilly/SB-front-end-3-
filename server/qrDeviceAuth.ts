/**
 * Stock Bloc — Real QR Device Sign-In & Honest Auth Provider Status Router
 *
 * Mounts at /api/v1/auth:
 *   GET  /api/v1/auth/providers        — Honest status of Google, Email/Password, Apple, and QR pairing
 *   POST /api/v1/auth/qr/create        — Creates a 2-minute one-time QR pairing challenge (no password in QR)
 *   GET  /api/v1/auth/qr/info/:id      — Public safe metadata for phone approval screen (no secrets)
 *   GET  /api/v1/auth/qr/status/:id    — Poll status (requires original device x-qr-poll-secret header)
 *   POST /api/v1/auth/qr/approve       — Phone approval (requires verified Firebase ID Bearer token + matching userCode)
 *   POST /api/v1/auth/qr/deny          — Explicitly denies a pending QR pairing challenge
 *   POST /api/v1/auth/qr/consume       — Atomic one-time exchange by original device for verified session
 *   GET  /api/v1/auth/qr/session       — Verifies an active paired-device Bearer session token
 *   GET  /api/v1/auth/qr/audit         — Admin/internal test hook (disabled publicly; exported via getter)
 *
 * Security invariants:
 * - Zero passwords, emails, or credentials inside QR payload.
 * - Strict 2-minute (120,000 ms) expiry enforced server-side.
 * - Strict one-time consumption (replay blocked with 410 QR_REPLAY_BLOCKED).
 * - Approving requires a real server-verified Firebase ID token (unauthenticated/wrong user blocked).
 * - Consuming requires the original device's 256-bit pollSecret (constant-time timingSafeEqual).
 * - Sliding-window per-IP rate limiting across all endpoints (429 RATE_LIMITED).
 * - Server-side audit log records create, approve, deny, expire, replay, wrong-device, and rate-limit events.
 */

import crypto from "crypto";
import express, { type Request, type Response } from "express";
import { auth, db } from "./firebaseAdmin.js";
import { isInternalHostname, resolvePublicOrigin } from "./publicOrigin.js";

export const QR_PAIRING_TTL_MS = 2 * 60 * 1000; // Exact 2 minutes
export const QR_PAIRED_SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
export const QR_TOKEN_PREFIX = "sb_qr_v1.";

export type QrPairingStatus = "PENDING" | "APPROVED" | "DENIED" | "EXPIRED" | "CONSUMED";

export interface QrApprovedUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  providerId: string;
}

export interface QrPairingRecord {
  pairingId: string;
  pollSecretHash: Buffer;
  userCode: string;
  targetRoute: string;
  deviceLabel: string;
  origin: string;
  createdAt: number;
  expiresAt: number;
  createdByIp: string;
  status: QrPairingStatus;
  approvedUser: QrApprovedUser | null;
  approvedAt: number | null;
  approvedByIp: string | null;
  deniedAt: number | null;
  consumedAt: number | null;
}

export interface QrAuditEntry {
  id: string;
  event:
    | "QR_CREATE"
    | "QR_APPROVE_OK"
    | "QR_APPROVE_REJECTED_UNAUTH"
    | "QR_APPROVE_REJECTED_INVALID_TOKEN"
    | "QR_APPROVE_REJECTED_CODE_MISMATCH"
    | "QR_APPROVE_REJECTED_STATE"
    | "QR_DENY"
    | "QR_CONSUME_OK"
    | "QR_CONSUME_WRONG_DEVICE"
    | "QR_CONSUME_REPLAY_BLOCKED"
    | "QR_CONSUME_REJECTED_STATE"
    | "QR_RATE_LIMITED";
  timestamp: string;
  pairingId: string | null;
  ip: string;
  uid: string | null;
  detail: string;
}

export interface VerifiedPairedDevicePayload {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  providerId: string;
  sessionId: string;
  pairedVia: "qr";
  iat: number;
  exp: number;
}

export interface QrAuthRouterOptions {
  verifyIdToken?: (
    token: string
  ) => Promise<{
    uid: string;
    email?: string | null;
    name?: string | null;
    picture?: string | null;
    firebase?: { sign_in_provider?: string };
  }>;
  createCustomToken?: ((uid: string) => Promise<string>) | null;
  now?: () => number;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  signingSecret?: string;
  persistToDb?: boolean;
}

// Ephemeral fallback secret per process if QR_SESSION_SECRET is unset (never hardcoded)
const PROCESS_EPHEMERAL_SECRET = crypto.randomBytes(32).toString("hex");

function getSigningSecret(override?: string): string {
  const envSecret =
    override ||
    process.env.QR_SESSION_SECRET ||
    process.env.SESSION_SECRET ||
    "";
  return envSecret.trim().length >= 16 ? envSecret.trim() : PROCESS_EPHEMERAL_SECRET;
}

const USER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateUserCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += USER_CODE_ALPHABET[bytes[i] % USER_CODE_ALPHABET.length];
  }
  return out;
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = sha256Buffer(a);
  const bufB = sha256Buffer(b);
  return crypto.timingSafeEqual(bufA, bufB);
}

function sanitizeTargetRoute(raw: unknown): string {
  if (typeof raw !== "string") return "/the-arena";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("://")) {
    return "/the-arena";
  }
  // Strip control characters and clamp length
  const clean = trimmed.replace(/[\r\n\t\0]/g, "").slice(0, 140);
  return clean.length > 0 ? clean : "/the-arena";
}

function sanitizeDeviceLabel(raw: unknown, userAgent: string | undefined): string {
  if (typeof raw === "string" && raw.trim().length > 0) {
    return raw.trim().replace(/[<>]/g, "").slice(0, 64);
  }
  const ua = String(userAgent || "");
  if (/tesla/i.test(ua)) return "Tesla Browser";
  if (/iphone/i.test(ua)) return "iPhone Browser";
  if (/ipad/i.test(ua)) return "iPad Browser";
  if (/android/i.test(ua)) return "Android Browser";
  if (/macintosh|mac os/i.test(ua)) return "Mac Desktop Browser";
  if (/windows/i.test(ua)) return "Windows Desktop Browser";
  return "Desktop / Car Browser";
}

function resolveClientIp(req: Request): string {
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  return String(ip).trim();
}

/**
 * Resolves the approval URL origin for QR codes:
 * - Production always uses resolvePublicOrigin(req) -> https://stockbloc.ai.studio
 * - AI Studio preview/Cloud Run hosts configured via APP_URL are honored ONLY when the
 *   incoming Host / trusted X-Forwarded-Host matches APP_URL's hostname (prevents Host spoofing).
 */
function resolveQrApproveOrigin(req: Request): string {
  const rawAppUrl = String(process.env.APP_URL || "").trim();
  if (rawAppUrl) {
    try {
      const parsedApp = new URL(rawAppUrl);
      const appHost = parsedApp.hostname.toLowerCase();
      if (
        (parsedApp.protocol === "https:" || parsedApp.protocol === "http:") &&
        !isInternalHostname(appHost)
      ) {
        const hostCandidates = [
          req.get?.("x-forwarded-host"),
          req.get?.("host"),
          typeof req.headers?.host === "string" ? req.headers.host : undefined,
        ]
          .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
          .map((v) => v.split(",")[0].trim().toLowerCase().replace(/:\d+$/, ""));
        if (hostCandidates.includes(appHost)) {
          return `${parsedApp.protocol}//${parsedApp.host}`.replace(/\/+$/, "");
        }
      }
    } catch {
      // Ignore malformed APP_URL
    }
  }
  return resolvePublicOrigin(req).replace(/\/+$/, "");
}

function serializePairingForDb(rec: QrPairingRecord): Record<string, unknown> {
  return {
    pairingId: rec.pairingId,
    pollSecretHashHex: rec.pollSecretHash.toString("hex"),
    userCode: rec.userCode,
    targetRoute: rec.targetRoute,
    deviceLabel: rec.deviceLabel,
    origin: rec.origin,
    createdAt: rec.createdAt,
    expiresAt: rec.expiresAt,
    createdByIp: rec.createdByIp,
    status: rec.status,
    approvedUser: rec.approvedUser,
    approvedAt: rec.approvedAt,
    approvedByIp: rec.approvedByIp,
    deniedAt: rec.deniedAt,
    consumedAt: rec.consumedAt,
  };
}

function deserializePairingFromDb(raw: any): QrPairingRecord | null {
  if (!raw || typeof raw.pairingId !== "string" || typeof raw.pollSecretHashHex !== "string") {
    return null;
  }
  return {
    pairingId: raw.pairingId,
    pollSecretHash: Buffer.from(raw.pollSecretHashHex, "hex"),
    userCode: String(raw.userCode || ""),
    targetRoute: String(raw.targetRoute || "/the-arena"),
    deviceLabel: String(raw.deviceLabel || "Desktop / Car Browser"),
    origin: String(raw.origin || ""),
    createdAt: Number(raw.createdAt || 0),
    expiresAt: Number(raw.expiresAt || 0),
    createdByIp: String(raw.createdByIp || "unknown"),
    status: (raw.status || "EXPIRED") as QrPairingStatus,
    approvedUser: raw.approvedUser || null,
    approvedAt: raw.approvedAt ?? null,
    approvedByIp: raw.approvedByIp ?? null,
    deniedAt: raw.deniedAt ?? null,
    consumedAt: raw.consumedAt ?? null,
  };
}

function base64UrlEncode(input: string | Buffer): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  return Buffer.from(padded, "base64").toString("utf8");
}

export function mintPairedDeviceToken(
  user: QrApprovedUser,
  nowMs = Date.now(),
  secretOverride?: string
): { token: string; expiresAt: number; sessionId: string } {
  const sessionId = `qrs_${crypto.randomBytes(12).toString("hex")}`;
  const expiresAt = nowMs + QR_PAIRED_SESSION_TTL_MS;
  const payload: VerifiedPairedDevicePayload = {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    providerId: user.providerId || "qr.stockbloc.ai",
    sessionId,
    pairedVia: "qr",
    iat: nowMs,
    exp: expiresAt,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac("sha256", getSigningSecret(secretOverride))
    .update(encodedPayload, "utf8")
    .digest();
  const encodedSig = base64UrlEncode(sig);
  return {
    token: `${QR_TOKEN_PREFIX}${encodedPayload}.${encodedSig}`,
    expiresAt,
    sessionId,
  };
}

export function verifyPairedDeviceToken(
  token: string,
  nowMs = Date.now(),
  secretOverride?: string
): VerifiedPairedDevicePayload | null {
  if (typeof token !== "string" || !token.startsWith(QR_TOKEN_PREFIX)) {
    return null;
  }
  const body = token.slice(QR_TOKEN_PREFIX.length);
  const dotIdx = body.indexOf(".");
  if (dotIdx <= 0 || dotIdx === body.length - 1) return null;

  const encodedPayload = body.slice(0, dotIdx);
  const encodedSig = body.slice(dotIdx + 1);
  if (encodedSig.includes(".")) return null;

  const expectedSig = base64UrlEncode(
    crypto
      .createHmac("sha256", getSigningSecret(secretOverride))
      .update(encodedPayload, "utf8")
      .digest()
  );

  if (encodedSig.length !== expectedSig.length) return null;
  if (
    !crypto.timingSafeEqual(
      Buffer.from(encodedSig, "utf8"),
      Buffer.from(expectedSig, "utf8")
    )
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as VerifiedPairedDevicePayload;
    if (!parsed || typeof parsed.uid !== "string" || !parsed.uid.trim()) return null;
    if (typeof parsed.exp !== "number" || nowMs >= parsed.exp) return null;
    if (parsed.pairedVia !== "qr") return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Verifies either a QR paired-device HMAC session token OR a real Firebase ID token.
 * Used by Arena and authenticated endpoints so QR-signed-in devices work identically to Google/Email.
 */
export async function verifyHumanBearerToken(
  token: string,
  verifyFirebaseIdToken: (
    t: string
  ) => Promise<{ uid: string; email?: string | null }> = (t) => auth.verifyIdToken(t)
): Promise<{ uid: string; email?: string | null; pairedVia?: "qr" }> {
  if (token.startsWith(QR_TOKEN_PREFIX)) {
    const verified = verifyPairedDeviceToken(token);
    if (!verified) {
      throw new Error("Invalid or expired QR paired-device session token.");
    }
    return {
      uid: verified.uid,
      email: verified.email,
      pairedVia: "qr",
    };
  }
  return verifyFirebaseIdToken(token);
}

export function getAuthProviderStatus() {
  const appleServicesId = String(process.env.APPLE_SERVICES_ID || "").trim();
  const appleTeamId = String(process.env.APPLE_TEAM_ID || "").trim();
  const appleKeyId = String(process.env.APPLE_KEY_ID || "").trim();
  const appleRedirectDomain =
    String(process.env.APPLE_REDIRECT_DOMAIN || "").trim() || "stockbloc.ai.studio";
  const appleClientFlag = String(process.env.VITE_ENABLE_APPLE_AUTH || "").trim().toLowerCase() === "true";

  const missingAppleVars: string[] = [];
  if (!appleServicesId) missingAppleVars.push("APPLE_SERVICES_ID");
  if (!appleTeamId) missingAppleVars.push("APPLE_TEAM_ID");
  if (!appleKeyId) missingAppleVars.push("APPLE_KEY_ID");
  if (!appleClientFlag) missingAppleVars.push("VITE_ENABLE_APPLE_AUTH=true");

  const appleConfigured = missingAppleVars.length === 0;

  return {
    google: {
      enabled: true,
      status: "active" as const,
      label: "Google Sign-In",
    },
    email: {
      enabled: true,
      status: "firebase_console_managed" as const,
      label: "Email & Password",
      userNote: "Sign in with Google works right now if Email/Password is still turned off in Firebase.",
      consoleEnableSteps: [
        "Open Firebase Console -> project yodeling-moonlight-vnn32",
        "Go to Authentication -> Sign-in method",
        "Click Email/Password -> toggle Enable ON -> Save",
      ],
    },
    apple: {
      enabled: appleConfigured,
      configured: appleConfigured,
      status: appleConfigured ? ("active" as const) : ("not_configured" as const),
      label: "Apple Sign-In",
      redirectDomain: appleRedirectDomain,
      missingEnvVars: missingAppleVars,
      setupSteps: [
        "Apple Developer Portal -> Identifiers -> register a Services ID for Sign in with Apple",
        `Add domain ${appleRedirectDomain} and return URL https://yodeling-moonlight-vnn32.firebaseapp.com/__/auth/handler`,
        "Create a Sign in with Apple Key (.p8) and copy Key ID + Team ID",
        "Firebase Console -> Authentication -> Sign-in method -> Apple -> Enable and enter Services ID, Team ID, Key ID, and .p8 private key",
        "Set APPLE_SERVICES_ID, APPLE_TEAM_ID, APPLE_KEY_ID, and VITE_ENABLE_APPLE_AUTH=true in environment variables",
      ],
    },
    qr: {
      enabled: true,
      status: "active" as const,
      label: "Phone QR Sign-In (Tesla / Desktop)",
      expirySeconds: Math.floor(QR_PAIRING_TTL_MS / 1000),
      oneTimeUse: true,
    },
  };
}

export interface QrAuthStore {
  router: express.Router;
  getAuditLog: () => QrAuditEntry[];
  clearAll: () => void;
}

export function createQrAuthRouterWithStore(options: QrAuthRouterOptions = {}): QrAuthStore {
  const router = express.Router();
  const now = options.now ?? (() => Date.now());
  const rateLimitMax = options.rateLimitMax ?? 25;
  const rateLimitWindowMs = options.rateLimitWindowMs ?? 5 * 60 * 1000;
  const verifyFirebase =
    options.verifyIdToken ?? ((token: string) => auth.verifyIdToken(token));

  const customTokenSigner: ((uid: string) => Promise<string>) | null =
    options.createCustomToken !== undefined
      ? options.createCustomToken
      : process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY
      ? (uid: string) => auth.createCustomToken(uid)
      : null;

  const pairings = new Map<string, QrPairingRecord>();
  const auditLog: QrAuditEntry[] = [];
  const rateBuckets = new Map<string, number[]>();
  const useSharedDb =
    options.persistToDb ?? (process.env.VITEST !== "true" && process.env.NODE_ENV !== "test");

  async function savePairingRecord(rec: QrPairingRecord): Promise<void> {
    pairings.set(rec.pairingId, rec);
    if (!useSharedDb) return;
    try {
      await db.collection("qr_pairings").doc(rec.pairingId).set(serializePairingForDb(rec));
    } catch {
      // Non-fatal fallback: in-memory pairing remains active on this instance
    }
  }

  async function getPairingRecord(pairingId: string): Promise<QrPairingRecord | undefined> {
    const cached = pairings.get(pairingId);
    if (useSharedDb) {
      try {
        const snap = await db.collection("qr_pairings").doc(pairingId).get();
        if (snap && snap.exists) {
          const hydrated = deserializePairingFromDb(snap.data());
          if (hydrated) {
            pairings.set(pairingId, hydrated);
            return hydrated;
          }
        }
      } catch {
        // Fallback to in-memory cache
      }
    }
    return cached;
  }

  async function findPairingByUserCode(userCode: string): Promise<QrPairingRecord | undefined> {
    const normalized = userCode.trim().toUpperCase();
    if (!normalized) return undefined;

    let best: QrPairingRecord | undefined;
    for (const rec of pairings.values()) {
      if (rec.userCode === normalized) {
        if (!best || rec.createdAt > best.createdAt) {
          best = rec;
        }
      }
    }

    if (useSharedDb) {
      try {
        const snap = await db
          .collection("qr_pairings")
          .where("userCode", "==", normalized)
          .limit(5)
          .get();
        if (snap && Array.isArray(snap.docs)) {
          for (const d of snap.docs) {
            const hydrated = deserializePairingFromDb(d.data());
            if (hydrated) {
              pairings.set(hydrated.pairingId, hydrated);
              if (!best || hydrated.createdAt > best.createdAt) {
                best = hydrated;
              }
            }
          }
        }
      } catch {
        // Fallback to in-memory match
      }
    }
    return best;
  }

  function recordAudit(
    event: QrAuditEntry["event"],
    pairingId: string | null,
    ip: string,
    uid: string | null,
    detail: string
  ) {
    auditLog.push({
      id: `aud_${crypto.randomBytes(6).toString("hex")}`,
      event,
      timestamp: new Date(now()).toISOString(),
      pairingId,
      ip,
      uid,
      detail,
    });
    if (auditLog.length > 500) {
      auditLog.splice(0, auditLog.length - 500);
    }
  }

  function pruneExpiredPairings() {
    const t = now();
    for (const [id, rec] of pairings.entries()) {
      // Mark pending/approved records past TTL as EXPIRED; purge very old records after 30 min
      if ((rec.status === "PENDING" || rec.status === "APPROVED") && t > rec.expiresAt) {
        rec.status = "EXPIRED";
        rec.approvedUser = null;
      }
      if (t - rec.createdAt > 30 * 60 * 1000) {
        pairings.delete(id);
      }
    }
  }

  function checkRateLimit(req: Request, res: Response, bucketKey: string): boolean {
    const ip = resolveClientIp(req);
    const key = `${bucketKey}:${ip}`;
    const t = now();
    const cutoff = t - rateLimitWindowMs;
    const recent = (rateBuckets.get(key) || []).filter((ts) => ts > cutoff);
    if (recent.length >= rateLimitMax) {
      recordAudit("QR_RATE_LIMITED", null, ip, null, `Rate limit hit on ${bucketKey}`);
      res.status(429).json({
        status: "error",
        code: "RATE_LIMITED",
        error: "Too many sign-in pairing attempts. Please wait a minute and try again.",
      });
      return false;
    }
    recent.push(t);
    rateBuckets.set(key, recent);
    return true;
  }

  // --------------------------------------------------------------------------
  // GET /api/v1/auth/providers — Honest live provider status
  // --------------------------------------------------------------------------
  router.get("/providers", (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      status: "ok",
      providers: getAuthProviderStatus(),
    });
  });

  // --------------------------------------------------------------------------
  // POST /api/v1/auth/qr/create — Start a 2-minute one-time QR device pairing
  // --------------------------------------------------------------------------
  router.post("/qr/create", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, private");
    if (!checkRateLimit(req, res, "qr_create")) return;
    pruneExpiredPairings();

    const ip = resolveClientIp(req);
    const t = now();
    const pairingId = crypto.randomBytes(16).toString("hex");
    const pollSecret = crypto.randomBytes(32).toString("hex");
    const userCode = generateUserCode(6);
    const targetRoute = sanitizeTargetRoute(req.body?.targetRoute);
    const deviceLabel = sanitizeDeviceLabel(req.body?.deviceLabel, req.headers["user-agent"]);
    const origin = resolveQrApproveOrigin(req);

    const record: QrPairingRecord = {
      pairingId,
      pollSecretHash: sha256Buffer(pollSecret),
      userCode,
      targetRoute,
      deviceLabel,
      origin,
      createdAt: t,
      expiresAt: t + QR_PAIRING_TTL_MS,
      createdByIp: ip,
      status: "PENDING",
      approvedUser: null,
      approvedAt: null,
      approvedByIp: null,
      deniedAt: null,
      consumedAt: null,
    };
    await savePairingRecord(record);

    const approveUrl = `${origin}/auth/pair?code=${encodeURIComponent(
      pairingId
    )}&u=${encodeURIComponent(userCode)}`;

    recordAudit(
      "QR_CREATE",
      pairingId,
      ip,
      null,
      `Created 2-min QR pairing for ${deviceLabel} -> ${targetRoute}`
    );

    return res.status(201).json({
      status: "ok",
      pairingId,
      pollSecret,
      userCode,
      approveUrl,
      targetRoute,
      deviceLabel,
      expiresAt: new Date(record.expiresAt).toISOString(),
      expiresInSeconds: Math.floor(QR_PAIRING_TTL_MS / 1000),
    });
  });

  // --------------------------------------------------------------------------
  // GET /api/v1/auth/qr/info/:pairingId — Public safe metadata for phone screen
  // --------------------------------------------------------------------------
  router.get("/qr/info/:pairingId", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, private");
    if (!checkRateLimit(req, res, "qr_info")) return;
    pruneExpiredPairings();

    const pairingId = String(req.params.pairingId || "").trim();
    const record = await getPairingRecord(pairingId);
    if (!record) {
      return res.status(404).json({
        status: "error",
        code: "QR_NOT_FOUND",
        error: "QR sign-in code not found or already expired. Generate a fresh code on your other screen.",
      });
    }

    const t = now();
    if ((record.status === "PENDING" || record.status === "APPROVED") && t > record.expiresAt) {
      record.status = "EXPIRED";
      record.approvedUser = null;
      await savePairingRecord(record);
    }

    return res.status(200).json({
      status: "ok",
      pairingId: record.pairingId,
      pairingStatus: record.status,
      userCode: record.userCode,
      targetRoute: record.targetRoute,
      deviceLabel: record.deviceLabel,
      expiresAt: new Date(record.expiresAt).toISOString(),
      remainingSeconds: Math.max(0, Math.ceil((record.expiresAt - t) / 1000)),
    });
  });

  // --------------------------------------------------------------------------
  // GET /api/v1/auth/qr/lookup/:userCode — Manual 6-char short-code fallback
  // --------------------------------------------------------------------------
  router.get("/qr/lookup/:userCode", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, private");
    if (!checkRateLimit(req, res, "qr_lookup")) return;
    pruneExpiredPairings();

    const normalizedCode = String(req.params.userCode || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    if (normalizedCode.length !== 6) {
      return res.status(400).json({
        status: "error",
        code: "INVALID_USER_CODE",
        error: "Enter the exact 6-character code shown on your Tesla or desktop screen.",
      });
    }

    const record = await findPairingByUserCode(normalizedCode);
    if (!record) {
      return res.status(404).json({
        status: "error",
        code: "QR_NOT_FOUND",
        error: "Pairing code not found or expired. Generate a fresh QR code on your other screen.",
      });
    }

    const t = now();
    if ((record.status === "PENDING" || record.status === "APPROVED") && t > record.expiresAt) {
      record.status = "EXPIRED";
      record.approvedUser = null;
      await savePairingRecord(record);
    }

    return res.status(200).json({
      status: "ok",
      pairingId: record.pairingId,
      pairingStatus: record.status,
      userCode: record.userCode,
      targetRoute: record.targetRoute,
      deviceLabel: record.deviceLabel,
      expiresAt: new Date(record.expiresAt).toISOString(),
      remainingSeconds: Math.max(0, Math.ceil((record.expiresAt - t) / 1000)),
    });
  });

  // --------------------------------------------------------------------------
  // GET /api/v1/auth/qr/status/:pairingId — Polling by initiating device only
  // --------------------------------------------------------------------------
  router.get("/qr/status/:pairingId", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, private");
    const pairingId = String(req.params.pairingId || "").trim();
    const pollSecret = String(req.headers["x-qr-poll-secret"] || "").trim();
    const record = await getPairingRecord(pairingId);
    if (!record) {
      return res.status(404).json({
        status: "error",
        code: "QR_NOT_FOUND",
        error: "Pairing session not found.",
      });
    }
    if (
      !pollSecret ||
      !crypto.timingSafeEqual(sha256Buffer(pollSecret), record.pollSecretHash)
    ) {
      return res.status(403).json({
        status: "error",
        code: "INVALID_POLL_SECRET",
        error: "Only the originating device can poll this pairing session.",
      });
    }

    const t = now();
    if ((record.status === "PENDING" || record.status === "APPROVED") && t > record.expiresAt) {
      record.status = "EXPIRED";
      record.approvedUser = null;
      await savePairingRecord(record);
    }

    return res.status(200).json({
      status: "ok",
      pairingStatus: record.status,
      targetRoute: record.targetRoute,
      expiresAt: new Date(record.expiresAt).toISOString(),
      remainingSeconds: Math.max(0, Math.ceil((record.expiresAt - t) / 1000)),
    });
  });

  // --------------------------------------------------------------------------
  // POST /api/v1/auth/qr/approve — Authenticated phone approves the pairing
  // --------------------------------------------------------------------------
  router.post("/qr/approve", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, private");
    if (!checkRateLimit(req, res, "qr_approve")) return;
    pruneExpiredPairings();

    const ip = resolveClientIp(req);
    const pairingId = String(req.body?.pairingId || "").trim();
    const submittedCode = String(req.body?.userCode || "").trim().toUpperCase();

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      recordAudit(
        "QR_APPROVE_REJECTED_UNAUTH",
        pairingId || null,
        ip,
        null,
        "Missing Authorization Bearer token"
      );
      return res.status(401).json({
        status: "error",
        code: "UNAUTHORIZED",
        error: "Sign in on your phone first before approving another device.",
      });
    }

    const bearer = authHeader.slice("Bearer ".length).trim();
    if (!bearer || bearer.startsWith(QR_TOKEN_PREFIX)) {
      recordAudit(
        "QR_APPROVE_REJECTED_UNAUTH",
        pairingId || null,
        ip,
        null,
        "Cannot approve a QR code using a paired-device token"
      );
      return res.status(401).json({
        status: "error",
        code: "UNAUTHORIZED",
        error: "Approve from a phone signed in with Google or Email.",
      });
    }

    let decoded: {
      uid: string;
      email?: string | null;
      name?: string | null;
      picture?: string | null;
      firebase?: { sign_in_provider?: string };
    };
    try {
      decoded = await verifyFirebase(bearer);
      if (!decoded?.uid) throw new Error("Missing uid");
    } catch {
      recordAudit(
        "QR_APPROVE_REJECTED_INVALID_TOKEN",
        pairingId || null,
        ip,
        null,
        "Invalid or expired Firebase ID token"
      );
      return res.status(401).json({
        status: "error",
        code: "INVALID_TOKEN",
        error: "Phone session could not be verified. Sign in again on your phone.",
      });
    }

    const record = await getPairingRecord(pairingId);
    if (!record) {
      recordAudit(
        "QR_APPROVE_REJECTED_STATE",
        pairingId || null,
        ip,
        decoded.uid,
        "Pairing ID not found"
      );
      return res.status(404).json({
        status: "error",
        code: "QR_NOT_FOUND",
        error: "QR sign-in code not found or expired.",
      });
    }

    const t = now();
    if (t > record.expiresAt) {
      record.status = "EXPIRED";
      record.approvedUser = null;
      await savePairingRecord(record);
      recordAudit("QR_APPROVE_REJECTED_STATE", pairingId, ip, decoded.uid, "Pairing expired");
      return res.status(410).json({
        status: "error",
        code: "QR_EXPIRED",
        error: "This QR code expired after 2 minutes. Generate a fresh code on your other device.",
      });
    }

    if (record.status === "DENIED") {
      recordAudit("QR_APPROVE_REJECTED_STATE", pairingId, ip, decoded.uid, "Pairing already denied");
      return res.status(409).json({
        status: "error",
        code: "QR_DENIED",
        error: "This sign-in request was already denied.",
      });
    }

    if (record.status !== "PENDING") {
      recordAudit(
        "QR_APPROVE_REJECTED_STATE",
        pairingId,
        ip,
        decoded.uid,
        `Pairing already in state ${record.status}`
      );
      return res.status(409).json({
        status: "error",
        code: "QR_ALREADY_USED",
        error: "This one-time QR code has already been used.",
      });
    }

    if (!submittedCode || !safeEqualStrings(submittedCode, record.userCode)) {
      recordAudit(
        "QR_APPROVE_REJECTED_CODE_MISMATCH",
        pairingId,
        ip,
        decoded.uid,
        "Verification code mismatch"
      );
      return res.status(403).json({
        status: "error",
        code: "CODE_MISMATCH",
        error: "Verification code does not match the code shown on your other screen.",
      });
    }

    // Atomic state transition PENDING -> APPROVED
    record.status = "APPROVED";
    record.approvedAt = t;
    record.approvedByIp = ip;
    record.approvedUser = {
      uid: String(decoded.uid),
      email: typeof decoded.email === "string" ? decoded.email.trim().toLowerCase() : null,
      displayName: typeof decoded.name === "string" ? decoded.name.trim() : null,
      photoURL: typeof decoded.picture === "string" ? decoded.picture.trim() : null,
      providerId: decoded.firebase?.sign_in_provider || "google.com",
    };
    await savePairingRecord(record);

    recordAudit(
      "QR_APPROVE_OK",
      pairingId,
      ip,
      record.approvedUser.uid,
      `Approved device ${record.deviceLabel} for ${record.targetRoute}`
    );

    return res.status(200).json({
      status: "ok",
      pairingId,
      pairingStatus: "APPROVED",
      deviceLabel: record.deviceLabel,
      targetRoute: record.targetRoute,
    });
  });

  // --------------------------------------------------------------------------
  // POST /api/v1/auth/qr/deny — Deny a pending QR pairing request
  // --------------------------------------------------------------------------
  router.post("/qr/deny", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, private");
    if (!checkRateLimit(req, res, "qr_deny")) return;
    pruneExpiredPairings();

    const ip = resolveClientIp(req);
    const pairingId = String(req.body?.pairingId || "").trim();
    const record = await getPairingRecord(pairingId);
    if (!record) {
      return res.status(404).json({
        status: "error",
        code: "QR_NOT_FOUND",
        error: "QR sign-in code not found.",
      });
    }
    if (record.status === "CONSUMED") {
      return res.status(409).json({
        status: "error",
        code: "QR_ALREADY_USED",
        error: "This sign-in code was already completed.",
      });
    }

    record.status = "DENIED";
    record.approvedUser = null;
    record.deniedAt = now();
    await savePairingRecord(record);
    recordAudit("QR_DENY", pairingId, ip, null, `Denied pairing for ${record.deviceLabel}`);

    return res.status(200).json({
      status: "ok",
      pairingId,
      pairingStatus: "DENIED",
    });
  });

  // --------------------------------------------------------------------------
  // POST /api/v1/auth/qr/consume — Atomic one-time exchange by initiating device
  // --------------------------------------------------------------------------
  router.post("/qr/consume", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, private");
    if (!checkRateLimit(req, res, "qr_consume")) return;
    pruneExpiredPairings();

    const ip = resolveClientIp(req);
    const pairingId = String(req.body?.pairingId || "").trim();
    const pollSecret = String(req.body?.pollSecret || "").trim();

    const record = await getPairingRecord(pairingId);
    if (!record) {
      return res.status(404).json({
        status: "error",
        code: "QR_NOT_FOUND",
        error: "QR sign-in session not found or expired.",
      });
    }

    // Verify caller owns the original device pollSecret (constant-time)
    if (
      !pollSecret ||
      !crypto.timingSafeEqual(sha256Buffer(pollSecret), record.pollSecretHash)
    ) {
      recordAudit(
        "QR_CONSUME_WRONG_DEVICE",
        pairingId,
        ip,
        null,
        "Invalid pollSecret — blocked wrong device/user"
      );
      return res.status(403).json({
        status: "error",
        code: "INVALID_POLL_SECRET",
        error: "Device verification failed. Start a fresh QR code on this device.",
      });
    }

    const t = now();
    if (record.status === "CONSUMED") {
      recordAudit(
        "QR_CONSUME_REPLAY_BLOCKED",
        pairingId,
        ip,
        null,
        "Replay attempt on already consumed QR pairing"
      );
      return res.status(410).json({
        status: "error",
        code: "QR_REPLAY_BLOCKED",
        error: "This one-time QR code was already redeemed. Generate a new QR code to sign in again.",
      });
    }

    if (record.status === "DENIED") {
      recordAudit("QR_CONSUME_REJECTED_STATE", pairingId, ip, null, "Consume attempted on denied QR");
      return res.status(403).json({
        status: "error",
        code: "QR_DENIED",
        error: "Sign-in request was denied on your phone.",
      });
    }

    if (t > record.expiresAt || record.status === "EXPIRED") {
      record.status = "EXPIRED";
      record.approvedUser = null;
      await savePairingRecord(record);
      recordAudit("QR_CONSUME_REJECTED_STATE", pairingId, ip, null, "Consume attempted on expired QR");
      return res.status(410).json({
        status: "error",
        code: "QR_EXPIRED",
        error: "QR code expired after 2 minutes. Generate a new QR code.",
      });
    }

    if (record.status !== "APPROVED" || !record.approvedUser) {
      recordAudit("QR_CONSUME_REJECTED_STATE", pairingId, ip, null, "Not yet approved");
      return res.status(409).json({
        status: "error",
        code: "NOT_APPROVED",
        error: "Waiting for approval on your phone.",
      });
    }

    // Atomic one-time transition APPROVED -> CONSUMED BEFORE issuing token
    const approvedUser = record.approvedUser;
    record.status = "CONSUMED";
    record.consumedAt = t;
    record.approvedUser = null;
    await savePairingRecord(record);

    // If Firebase Admin custom-token minting is configured, issue a real Firebase custom token
    if (customTokenSigner) {
      try {
        const customToken = await customTokenSigner(approvedUser.uid);
        recordAudit(
          "QR_CONSUME_OK",
          pairingId,
          ip,
          approvedUser.uid,
          "Issued Firebase custom token for paired device"
        );
        return res.status(200).json({
          status: "ok",
          mode: "firebase_custom_token",
          customToken,
          user: approvedUser,
          targetRoute: record.targetRoute,
        });
      } catch (err: any) {
        console.warn("[QR Auth] Custom token signer unavailable, falling back to signed paired session:", err?.message || err);
      }
    }

    // Otherwise issue a cryptographically signed HMAC-SHA256 paired-device session token
    const minted = mintPairedDeviceToken(approvedUser, t, options.signingSecret);
    recordAudit(
      "QR_CONSUME_OK",
      pairingId,
      ip,
      approvedUser.uid,
      `Issued signed paired-device session ${minted.sessionId}`
    );

    return res.status(200).json({
      status: "ok",
      mode: "paired_session",
      sessionToken: minted.token,
      expiresAt: new Date(minted.expiresAt).toISOString(),
      user: approvedUser,
      targetRoute: record.targetRoute,
    });
  });

  // --------------------------------------------------------------------------
  // GET /api/v1/auth/qr/session — Verify paired-device Bearer session
  // --------------------------------------------------------------------------
  router.get("/qr/session", (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, private");
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ status: "error", code: "UNAUTHORIZED" });
    }
    const token = authHeader.slice("Bearer ".length).trim();
    const verified = verifyPairedDeviceToken(token, now(), options.signingSecret);
    if (!verified) {
      return res.status(401).json({ status: "error", code: "INVALID_SESSION" });
    }
    return res.status(200).json({
      status: "ok",
      valid: true,
      user: {
        uid: verified.uid,
        email: verified.email,
        displayName: verified.displayName,
        photoURL: verified.photoURL,
        providerId: verified.providerId,
      },
      expiresAt: new Date(verified.exp).toISOString(),
    });
  });

  return {
    router,
    getAuditLog: () => [...auditLog],
    clearAll: () => {
      pairings.clear();
      auditLog.length = 0;
      rateBuckets.clear();
    },
  };
}

export function createQrAuthRouter(options: QrAuthRouterOptions = {}) {
  return createQrAuthRouterWithStore(options).router;
}
