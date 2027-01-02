import { describe, it, expect, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import {
  createQrAuthRouterWithStore,
  QR_PAIRING_TTL_MS,
  verifyPairedDeviceToken,
  verifyHumanBearerToken,
} from "./qrDeviceAuth.js";
import { buildQrSvgPath } from "../src/utils/qrCodeSvg.js";
import { generateSitemapXml, renderPublicPageHtml } from "./seoRoutes.js";

describe("QR Device Sign-In & Honest Auth Provider Status (/api/v1/auth)", () => {
  let currentNow = 1_770_000_000_000;
  let app: express.Express;
  let getAuditLog: () => ReturnType<ReturnType<typeof createQrAuthRouterWithStore>["getAuditLog"]>;

  const validTokens: Record<
    string,
    { uid: string; email: string; name: string; firebase: { sign_in_provider: string } }
  > = {
    phone_google_token_jay: {
      uid: "uid_jay_phone",
      email: "jay@stockbloc.test",
      name: "Jay West",
      firebase: { sign_in_provider: "google.com" },
    },
    phone_email_token_other: {
      uid: "uid_other_user",
      email: "other@stockbloc.test",
      name: "Other User",
      firebase: { sign_in_provider: "password" },
    },
  };

  function setupApp(opts?: { rateLimitMax?: number; customToken?: boolean }) {
    currentNow = 1_770_000_000_000;
    const store = createQrAuthRouterWithStore({
      now: () => currentNow,
      rateLimitMax: opts?.rateLimitMax ?? 25,
      signingSecret: "test-qr-signing-secret-32-chars-minimum!!",
      verifyIdToken: async (token: string) => {
        const hit = validTokens[token];
        if (!hit) throw new Error("Invalid Firebase token");
        return hit;
      },
      createCustomToken: opts?.customToken
        ? async (uid: string) => `fb_custom_tok_${uid}`
        : null,
    });
    getAuditLog = store.getAuditLog;
    app = express();
    app.use(express.json());
    app.use("/api/v1/auth", store.router);
  }

  beforeEach(() => {
    setupApp();
  });

  it("reports honest auth provider status (Google active, Email Firebase-managed, Apple disabled unless env configured, QR active with 2-min one-time TTL)", async () => {
    const res = await request(app).get("/api/v1/auth/providers").expect(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.providers.google.enabled).toBe(true);
    expect(res.body.providers.qr.enabled).toBe(true);
    expect(res.body.providers.qr.expirySeconds).toBe(120);
    expect(res.body.providers.qr.oneTimeUse).toBe(true);
    expect(res.body.providers.email.consoleEnableSteps.length).toBeGreaterThanOrEqual(2);
    expect(res.body.providers.apple.enabled).toBe(false);
    expect(res.body.providers.apple.configured).toBe(false);
    expect(res.body.providers.apple.missingEnvVars).toContain("APPLE_SERVICES_ID");
    expect(res.body.providers.apple.setupSteps.join(" ")).toContain("stockbloc.ai.studio");
  });

  it("creates a 2-minute QR challenge with NO password in QR payload, approves from signed-in phone, consumes once to issue verified session preserving /the-arena route, and generates a real scannable SVG QR", async () => {
    const createRes = await request(app)
      .post("/api/v1/auth/qr/create")
      .set("User-Agent", "Mozilla/5.0 (X11; GNU/Linux) Tesla/2026.8")
      .send({ targetRoute: "/the-arena?scenario=breakout-trap" })
      .expect(201);

    const { pairingId, pollSecret, userCode, approveUrl, expiresInSeconds, targetRoute, deviceLabel } =
      createRes.body;

    expect(expiresInSeconds).toBe(120);
    expect(targetRoute).toBe("/the-arena?scenario=breakout-trap");
    expect(deviceLabel).toBe("Tesla Browser");
    expect(userCode).toMatch(/^[A-Z2-9]{6}$/);
    expect(approveUrl).toContain(`/auth/pair?code=${pairingId}`);
    // Security: NEVER include password, email, or pollSecret in QR URL
    expect(approveUrl).not.toContain(pollSecret);
    expect(approveUrl.toLowerCase()).not.toContain("password");

    // Verify real SVG QR code encodes the approveUrl cleanly
    const qrSvg = buildQrSvgPath(approveUrl);
    expect(qrSvg.moduleCount).toBeGreaterThanOrEqual(21);
    expect(qrSvg.pathD.length).toBeGreaterThan(200);

    // Phone loads safe public metadata (must NOT leak pollSecret)
    const infoRes = await request(app).get(`/api/v1/auth/qr/info/${pairingId}`).expect(200);
    expect(infoRes.body.userCode).toBe(userCode);
    expect(infoRes.body.pairingStatus).toBe("PENDING");
    expect(infoRes.body.pollSecret).toBeUndefined();

    // Phone approves with valid Firebase ID token + matching userCode
    const approveRes = await request(app)
      .post("/api/v1/auth/qr/approve")
      .set("Authorization", "Bearer phone_google_token_jay")
      .send({ pairingId, userCode })
      .expect(200);
    expect(approveRes.body.pairingStatus).toBe("APPROVED");

    // Original device polls status with its pollSecret
    const statusRes = await request(app)
      .get(`/api/v1/auth/qr/status/${pairingId}`)
      .set("x-qr-poll-secret", pollSecret)
      .expect(200);
    expect(statusRes.body.pairingStatus).toBe("APPROVED");

    // Original device consumes once -> receives verified paired session token + preserved targetRoute
    const consumeRes = await request(app)
      .post("/api/v1/auth/qr/consume")
      .send({ pairingId, pollSecret })
      .expect(200);
    expect(consumeRes.body.mode).toBe("paired_session");
    expect(consumeRes.body.targetRoute).toBe("/the-arena?scenario=breakout-trap");
    expect(consumeRes.body.user.uid).toBe("uid_jay_phone");
    expect(consumeRes.body.sessionToken).toMatch(/^sb_qr_v1\./);

    // Verify signed paired-device token validates on backend & Arena human bearer helper
    const verified = verifyPairedDeviceToken(
      consumeRes.body.sessionToken,
      currentNow,
      "test-qr-signing-secret-32-chars-minimum!!"
    );
    expect(verified?.uid).toBe("uid_jay_phone");
    expect(verified?.pairedVia).toBe("qr");

    const sessionCheck = await request(app)
      .get("/api/v1/auth/qr/session")
      .set("Authorization", `Bearer ${consumeRes.body.sessionToken}`)
      .expect(200);
    expect(sessionCheck.body.valid).toBe(true);
    expect(sessionCheck.body.user.uid).toBe("uid_jay_phone");

    // Verify audit log recorded create, approve, and consume
    const events = getAuditLog().map((e) => e.event);
    expect(events).toContain("QR_CREATE");
    expect(events).toContain("QR_APPROVE_OK");
    expect(events).toContain("QR_CONSUME_OK");
  });

  it("blocks replay when an already-consumed one-time QR code is redeemed or re-approved a second time", async () => {
    const createRes = await request(app)
      .post("/api/v1/auth/qr/create")
      .send({ targetRoute: "/the-arena" })
      .expect(201);
    const { pairingId, pollSecret, userCode } = createRes.body;

    await request(app)
      .post("/api/v1/auth/qr/approve")
      .set("Authorization", "Bearer phone_google_token_jay")
      .send({ pairingId, userCode })
      .expect(200);

    // First consume succeeds
    await request(app)
      .post("/api/v1/auth/qr/consume")
      .send({ pairingId, pollSecret })
      .expect(200);

    // Second consume MUST fail with 410 QR_REPLAY_BLOCKED
    const replayConsume = await request(app)
      .post("/api/v1/auth/qr/consume")
      .send({ pairingId, pollSecret })
      .expect(410);
    expect(replayConsume.body.code).toBe("QR_REPLAY_BLOCKED");

    // Second approve attempt MUST also fail with 409 QR_ALREADY_USED
    const replayApprove = await request(app)
      .post("/api/v1/auth/qr/approve")
      .set("Authorization", "Bearer phone_email_token_other")
      .send({ pairingId, userCode })
      .expect(409);
    expect(replayApprove.body.code).toBe("QR_ALREADY_USED");

    expect(getAuditLog().some((e) => e.event === "QR_CONSUME_REPLAY_BLOCKED")).toBe(true);
  });

  it("blocks approval and consumption after denying a QR pairing request", async () => {
    const createRes = await request(app)
      .post("/api/v1/auth/qr/create")
      .send({ targetRoute: "/the-arena" })
      .expect(201);
    const { pairingId, pollSecret, userCode } = createRes.body;

    await request(app)
      .post("/api/v1/auth/qr/deny")
      .send({ pairingId })
      .expect(200);

    const statusRes = await request(app)
      .get(`/api/v1/auth/qr/status/${pairingId}`)
      .set("x-qr-poll-secret", pollSecret)
      .expect(200);
    expect(statusRes.body.pairingStatus).toBe("DENIED");

    // Approving a denied QR fails with 409 QR_DENIED
    const approveDenied = await request(app)
      .post("/api/v1/auth/qr/approve")
      .set("Authorization", "Bearer phone_google_token_jay")
      .send({ pairingId, userCode })
      .expect(409);
    expect(approveDenied.body.code).toBe("QR_DENIED");

    // Consuming a denied QR fails with 403 QR_DENIED
    const consumeDenied = await request(app)
      .post("/api/v1/auth/qr/consume")
      .send({ pairingId, pollSecret })
      .expect(403);
    expect(consumeDenied.body.code).toBe("QR_DENIED");

    expect(getAuditLog().some((e) => e.event === "QR_DENY")).toBe(true);
  });

  it("expires QR pairing strictly after 2 minutes and rejects both approve and consume", async () => {
    const createRes = await request(app)
      .post("/api/v1/auth/qr/create")
      .send({ targetRoute: "/the-arena" })
      .expect(201);
    const { pairingId, pollSecret, userCode } = createRes.body;

    // Advance clock past 2-minute TTL
    currentNow += QR_PAIRING_TTL_MS + 1_000;

    const approveExpired = await request(app)
      .post("/api/v1/auth/qr/approve")
      .set("Authorization", "Bearer phone_google_token_jay")
      .send({ pairingId, userCode })
      .expect(410);
    expect(approveExpired.body.code).toBe("QR_EXPIRED");

    const consumeExpired = await request(app)
      .post("/api/v1/auth/qr/consume")
      .send({ pairingId, pollSecret })
      .expect(410);
    expect(consumeExpired.body.code).toBe("QR_EXPIRED");
  });

  it("blocks unauthenticated approve, invalid token approve, wrong verification code, and wrong device pollSecret", async () => {
    const createRes = await request(app)
      .post("/api/v1/auth/qr/create")
      .send({ targetRoute: "/the-arena" })
      .expect(201);
    const { pairingId, userCode } = createRes.body;

    // 1. Unauthenticated approve -> 401
    await request(app)
      .post("/api/v1/auth/qr/approve")
      .send({ pairingId, userCode })
      .expect(401);

    // 2. Forged/invalid bearer token -> 401
    await request(app)
      .post("/api/v1/auth/qr/approve")
      .set("Authorization", "Bearer forged_bad_token")
      .send({ pairingId, userCode })
      .expect(401);

    // 3. Wrong human userCode -> 403
    const wrongCodeRes = await request(app)
      .post("/api/v1/auth/qr/approve")
      .set("Authorization", "Bearer phone_google_token_jay")
      .send({ pairingId, userCode: "ZZZZZZ" })
      .expect(403);
    expect(wrongCodeRes.body.code).toBe("CODE_MISMATCH");

    // Approve properly
    await request(app)
      .post("/api/v1/auth/qr/approve")
      .set("Authorization", "Bearer phone_google_token_jay")
      .send({ pairingId, userCode })
      .expect(200);

    // 4. Wrong device / attacker attempting to consume with wrong pollSecret -> 403
    const wrongDeviceStatus = await request(app)
      .get(`/api/v1/auth/qr/status/${pairingId}`)
      .set("x-qr-poll-secret", "attacker_wrong_secret")
      .expect(403);
    expect(wrongDeviceStatus.body.code).toBe("INVALID_POLL_SECRET");

    const wrongDeviceConsume = await request(app)
      .post("/api/v1/auth/qr/consume")
      .send({ pairingId, pollSecret: "attacker_wrong_secret" })
      .expect(403);
    expect(wrongDeviceConsume.body.code).toBe("INVALID_POLL_SECRET");

    const auditEvents = getAuditLog().map((e) => e.event);
    expect(auditEvents).toContain("QR_APPROVE_REJECTED_UNAUTH");
    expect(auditEvents).toContain("QR_APPROVE_REJECTED_INVALID_TOKEN");
    expect(auditEvents).toContain("QR_APPROVE_REJECTED_CODE_MISMATCH");
    expect(auditEvents).toContain("QR_CONSUME_WRONG_DEVICE");
  });

  it("enforces sliding-window rate limiting and records QR_RATE_LIMITED audit entries", async () => {
    setupApp({ rateLimitMax: 3 });

    await request(app).post("/api/v1/auth/qr/create").send({ targetRoute: "/the-arena" }).expect(201);
    await request(app).post("/api/v1/auth/qr/create").send({ targetRoute: "/the-arena" }).expect(201);
    await request(app).post("/api/v1/auth/qr/create").send({ targetRoute: "/the-arena" }).expect(201);

    const limited = await request(app)
      .post("/api/v1/auth/qr/create")
      .send({ targetRoute: "/the-arena" })
      .expect(429);
    expect(limited.body.code).toBe("RATE_LIMITED");
    expect(getAuditLog().some((e) => e.event === "QR_RATE_LIMITED")).toBe(true);
  });

  it("sanitizes open-redirect attempts in targetRoute and verifies paired tokens via verifyHumanBearerToken", async () => {
    const res = await request(app)
      .post("/api/v1/auth/qr/create")
      .send({ targetRoute: "https://evil.example/steal" })
      .expect(201);
    expect(res.body.targetRoute).toBe("/the-arena");

    const res2 = await request(app)
      .post("/api/v1/auth/qr/create")
      .send({ targetRoute: "//evil.example/steal" })
      .expect(201);
    expect(res2.body.targetRoute).toBe("/the-arena");

    // verifyHumanBearerToken falls back to Firebase verifier for non-QR tokens and rejects tampered QR tokens
    await expect(
      verifyHumanBearerToken("sb_qr_v1.tampered.sig", async () => ({ uid: "nope" }))
    ).rejects.toThrow(/Invalid or expired QR/);
  });

  it("resolves /auth/pair and /auth/pair?code=... with HTTP 200 (notFound: false) in server SPA renderer while keeping it noindex and out of sitemap", () => {
    const rawHtml = "<!doctype html><html><head><title>Stock Bloc</title></head><body><div id=\"root\"></div></body></html>";
    const rendered = renderPublicPageHtml(rawHtml, "/auth/pair", { code: "PAIR_TEST_123" });
    expect(rendered.notFound).toBe(false);
    expect(rendered.spec.path).toBe("/auth/pair");
    expect(rendered.spec.indexable).toBe(false);
    expect(rendered.html).toContain("noindex, follow");
    expect(rendered.html).toContain("Approve QR Device Sign-In");

    const sitemap = generateSitemapXml();
    expect(sitemap).not.toContain("/auth/pair");
  });
});
