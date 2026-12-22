// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import express from 'express';
import request from 'supertest';
import { app } from '../server.impl.js';
import { auth } from './firebaseAdmin.js';
import { resolveInternalMcpBaseUrl } from './mcpService.js';
import {
  validateUpstreamUrl,
  validateUpstreamUrlWithDns,
  setMarketplaceTestingHooks,
  clearMarketplaceRailStore,
  createMarketplaceRailRouter,
} from './marketplaceRailService.js';
import {
  resetSourceFetchRegistry,
  recordSourceFetchSuccess,
  recordSourceFetchFailure,
} from './dataStatusService.js';
import {
  PRICED_ENDPOINTS,
  clearX402SettlementRegistry,
} from './x402PaymentService.js';
import { issueUiCookie } from './uiSession.js';
import { inMemoryAgentRegistry, inMemoryKeyRegistry } from './agentPlatform.js';
import { recordedStripeSessions } from './stripePaymentProvider.js';
import crypto from 'crypto';

function makeUnsignedJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.forged_signature`;
}

describe('Branch 2 Security, Auth, SSRF, Gemini Limits & Branch 1 Insider/Congress 503 Hardening', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    resetSourceFetchRegistry();
    clearX402SettlementRegistry();
    clearMarketplaceRailStore();
    setMarketplaceTestingHooks({
      allowPrivateUpstream: false,
      upstreamFetch: null,
      buyTimeoutMs: null,
      dnsLookup: null,
    });
    process.env.X402_RECIPIENT_ADDRESS = '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708';
    process.env.SB_UI_COOKIE_SECRET = 'branch2_test_cookie_secret_32_bytes_minimum!';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetSourceFetchRegistry();
    clearX402SettlementRegistry();
    setMarketplaceTestingHooks({
      allowPrivateUpstream: false,
      upstreamFetch: null,
      buyTimeoutMs: null,
      dnsLookup: null,
    });
    process.env = { ...originalEnv };
  });

  describe('1. Branch 1 miss: Insider & Congress free 503 before 402 whenever unavailable (matching /api/data-status)', () => {
    it('returns free 503 before 402 on fresh boot (last_successful_fetch: null / status: unavailable)', async () => {
      vi.spyOn(global, 'fetch').mockResolvedValue(new Response('{}', { status: 503 }));
      const statusRes = await request(app).get('/api/data-status');
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.sources.form4_insider.status).toBe('unavailable');
      expect(statusRes.body.sources.house_disclosures.status).toBe('unavailable');
      expect(statusRes.body.sources.senate_disclosures.status).toBe('unavailable');

      const insiderRes = await request(app).get('/api/v1/data/insider?ticker=NVDA');
      expect(insiderRes.status).toBe(503);
      expect(insiderRes.body.charged).toBe(false);
      expect(insiderRes.headers['payment-required']).toBeUndefined();
      expect(insiderRes.headers['cache-control']).toBe('no-store, private');

      const congressRes = await request(app).get('/api/v1/data/congress?ticker=NVDA');
      expect(congressRes.status).toBe(503);
      expect(congressRes.body.charged).toBe(false);
      expect(congressRes.headers['payment-required']).toBeUndefined();
      expect(congressRes.headers['cache-control']).toBe('no-store, private');
    });

    it('returns normal 402 ($0.02) once form4 or either congress chamber becomes available, and reverts to free 503 on outage', async () => {
      recordSourceFetchSuccess('form4_insider');
      recordSourceFetchSuccess('senate_disclosures');

      const insiderReady = await request(app).get('/api/v1/data/insider?ticker=NVDA');
      expect(insiderReady.status).toBe(402);
      expect(insiderReady.headers['payment-required']).toBeDefined();
      expect(insiderReady.body?.paymentDetails?.priceUsd).toBe(0.02);

      const congressReady = await request(app).get('/api/v1/data/congress?ticker=NVDA');
      expect(congressReady.status).toBe(402);
      expect(congressReady.headers['payment-required']).toBeDefined();
      expect(congressReady.body?.paymentDetails?.priceUsd).toBe(0.02);

      recordSourceFetchFailure('form4_insider', 'EDGAR Form 4 down');
      recordSourceFetchFailure('senate_disclosures', 'Senate eFD down');

      const insiderDown = await request(app).get('/api/v1/data/insider?ticker=NVDA');
      expect(insiderDown.status).toBe(503);
      expect(insiderDown.body.charged).toBe(false);
      expect(insiderDown.headers['payment-required']).toBeUndefined();

      const congressDown = await request(app).get('/api/v1/data/congress?ticker=NVDA');
      expect(congressDown.status).toBe(503);
      expect(congressDown.body.charged).toBe(false);
      expect(congressDown.headers['payment-required']).toBeUndefined();
    });
  });

  describe('2. Firebase auth.verifyIdToken fails closed (no unverified JWT fallback)', () => {
    it('removes unverified JWT payload decoding and hardcoded valid_human_token from real firebaseAdmin.ts', async () => {
      const fbAdminSource = fs.readFileSync(path.resolve(process.cwd(), 'server/firebaseAdmin.ts'), 'utf8');
      expect(fbAdminSource).not.toContain('valid_human_token');
      expect(fbAdminSource).not.toMatch(/Buffer\.from\([^)]*base64/);

      const actualFbAdmin = await vi.importActual<typeof import('./firebaseAdmin.js')>('./firebaseAdmin.js');
      // Even if firebase-admin/auth is mocked in test setup, real firebaseAdmin.ts has no rawAdminAuth fallback decode
      expect(typeof actualFbAdmin.auth.verifyIdToken).toBe('function');
      await expect(actualFbAdmin.auth.verifyIdToken('')).rejects.toThrow();
    });
  });

  describe('3. Firestore security rules lock down privileged collections and fields', () => {
    it('enforces server-only writes on api_keys, bounties, x402 locks, and blocks privilege escalation on users/community', () => {
      const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
      const rules = fs.readFileSync(rulesPath, 'utf8');

      // api_keys must deny client writes
      expect(rules).toMatch(/match\s+\/api_keys\/\{keyId\}[\s\S]*?allow\s+write:\s*if\s+false;/);

      // bounties must deny client writes
      expect(rules).toMatch(/match\s+\/bounties\/\{bountyId\}[\s\S]*?allow\s+write:\s*if\s+false;/);

      // x402 replay locks and settlements must deny all client access
      expect(rules).toMatch(/match\s+\/x402_replay_locks\/\{lockId\}[\s\S]*?allow\s+read,\s*write:\s*if\s+false;/);
      expect(rules).toMatch(/match\s+\/x402_settlements\/\{settlementId\}[\s\S]*?allow\s+read,\s*write:\s*if\s+false;/);

      // users must block privileged fields on create and update
      expect(rules).toMatch(/match\s+\/users\/\{userId\}[\s\S]*?hasAny\(\['authorType',\s*'verificationStatus',\s*'metrics',\s*'role',\s*'isAdmin',\s*'scopes',\s*'creditsBalance'\]\)/);

      // discussions, posts, chats must require signed-in authorUid ownership on create
      expect(rules).toMatch(/match\s+\/discussions\/\{discussionId\}[\s\S]*?allow\s+create:\s*if\s+isSignedIn\(\)\s*&&\s*request\.resource\.data\.authorUid\s*==\s*request\.auth\.uid;/);
      expect(rules).toMatch(/match\s+\/posts\/\{postId\}[\s\S]*?allow\s+create:\s*if\s+isSignedIn\(\)\s*&&\s*request\.resource\.data\.authorUid\s*==\s*request\.auth\.uid;/);
      expect(rules).toMatch(/match\s+\/chats\/\{chatId\}[\s\S]*?allow\s+create:\s*if\s+isSignedIn\(\)\s*&&\s*request\.resource\.data\.authorUid\s*==\s*request\.auth\.uid;/);
    });
  });

  describe('4. SSRF protection in MCP and Marketplace rail', () => {
    it('pins MCP internal base URL to 127.0.0.1 and ignores spoofed Host and X-Forwarded-Proto headers', () => {
      const spoofedReq: any = {
        protocol: 'https',
        get: (header: string) => {
          const lower = header.toLowerCase();
          if (lower === 'host') return '169.254.169.254';
          if (lower === 'x-forwarded-proto') return 'https';
          return undefined;
        },
        headers: {
          host: 'evil.attacker.example',
          'x-forwarded-proto': 'https',
        },
        socket: { localPort: 8080 },
      };

      const resolved = resolveInternalMcpBaseUrl(spoofedReq);
      expect(resolved).toBe('http://127.0.0.1:8080');
      expect(resolved).not.toContain('169.254.169.254');
      expect(resolved).not.toContain('evil.attacker.example');
    });

    it('blocks private IPs, embedded credentials, metadata hostnames, and DNS rebinding in marketplace upstream URL validation', async () => {
      expect(validateUpstreamUrl('https://user:pass@api.seller.com/v1').ok).toBe(false);
      expect(validateUpstreamUrl('https://metadata.goog/computeMetadata/v1/').ok).toBe(false);
      expect(validateUpstreamUrl('https://169.254.169.254/latest/meta-data/').ok).toBe(false);
      expect(validateUpstreamUrl('https://[::ffff:127.0.0.1]/secret').ok).toBe(false);
      expect(validateUpstreamUrl('https://[::ffff:169.254.169.254]/latest/meta-data/').ok).toBe(false);
      expect(validateUpstreamUrl('https://redis/internal').ok).toBe(false);

      // DNS rebinding to GCP/AWS metadata IP
      setMarketplaceTestingHooks({
        dnsLookup: async () => [{ address: '169.254.169.254', family: 4 }],
      });
      const metaRebind = await validateUpstreamUrlWithDns('https://rebind.attacker.com/v1/feed');
      expect(metaRebind.ok).toBe(false);

      // DNS rebinding to loopback / RFC1918 / IPv6-mapped IPv4
      for (const privateIp of ['127.0.0.1', '10.0.0.5', '172.16.0.10', '192.168.1.1', '::ffff:127.0.0.1', '::1']) {
        setMarketplaceTestingHooks({
          dnsLookup: async () => [{ address: privateIp }],
        });
        const res = await validateUpstreamUrlWithDns('https://rebind.attacker.com/v1/feed');
        expect(res.ok, `Expected DNS resolution to ${privateIp} to be blocked`).toBe(false);
      }

      // Public IP resolves cleanly
      setMarketplaceTestingHooks({
        dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
      });
      const publicOk = await validateUpstreamUrlWithDns('https://api.legitseller.com/v1/feed');
      expect(publicOk.ok).toBe(true);

      // End-to-end marketplace /apply rejects DNS rebinding to metadata IP
      setMarketplaceTestingHooks({
        dnsLookup: async () => [{ address: '169.254.169.254', family: 4 }],
      });
      const mpApp = express();
      mpApp.use(express.json());
      mpApp.use('/api/v1/marketplace', createMarketplaceRailRouter());

      const applyRes = await request(mpApp)
        .post('/api/v1/marketplace/listings/apply')
        .send({
          name: 'Rebind Feed',
          description: 'Attempts metadata SSRF via DNS rebinding.',
          endpointUrl: 'https://rebind.attacker.com/v1/feed',
          priceUsd: 0.05,
          payoutWallet: '0x2222222222222222222222222222222222222222',
          category: 'signals',
          contact: 'sec@attacker.com',
        });
      expect(applyRes.status).toBe(400);
      expect(String(applyRes.body.error || '')).toMatch(/private|loopback|metadata/i);
    });
  });

  describe('5. Auth-gated audit logs and user purchase routes', () => {
    it('blocks unauthenticated (401) and non-admin (403) callers on GET /api/v1/exchange/security/audit-logs, and allows admin (200)', async () => {
      const unauth = await request(app).get('/api/v1/exchange/security/audit-logs');
      expect(unauth.status).toBe(401);

      // Register a non-admin agent key in memory (hex publicId without underscores)
      const readerPub = crypto.randomBytes(8).toString('hex');
      const readerSec = crypto.randomBytes(32).toString('hex');
      const readerRawKey = `sb_live_${readerPub}_${readerSec}`;
      inMemoryAgentRegistry.set('agent_reader_b2', {
        agentId: 'agent_reader_b2',
        handle: 'reader_b2',
        status: 'active',
      });
      inMemoryKeyRegistry.set(readerPub, {
        keyId: readerPub,
        agentId: 'agent_reader_b2',
        secretHash: crypto.createHash('sha256').update(readerSec).digest('hex'),
        keyHash: crypto.createHash('sha256').update(readerSec).digest('hex'),
        scopes: ['community:read'],
        status: 'active',
      } as any);

      const nonAdmin = await request(app)
        .get('/api/v1/exchange/security/audit-logs')
        .set('Authorization', `Bearer ${readerRawKey}`);
      expect(nonAdmin.status).toBe(403);

      // Register an admin agent key in memory
      const adminPub = crypto.randomBytes(8).toString('hex');
      const adminSec = crypto.randomBytes(32).toString('hex');
      const adminRawKey = `sb_live_${adminPub}_${adminSec}`;
      inMemoryAgentRegistry.set('agent_admin_b2', {
        agentId: 'agent_admin_b2',
        handle: 'admin_b2',
        status: 'active',
      });
      inMemoryKeyRegistry.set(adminPub, {
        keyId: adminPub,
        agentId: 'agent_admin_b2',
        secretHash: crypto.createHash('sha256').update(adminSec).digest('hex'),
        keyHash: crypto.createHash('sha256').update(adminSec).digest('hex'),
        scopes: ['community:read', 'admin'] as any,
        status: 'active',
      } as any);

      const adminRes = await request(app)
        .get('/api/v1/exchange/security/audit-logs')
        .set('Authorization', `Bearer ${adminRawKey}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.headers['cache-control']).toBe('no-store, private');
      expect(Array.isArray(adminRes.body.logs)).toBe(true);
    });

    it('blocks unauthenticated and forged-JWT requests on /api/user/profile-purchases and /api/user/link-purchases, and enforces email ownership + verified sessionId', async () => {
      const unauthGet = await request(app).get('/api/user/profile-purchases');
      expect(unauthGet.status).toBe(401);
      expect(JSON.stringify(unauthGet.body)).not.toContain('realestatejcarter@gmail.com');

      const unauthPost = await request(app)
        .post('/api/user/link-purchases')
        .send({ email: 'victim@example.com', items: [{ id: 'free_item' }] });
      expect(unauthPost.status).toBe(401);

      // Simulate real Firebase Admin Auth rejecting forged unsigned JWTs
      const verifySpy = vi.spyOn(auth, 'verifyIdToken').mockRejectedValue(new Error('Invalid JWT signature'));

      const forgedJwt = makeUnsignedJwt({ uid: 'victim', email: 'victim@example.com' });
      const forgedGet = await request(app)
        .get('/api/user/profile-purchases')
        .set('Authorization', `Bearer ${forgedJwt}`);
      expect(forgedGet.status).toBe(401);

      const forgedPost = await request(app)
        .post('/api/user/link-purchases')
        .set('Authorization', `Bearer ${forgedJwt}`)
        .send({ sessionId: 'cs_fake' });
      expect(forgedPost.status).toBe(401);

      // Authenticated user (mocked verified Firebase ID token)
      verifySpy.mockResolvedValue({
        uid: 'uid_alice_123',
        email: 'alice@example.com',
      } as any);

      // Cross-user email lookup blocked with 403
      const crossGet = await request(app)
        .get('/api/user/profile-purchases?email=bob@example.com')
        .set('Authorization', 'Bearer verified_alice_token');
      expect(crossGet.status).toBe(403);

      // Own email succeeds with empty purchases (no hardcoded owner default)
      const ownGet = await request(app)
        .get('/api/user/profile-purchases')
        .set('Authorization', 'Bearer verified_alice_token');
      expect(ownGet.status).toBe(200);
      expect(ownGet.headers['cache-control']).toBe('no-store, private');
      expect(ownGet.body.profile.email).toBe('alice@example.com');
      expect(ownGet.body.profile.purchasedItems).toEqual([]);

      // Omitting sessionId on link-purchases is rejected with 400
      const missingSession = await request(app)
        .post('/api/user/link-purchases')
        .set('Authorization', 'Bearer verified_alice_token')
        .send({ items: [{ id: 'playbook_13f_whale' }] });
      expect(missingSession.status).toBe(400);
      expect(missingSession.body.code).toBe('SESSION_ID_REQUIRED');

      // Linking with a valid verified paid session succeeds for own email
      recordedStripeSessions.set('cs_verified_alice_001', {
        id: 'cs_verified_alice_001',
        payment_status: 'paid',
        status: 'complete',
      });
      const validLink = await request(app)
        .post('/api/user/link-purchases')
        .set('Authorization', 'Bearer verified_alice_token')
        .send({
          sessionId: 'cs_verified_alice_001',
          items: [{ id: 'playbook_13f_whale', title: '13F Playbook' }],
        });
      expect(validLink.status).toBe(200);
      expect(validLink.body.email).toBe('alice@example.com');
      expect(validLink.body.purchasedCount).toBe(1);
    });
  });

  describe('6. Disabled music/image endpoints and Gemini rate limiting', () => {
    it('returns 410 ENDPOINT_DISABLED on /api/ai/generate-music and /api/ai/analyze-image without invoking Gemini', async () => {
      const musicRes = await request(app)
        .post('/api/ai/generate-music')
        .set('X-Forwarded-For', '203.0.113.10')
        .send({ prompt: 'ambient beats' });
      expect(musicRes.status).toBe(410);
      expect(musicRes.body.code).toBe('ENDPOINT_DISABLED');
      expect(musicRes.headers['cache-control']).toBe('no-store, private');

      const imageRes = await request(app)
        .post('/api/ai/analyze-image')
        .set('X-Forwarded-For', '203.0.113.11')
        .send({ imageBase64: 'AAAA', analysisType: 'stock_chart' });
      expect(imageRes.status).toBe(410);
      expect(imageRes.body.code).toBe('ENDPOINT_DISABLED');
      expect(imageRes.headers['cache-control']).toBe('no-store, private');
    });

    it('enforces per-IP rate limiting (429) across Gemini-backed endpoints', async () => {
      const rateTestIp = '198.51.100.77';
      let saw429 = false;
      let sawRateHeaders = false;

      // Default limit is 20 requests per 15m window; send 22 requests from isolated test IP
      for (let i = 0; i < 22; i++) {
        const res = await request(app)
          .post('/api/dyson/search-mission')
          .set('X-Forwarded-For', rateTestIp)
          .send({}); // 400 validation after rate-limiter, zero external network calls
        if (res.headers['ratelimit-limit'] || res.headers['ratelimit']) {
          sawRateHeaders = true;
        }
        if (res.status === 429) {
          saw429 = true;
          expect(res.body.code).toBe('RATE_LIMIT_EXCEEDED');
          break;
        }
      }

      expect(sawRateHeaders).toBe(true);
      expect(saw429).toBe(true);
    });
  });

  describe('7. Playbook & eBook download path traversal and Content-Disposition hardening', () => {
    it('blocks path traversal and header injection attempts with 400 INVALID_DOWNLOAD_ID', async () => {
      const badPaths = [
        '/api/download/playbook/..%2F..%2Fpackage.json',
        '/api/download/ebook/..%2Fserver.impl.ts',
        '/api/download/playbook/foo%5Cbar',
        '/api/download/ebook/evil%22%3Bfilename%3Dpwn.pdf',
        '/api/download/playbook/.env',
      ];

      for (const badPath of badPaths) {
        const res = await request(app).get(badPath);
        expect(res.status, `Expected 400 on ${badPath}`).toBe(400);
        expect(res.body.code).toBe('INVALID_DOWNLOAD_ID');
      }
    });

    it('serves legitimate playbook downloads cleanly with sanitized Content-Disposition', async () => {
      const res = await request(app).get('/api/download/playbook/playbook_13f_whale');
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/pdf/);
      expect(res.headers['content-disposition']).toMatch(
        /^attachment; filename="[a-zA-Z0-9._-]+\.pdf"$/
      );
    });
  });

  describe('8. Helmet security headers and disabled X-Powered-By', () => {
    it('sets security headers and removes X-Powered-By on responses', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(res.headers['content-security-policy']).toContain("object-src 'none'");
      expect(res.headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
    });
  });

  describe('9. Preserved constraints & Branch 1 invariants', () => {
    it('preserves canonical x402 prices, Value Bench V4.1 default + V4/V3, register 410, and Branch 1 cookie bypass blocks', async () => {
      expect(PRICED_ENDPOINTS.verdict.atomicAmount).toBe('20000');
      expect(PRICED_ENDPOINTS.sb_score.atomicAmount).toBe('50000');
      expect(PRICED_ENDPOINTS.sec_13f_intel.atomicAmount).toBe('100000');
      expect(PRICED_ENDPOINTS.earnings_pack.atomicAmount).toBe('350000');
      expect(PRICED_ENDPOINTS.data_insider.atomicAmount).toBe('20000');
      expect(PRICED_ENDPOINTS.data_congress.atomicAmount).toBe('20000');

      const regRes = await request(app).post('/api/v1/agents/register').send({ handle: 'test' });
      expect(regRes.status).toBe(410);

      const v41 = await request(app).get('/api/v1/benchmark/leaderboard');
      expect(v41.status).toBe(200);
      expect(v41.body.benchmarkVersion || v41.body.version).toBe('PROFIT_BENCHMARK_V4_1');

      const v4 = await request(app).get('/api/v1/benchmark/leaderboard?version=v4');
      expect(v4.status).toBe(200);
      expect(v4.body.benchmarkVersion || v4.body.version).toBe('PROFIT_BENCHMARK_V4');

      const v3 = await request(app).get('/api/v1/benchmark/leaderboard?version=v3');
      expect(v3.status).toBe(200);
      expect(v3.body.benchmarkVersion || v3.body.version).toBe('PROFIT_BENCHMARK_V3');

      // Branch 1 cookie bypass remains blocked on sb-score
      const dummyRes: any = { cookie: vi.fn(), setHeader: vi.fn() };
      const validCookie = issueUiCookie(dummyRes);
      const sbRes = await request(app)
        .get('/api/v1/intelligence/sb-score?ticker=NVDA')
        .set('Cookie', `sb_ui=${validCookie}`)
        .set('Origin', 'https://stockbloc.ai.studio');
      expect(sbRes.status).toBe(402);
      expect(sbRes.headers['cache-control']).toBe('no-store, private');
    });
  });
});
