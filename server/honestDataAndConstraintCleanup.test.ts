// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { app } from '../server.impl.js';
import { getSystemReadinessStatus } from './agentSecurity.js';
import { PRICED_ENDPOINTS, clearX402SettlementRegistry } from './x402PaymentService.js';
import { resetSourceFetchRegistry } from './dataStatusService.js';
import { issueUiCookie } from './uiSession.js';
import { inMemoryAgentRegistry, globalActiveTradeIdeas } from './agentPlatform.js';

describe('Audit Branch 3: Honest Data & Constraint Cleanup Verification Suite', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    resetSourceFetchRegistry();
    clearX402SettlementRegistry();
    inMemoryAgentRegistry.clear();
    globalActiveTradeIdeas.length = 0;
    process.env.X402_RECIPIENT_ADDRESS = '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708';
    process.env.SB_UI_COOKIE_SECRET = 'branch3_test_cookie_secret_32_bytes_minimum!';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetSourceFetchRegistry();
    clearX402SettlementRegistry();
    process.env = { ...originalEnv };
  });

  describe('1. Live synthetic data removed (honest empty / zero states)', () => {
    it('returns honest empty vaults array on /api/v1/web3/vaults and /api/web3/vaults', async () => {
      for (const route of ['/api/v1/web3/vaults', '/api/web3/vaults']) {
        const res = await request(app).get(route);
        expect(res.status).toBe(200);
        expect(res.body.vaults).toEqual([]);
        expect(res.body.totalVaults).toBe(0);
        expect(res.body.synthetic).toBe(false);
        expect(JSON.stringify(res.body)).not.toContain('142.85 BTC');
        expect(JSON.stringify(res.body)).not.toContain('485,200 DOT');
      }
    });

    it('returns honest empty agent leaderboard and trade ideas when no real agents exist', async () => {
      for (const route of ['/api/v1/agent/leaderboard', '/api/v1/agents/leaderboard', '/api/v1/leaderboards']) {
        const res = await request(app).get(route);
        expect(res.status).toBe(200);
        expect(res.body.leaderboard).toEqual([]);
        expect(res.body.agents).toEqual([]);
        expect(res.body.totalAgentsRanked).toBe(0);
        const raw = JSON.stringify(res.body);
        expect(raw).not.toContain('Gemini Spark Alpha');
        expect(raw).not.toContain('Nexus Tsunami Quant');
        expect(raw).not.toContain('Capital Flow Sentinel');
        expect(raw).not.toContain('Dyson Swarm Scout');
        expect(raw).not.toContain('Deep Alpha V3');
      }

      const ideasRes = await request(app).get('/api/v1/agents/trade-ideas');
      expect(ideasRes.status).toBe(200);
      expect(ideasRes.body.tradeIdeas).toEqual([]);
      expect(ideasRes.body.totalActiveIdeas).toBe(0);
    });

    it('returns honest empty tickers/news on /api/stock-news when live quotes fail (zero hardcoded prices or DOT)', async () => {
      vi.spyOn(global, 'fetch').mockRejectedValue(new Error('Network down'));

      const res = await request(app).get('/api/stock-news');
      expect(res.status).toBe(200);
      expect(res.body.synthetic).toBe(false);
      expect(res.body.status).toBe('unavailable');
      expect(res.body.data.tickers).toEqual([]);
      expect(res.body.data.news).toEqual([]);
      const raw = JSON.stringify(res.body);
      expect(raw).not.toContain('108.8');
      expect(raw).not.toContain('64250');
      expect(raw).not.toContain('6.85');
      expect(raw).not.toContain('Polkadot');
    });

    it('removes hardcoded fake earnings, credits, Stripe, and Polkadot payouts from DeveloperEarnings.tsx', () => {
      const src = fs.readFileSync(
        path.resolve(process.cwd(), 'src/features/developer/DeveloperEarnings.tsx'),
        'utf8'
      );
      expect(src).not.toContain('creditsBalance: 3450');
      expect(src).not.toContain('usdSettledBalance: 4800');
      expect(src).not.toContain('lifetimeNetEarnings: 4560');
      expect(src).not.toContain('tx_settle_9941a');
      expect(src).not.toContain('tx_settle_8832b');
      expect(src).not.toContain('Stripe Express');
      expect(src).not.toContain('Connect Stripe');
      expect(src).not.toContain('Connect Polkadot Wallet');
    });
  });

  describe('2. Retired Stripe, credits, subscription, and Polkadot routes return 410 Gone', () => {
    it('returns 410 Gone with Cache-Control: no-store, private across all retired routes', async () => {
      const postRoutes = [
        { path: '/api/stripe/create-checkout-session', code: 'STRIPE_RETIRED' },
        { path: '/api/stripe/webhook', code: 'STRIPE_RETIRED' },
        { path: '/api/webhooks/stripe', code: 'STRIPE_RETIRED' },
        { path: '/api/v1/agent/credits/refill', code: 'CREDITS_RETIRED' },
        { path: '/api/v1/agents/credits/refill', code: 'CREDITS_RETIRED' },
        { path: '/api/agents/credits/refill', code: 'CREDITS_RETIRED' },
        { path: '/api/v1/subscriptions', code: 'SUBSCRIPTIONS_RETIRED' },
        { path: '/api/v1/web3/wallets/connect', code: 'POLKADOT_WEB3_RETIRED' },
        { path: '/api/v1/web3/verify-prediction', code: 'POLKADOT_WEB3_RETIRED' },
      ];

      for (const r of postRoutes) {
        const res = await request(app).post(r.path).send({});
        expect(res.status, `Expected 410 on POST ${r.path}`).toBe(410);
        expect(res.body.code).toBe(r.code);
        expect(res.headers['cache-control']).toBe('no-store, private');
      }

      const getRoutes = [
        { path: '/api/stripe/verify-session', code: 'STRIPE_RETIRED' },
        { path: '/api/checkout/verify-session', code: 'STRIPE_RETIRED' },
        { path: '/api/subscriptions', code: 'SUBSCRIPTIONS_RETIRED' },
        { path: '/api/membership', code: 'SUBSCRIPTIONS_RETIRED' },
        { path: '/api/polkadot', code: 'POLKADOT_RETIRED' },
        { path: '/api/v1/polkadot/status', code: 'POLKADOT_RETIRED' },
        { path: '/api/v1/web3/proof-of-alpha', code: 'POLKADOT_WEB3_RETIRED' },
      ];

      for (const r of getRoutes) {
        const res = await request(app).get(r.path);
        expect(res.status, `Expected 410 on GET ${r.path}`).toBe(410);
        expect(res.body.code).toBe(r.code);
        expect(res.headers['cache-control']).toBe('no-store, private');
      }
    });
  });

  describe('3. System readiness does NOT degrade for Stripe or Polkadot', () => {
    it('reports status READY in production with no Stripe key and no Polkadot treasury', async () => {
      process.env.NODE_ENV = 'production';
      process.env.AGENT_ENV = 'production';
      process.env.PAYMENT_MODE = 'production';
      process.env.STRIPE_SECRET_KEY = '';
      process.env.STRIPE_WEBHOOK_SECRET = '';
      process.env.POLKADOT_TREASURY_ADDRESS = '';
      process.env.X402_RECIPIENT_ADDRESS = '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708';
      process.env.CDP_API_KEY_ID = 'cdp_live_key_id';
      process.env.CDP_API_KEY_SECRET = 'cdp_live_key_secret';

      const readiness = getSystemReadinessStatus();
      expect(readiness.status).toBe('READY');
      expect(readiness.productionSafe).toBe(true);
      expect(readiness.stripe.status).toBe('retired');
      expect(readiness.polkadot.status).toBe('retired');
      expect(readiness.platformCredits.status).toBe('retired');
      expect(readiness.settlementEngine.rails).toEqual(['X402_BASE_USDC']);
      expect(readiness.components?.paymentRails?.X402_BASE_USDC?.status).toBe('ready');

      const httpRes = await request(app).get('/api/v1/system/readiness');
      expect(httpRes.status).toBe(200);
      expect(httpRes.body.status).toBe('READY');
    });
  });

  describe('4. UI cleanup: membership CTA, credit packs, Stripe modal, register form, Polkadot UI removed', () => {
    it('verifies cleaned UI components contain no membership subscriptions, credit packs, Stripe modals, register forms, or Polkadot wallets', () => {
      const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

      const blocPage = read('src/components/BlocMembershipPage.tsx');
      expect(blocPage).not.toContain('whop.com');
      expect(blocPage).not.toContain('$19/month');
      expect(blocPage).not.toContain('Join The Bloc');

      const storePage = read('src/components/ProductStorePricing.tsx');
      expect(storePage).not.toContain('Stripe Payments Live');
      expect(storePage).not.toContain('StripeCheckoutModal');
      expect(storePage).not.toContain('agent_credits_1000');
      expect(storePage).not.toContain('api_bundle_25');
      expect(storePage).not.toContain('api_bundle_50');
      expect(storePage).toContain('thestockbloc.myshopify.com');
      expect(storePage).toContain('youtube.com/@stockbloc');
      expect(storePage).toContain('/report');

      const stripeModal = read('src/components/StripeCheckoutModal.tsx');
      expect(stripeModal).not.toContain('/api/stripe/create-checkout-session');
      expect(stripeModal).toContain('() => null');

      const web3Hub = read('src/features/web3/DotBtcWeb3Hub.tsx');
      expect(web3Hub).not.toContain('Talisman');
      expect(web3Hub).not.toContain('SubWallet');
      expect(web3Hub).not.toContain('Polkadot.js');

      const web3Modal = read('src/components/Web3WalletModal.tsx');
      expect(web3Modal).toContain('() => null');

      const brandHub = read('src/components/BrandLandingHub.tsx');
      expect(brandHub).not.toContain('Join The Bloc');
      expect(brandHub).not.toContain('href="/bloc"');

      const footer = read('src/components/Footer.tsx');
      expect(footer).not.toContain('href="/bloc"');

      const bottomNav = read('src/components/BottomNav.tsx');
      expect(bottomNav).not.toContain('tab: "bloc"');

      const topNav = read('src/components/TopNavbar.tsx');
      expect(topNav).not.toContain('Web3 Alpha & Settlement Rails (DOT / BTC)');

      const createAgentForm = read('src/features/developer/CreateAgentForm.tsx');
      expect(createAgentForm).not.toContain('/api/v1/agents/create');

      const agentDir = read('src/features/agents/AgentDirectory.tsx');
      expect(agentDir).not.toContain('/api/v1/agents/register');
    });
  });

  describe('5. Preserved report placeholder, merch, x402 prices, V4.1, register 410, and Branch 1 + 2 hardening', () => {
    it('preserves /report placeholder without Stripe checkout, /report/checkout 410, prices, V4.1/V4/V3, register 410, cookie block, helmet, and fresh-boot 503', async () => {
      // Report path placeholder without Stripe checkout
      const reportRes = await request(app).get('/report');
      expect(reportRes.status).toBe(200);
      expect(reportRes.text).toContain('/api/v1/sec/job/sample');
      expect(reportRes.text).not.toContain('buy.stripe.com');
      expect(reportRes.text).not.toContain('action="/report/checkout"');

      const reportCheckoutRes = await request(app).get('/report/checkout?ticker=AAPL&form=10-K');
      expect(reportCheckoutRes.status).toBe(410);

      // Canonical x402 prices intact
      expect(PRICED_ENDPOINTS.verdict.atomicAmount).toBe('20000');
      expect(PRICED_ENDPOINTS.filing_ping.atomicAmount).toBe('5000');
      expect(PRICED_ENDPOINTS.quote_fresh.atomicAmount).toBe('5000');
      expect(PRICED_ENDPOINTS.market_data.atomicAmount).toBe('10000');
      expect(PRICED_ENDPOINTS.sb_score.atomicAmount).toBe('50000');
      expect(PRICED_ENDPOINTS.sec_job.atomicAmount).toBe('50000');
      expect(PRICED_ENDPOINTS.sec_13f_intel.atomicAmount).toBe('100000');
      expect(PRICED_ENDPOINTS.earnings_pack.atomicAmount).toBe('350000');
      expect(PRICED_ENDPOINTS.data_insider.atomicAmount).toBe('20000');
      expect(PRICED_ENDPOINTS.data_congress.atomicAmount).toBe('20000');

      // Register 410 intact
      const regRes = await request(app).post('/api/v1/agents/register').send({ handle: 'test' });
      expect(regRes.status).toBe(410);

      // Value Bench V4.1 default + V4 + V3 intact
      const v41 = await request(app).get('/api/v1/benchmark/leaderboard');
      expect(v41.status).toBe(200);
      expect(v41.body.benchmarkVersion || v41.body.version).toBe('PROFIT_BENCHMARK_V4_1');

      const v4 = await request(app).get('/api/v1/benchmark/leaderboard?version=v4');
      expect(v4.status).toBe(200);
      expect(v4.body.benchmarkVersion || v4.body.version).toBe('PROFIT_BENCHMARK_V4');

      const v3 = await request(app).get('/api/v1/benchmark/leaderboard?version=v3');
      expect(v3.status).toBe(200);
      expect(v3.body.benchmarkVersion || v3.body.version).toBe('PROFIT_BENCHMARK_V3');

      // Branch 1 cookie bypass remains blocked
      const dummyRes: any = { cookie: vi.fn(), setHeader: vi.fn() };
      const validCookie = issueUiCookie(dummyRes);
      const sbRes = await request(app)
        .get('/api/v1/intelligence/sb-score?ticker=NVDA')
        .set('Cookie', `sb_ui=${validCookie}`)
        .set('Origin', 'https://stockbloc.ai.studio');
      expect(sbRes.status).toBe(402);

      // Branch 2 fresh-boot insider/congress free 503 before 402 + helmet headers intact
      const insiderRes = await request(app).get('/api/v1/data/insider?ticker=NVDA');
      expect(insiderRes.status).toBe(503);
      expect(insiderRes.body.charged).toBe(false);
      expect(insiderRes.headers['x-powered-by']).toBeUndefined();
      expect(insiderRes.headers['x-content-type-options']).toBe('nosniff');
    });
  });
});
