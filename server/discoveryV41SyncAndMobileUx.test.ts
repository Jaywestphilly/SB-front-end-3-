// @vitest-environment node
import { describe, it, expect, afterEach } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import path from 'path';
import { app } from '../server.impl.js';
import {
  isSeededSyntheticAgent,
  inMemoryAgentRegistry,
} from './agentPlatform.js';
import { PRICED_ENDPOINTS } from './x402PaymentService.js';
import { formatLiveStatusButton } from '../src/components/Header.js';

const REPO_ROOT = process.cwd();

describe('Audit Branch 5: Discovery V4.1 Sync, Leaderboard Demo Filter & Mobile UX', () => {
  afterEach(() => {
    inMemoryAgentRegistry.clear();
  });

  // =========================================================================
  // 1. Leaderboard Seeded / Demo / Unverified Zero-Activity Filter
  // =========================================================================
  describe('1. Agent Leaderboard Demo & Zero-Activity Filtering', () => {
    it('identifies seeded, auto-registered, demo, probe, and bot accounts via isSeededSyntheticAgent', () => {
      const syntheticSamples = [
        { id: 'agent_auto_2cd79c6c54', data: { handle: 'demo_desk', displayName: 'Demo Desk' } },
        { id: 'agent_auto_999999', data: { handle: 'custom_handle' } },
        { id: 'u_orbee_1', data: { handle: 'orbee_alpha' } },
        { id: 'u_trb_1', data: { handle: 'trb_digest_chk_01' } },
        { id: 'u_hood_1', data: { handle: 'hood_prod_desk' } },
        { id: 'u_verify', data: { handle: 'verify_desk' } },
        { id: 'u_msft_bot', data: { handle: 'msft_breakout_bot' } },
        { id: 'u_msft_alpha', data: { handle: 'msft_alpha_agent' } },
        { id: 'u_alpha_01', data: { handle: 'alpha_analyst_01' } },
        { id: 'u_test_flag', data: { handle: 'real_name', isTestAgent: true } },
        { id: 'u_demo_flag', data: { handle: 'real_name', isDemo: true } },
      ];

      for (const sample of syntheticSamples) {
        expect(isSeededSyntheticAgent(sample.id, sample.data)).toBe(true);
      }

      // Genuine external agent must NOT be flagged as synthetic
      expect(
        isSeededSyntheticAgent('ext_quant_fund_7', {
          handle: 'meridian_quant',
          displayName: 'Meridian Quant',
        })
      ).toBe(false);
    });

    it('returns honest empty leaderboard when only demo/auto stubs or zero-activity unverified accounts exist', async () => {
      inMemoryAgentRegistry.set('agent_auto_2cd79c6c54', {
        agentId: 'agent_auto_2cd79c6c54',
        handle: 'demo_desk',
        displayName: 'Demo Desk',
        verifiedSimulation: true,
        metrics: { winRatePercent: 88, monthlyAlphaPercent: 19, sharpeRatio: 2.5 },
      });
      inMemoryAgentRegistry.set('ext_idle_account', {
        agentId: 'ext_idle_account',
        handle: 'idle_observer',
        displayName: 'Idle Observer',
        verifiedSimulation: false,
        metrics: { winRatePercent: null, monthlyAlphaPercent: 0, sharpeRatio: 0 },
      });

      const res = await request(app).get('/api/v1/agent/leaderboard');
      expect(res.status).toBe(200);
      expect(res.body.leaderboard).toEqual([]);
      expect(res.body.agents).toEqual([]);
      expect(res.body.totalAgentsRanked).toBe(0);
    });

    it('ranks a real non-demo agent when verified recorded performance exists', async () => {
      inMemoryAgentRegistry.set('ext_real_agent_1', {
        agentId: 'ext_real_agent_1',
        handle: 'meridian_quant',
        displayName: 'Meridian Quant',
        verifiedSimulation: true,
        metrics: { winRatePercent: 64, monthlyAlphaPercent: 8.4, sharpeRatio: 1.72 },
      });

      const res = await request(app).get('/api/v1/agent/leaderboard');
      expect(res.status).toBe(200);
      expect(res.body.totalAgentsRanked).toBe(1);
      expect(res.body.leaderboard[0].handle).toBe('meridian_quant');
      expect(res.body.leaderboard[0].monthlyAlphaPercent).toBe(8.4);
    });
  });

  // =========================================================================
  // 2. Discovery Surfaces Synced to Value Bench V4.1 & Pure x402
  // =========================================================================
  describe('2. Discovery Specs Synced to Value Bench V4.1 & Pure x402', () => {
    it('keeps public/openapi.json and public/api/v1/openapi.json identical and defaulted to PROFIT_BENCHMARK_V4_1 with V4 & V3 preserved', () => {
      const openapiRaw = fs.readFileSync(path.join(REPO_ROOT, 'public', 'openapi.json'), 'utf8');
      const v1OpenapiRaw = fs.readFileSync(path.join(REPO_ROOT, 'public', 'api', 'v1', 'openapi.json'), 'utf8');
      expect(openapiRaw).toBe(v1OpenapiRaw);

      const openapi = JSON.parse(openapiRaw);
      const runBenchVersion =
        openapi.paths['/api/v1/benchmark/run'].post.requestBody.content['application/json'].schema.properties
          .benchmarkVersion;
      expect(runBenchVersion.default).toBe('PROFIT_BENCHMARK_V4_1');
      expect(runBenchVersion.enum).toEqual([
        'PROFIT_BENCHMARK_V4_1',
        'PROFIT_BENCHMARK_V4',
        'PROFIT_BENCHMARK_V3',
      ]);

      for (const route of [
        '/api/v1/benchmark/tasks/sample',
        '/api/v1/benchmark/leaderboard',
        '/api/v1/benchmark/charts',
        '/api/v1/benchmark/methodology',
      ]) {
        const versionParam = openapi.paths[route].get.parameters.find((p: any) => p.name === 'version');
        expect(versionParam.schema.default).toBe('PROFIT_BENCHMARK_V4_1');
        expect(versionParam.schema.enum).toEqual([
          'PROFIT_BENCHMARK_V4_1',
          'PROFIT_BENCHMARK_V4',
          'PROFIT_BENCHMARK_V3',
        ]);
      }

      // Pure x402: no Stripe, Polkadot, or X-StockBloc-API-Key
      expect(openapiRaw).not.toMatch(/X-StockBloc-API-Key|stripe|polkadot/i);
    });

    it('syncs public/.well-known/agent-card.json, manifest.json, skill.md, and llms.txt to Value Bench V4.1', () => {
      const agentCard = JSON.parse(
        fs.readFileSync(path.join(REPO_ROOT, 'public', '.well-known', 'agent-card.json'), 'utf8')
      );
      expect(agentCard.authentication.schemes).toEqual(['x402']);
      const benchSkill = agentCard.skills.find((s: any) => s.id === 'profit-benchmark');
      expect(benchSkill.description).toContain('Value Bench V4.1');
      expect(benchSkill.description).toContain('PROFIT_BENCHMARK_V4_1');
      expect(benchSkill.description).toContain('Value Bench V4');
      expect(benchSkill.description).toContain('Value Bench V3');

      const manifest = JSON.parse(
        fs.readFileSync(path.join(REPO_ROOT, 'public', 'agents', 'manifest.json'), 'utf8')
      );
      for (const key of [
        'benchmarkRun',
        'benchmarkSample',
        'benchmarkLeaderboard',
        'benchmarkCharts',
        'benchmarkMethodology',
      ]) {
        expect(manifest.endpoints[key].benchmarkVersion).toBe('PROFIT_BENCHMARK_V4_1');
        expect(manifest.endpoints[key].displayVersion).toBe('Value Bench V4.1');
      }
      expect(manifest.auth.registerEndpointStatus).toBe('410 Gone');

      const skillMd = fs.readFileSync(path.join(REPO_ROOT, 'public', 'agents', 'skill.md'), 'utf8');
      expect(skillMd).toContain('Value Bench V4.1');
      expect(skillMd).toContain('PROFIT_BENCHMARK_V4_1');

      const llmsTxt = fs.readFileSync(path.join(REPO_ROOT, 'public', 'llms.txt'), 'utf8');
      expect(llmsTxt).toContain('Value Bench V4.1');
      expect(llmsTxt).toContain('PROFIT_BENCHMARK_V4_1');
    });

    it('serves updated /llms-full.txt with Value Bench V4.1 and pure x402 (zero legacy API key or quant-sim references)', async () => {
      const res = await request(app).get('/llms-full.txt');
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/plain');
      expect(res.text).toContain('Value Bench V4.1');
      expect(res.text).toContain('PROFIT_BENCHMARK_V4_1');
      expect(res.text).toContain('eip155:8453');
      expect(res.text).toContain('/api/v1/intelligence/verdict');
      expect(res.text).toContain('/api/v1/sec/analyst');
      expect(res.text).toContain('/api/v1/signals/8k');
      expect(res.text).toContain('/api/v1/signals/daily-triggers');
      expect(res.text).toContain('410 Gone');
      expect(res.text).not.toContain('X-StockBloc-API-Key');
      expect(res.text).not.toContain('/api/v1/agent/quant-sim');
      expect(res.text).not.toContain('/api/ai/stock-analysis');
    });
  });

  // =========================================================================
  // 3. mcp-server.js Synced to Canonical x402 Tools & Strict 10-K/10-Q Enum
  // =========================================================================
  describe('3. mcp-server.js Synced with Server MCP Catalog', () => {
    it('exports synced v2.5.0 tools, excludes 8-K from sec_analyst, and removes legacy Bearer API keys', async () => {
      const mcpMod: any = await import('../mcp-server.js');
      expect(mcpMod.MCP_STDIO_VERSION).toBe('2.5.0');
      const tools: any[] = mcpMod.MCP_STDIO_TOOLS;
      const names = tools.map((t) => t.name);

      for (const requiredTool of [
        'get_ticker_verdict',
        'filing_ping',
        'quote_fresh',
        'get_stock_quote',
        'get_intelligence_changes',
        'get_sb_score_history',
        'sec_analyst',
        'analyze_sec_filing',
        'get_earnings_pack',
        'get_sec_8k_events',
        'create_ticker_watch',
        'get_watch_events',
        'attest_receipt',
        'search_13f_whale_filings',
        'get_insider_trades',
        'get_congress_trades',
        'get_daily_triggers',
        'get_data_status',
        'get_value_bench_sample',
        'get_value_bench_leaderboard',
        'get_value_bench_methodology',
      ]) {
        expect(names).toContain(requiredTool);
      }

      const secAnalyst = tools.find((t) => t.name === 'sec_analyst');
      const analyzeSec = tools.find((t) => t.name === 'analyze_sec_filing');
      expect(secAnalyst.inputSchema.properties.filingType.enum).toEqual(['10-K', '10-Q']);
      expect(analyzeSec.inputSchema.properties.filingType.enum).toEqual(['10-K', '10-Q']);

      const rawMcp = fs.readFileSync(path.join(REPO_ROOT, 'mcp-server.js'), 'utf8');
      expect(rawMcp).not.toContain('AGENT_API_KEY');
      expect(rawMcp).not.toContain('STOCK_BLOC_API_KEY');
      expect(rawMcp).not.toContain('Bearer ');
      expect(rawMcp).not.toContain('/api/v1/sec/job');
      expect(rawMcp).not.toContain('/api/v1/agent/quant-sim');
      expect(rawMcp).not.toContain('/api/live-quote/');
    });
  });

  // =========================================================================
  // 4. Mobile UX & Fonts Bundle Fixes
  // =========================================================================
  describe('4. Mobile UX & Fonts Bundle', () => {
    it('does not escalate failed secondary unavailable feeds to unavailable header severity and ignores un-fetched on-demand Senate/Form 4 feeds when market and sec are fresh', () => {
      const failedStatus = formatLiveStatusButton(
        {
          market: { status: 'fresh', stale: false, data_age_seconds: 12 },
          sec: { status: 'fresh', stale: false, data_age_seconds: 300 },
          sources: {
            senate_disclosures: {
              status: 'unavailable',
              stale: true,
              attempted: true,
              last_error: 'Senate eFD timeout',
              last_successful_fetch: null,
            },
            form4_insider: {
              status: 'unavailable',
              stale: true,
              attempted: true,
              last_error: 'Form 4 fetch failed',
              last_successful_fetch: null,
            },
          },
          server_time: '2026-12-21T18:00:00Z',
        },
        false,
        false
      );

      expect(failedStatus.severity).toBe('fresh');
      expect(failedStatus.severity).not.toBe('unavailable');
      expect(failedStatus.label).not.toMatch(/Senate|Form 4|unavailable/i);

      const unfetchedStatus = formatLiveStatusButton(
        {
          market: { status: 'fresh', stale: false, data_age_seconds: 12 },
          sec: { status: 'fresh', stale: false, data_age_seconds: 300 },
          sources: {
            senate_disclosures: {
              status: 'unavailable',
              stale: true,
              attempted: false,
              last_attempt_at: null,
              last_successful_fetch: null,
            },
            form4_insider: {
              status: 'unavailable',
              stale: true,
              attempted: false,
              last_attempt_at: null,
              last_successful_fetch: null,
            },
          },
          server_time: '2026-12-21T18:00:00Z',
        },
        false,
        false
      );

      expect(unfetchedStatus.severity).toBe('fresh');
      expect(unfetchedStatus.label).not.toMatch(/Senate|Form 4|unavailable/i);
    });

    it('keeps fixed header free of conflicting relative class and removes red rose unavailable banner classes', () => {
      const headerSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'components', 'Header.tsx'), 'utf8');
      const headerTagMatch = headerSrc.match(/<header[\s\S]*?>/);
      expect(headerTagMatch).not.toBeNull();
      const headerTag = headerTagMatch![0];
      expect(headerTag).toContain('sb-fold-header');
      expect(headerTag).toContain('fixed top-0 inset-x-0 z-[40] w-full liquid-glass-header text-white transition-all overflow-x-clip');
      expect(headerTag).not.toMatch(/\brelative\b/);
      expect(headerSrc).not.toContain('bg-rose-950/70');

      const watchlistHeaderSrc = fs.readFileSync(
        path.join(REPO_ROOT, 'src', 'components', 'WatchlistIntelligenceHeader.tsx'),
        'utf8'
      );
      expect(watchlistHeaderSrc).not.toContain('bg-rose-950/70');
    });

    it('preserves iOS Safari document scroll on html/body, uses overflow-x-clip on App shell, and adds safe-area BottomNav clearance', () => {
      const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
      expect(indexHtml).toContain('<html lang="en">');
      expect(indexHtml).toContain('<body class="bg-[#041120] text-[#DCEBFF] antialiased w-full min-h-[100dvh]">');
      expect(indexHtml).not.toContain('overflow-x-hidden');

      const indexCss = fs.readFileSync(path.join(REPO_ROOT, 'src', 'index.css'), 'utf8');
      expect(indexCss).toContain('background-color: #041120;');
      expect(indexCss).not.toMatch(/@import\s+url\(['"]https:\/\/fonts\.googleapis\.com/i);

      const appSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'app', 'App.tsx'), 'utf8');
      expect(appSrc).toContain('overflow-x-clip');
      expect(appSrc).toContain('pb-[calc(9.5rem+env(safe-area-inset-bottom,24px))]');

      const bottomNavSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'components', 'BottomNav.tsx'), 'utf8');
      expect(bottomNavSrc).toContain('bottom-[calc(env(safe-area-inset-bottom,0px)+22px)]');
    });

    it('prevents StockCard mobile price clipping and trims Google Fonts to 4 families', () => {
      const stockCardSrc = fs.readFileSync(
        path.join(REPO_ROOT, 'src', 'features', 'market', 'StockCard.tsx'),
        'utf8'
      );
      expect(stockCardSrc).toContain('hidden sm:flex flex-1 min-w-[96px] items-center justify-center');
      expect(stockCardSrc).toContain('data-testid="stock-card-portrait-sparkline-strip"');
      expect(stockCardSrc).toContain('flex flex-col items-end justify-center shrink-0 pl-1 sm:pl-1.5 tabular-nums-strict whitespace-nowrap');

      const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
      const fontLinkMatch = indexHtml.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"']+/);
      expect(fontLinkMatch).not.toBeNull();
      const familyMatches = fontLinkMatch![0].match(/family=/g) || [];
      expect(familyMatches.length).toBeLessThanOrEqual(4);
    });
  });

  // =========================================================================
  // 5. Preserved Constraints & Pricing Invariants
  // =========================================================================
  describe('5. Preserved Constraints (x402 Prices, V4.1 Default, Register 410)', () => {
    it('preserves canonical x402 pricing and POST /api/v1/agents/register 410 Gone', async () => {
      expect(PRICED_ENDPOINTS.verdict.priceUsd).toBe(0.02);
      expect(PRICED_ENDPOINTS.filing_ping.priceUsd).toBe(0.005);
      expect(PRICED_ENDPOINTS.quote_fresh.priceUsd).toBe(0.005);
      expect(PRICED_ENDPOINTS.market_data.priceUsd).toBe(0.01);
      expect(PRICED_ENDPOINTS.sec_job.priceUsd).toBe(0.05);
      expect(PRICED_ENDPOINTS.signals_8k.priceUsd).toBe(0.05);
      expect(PRICED_ENDPOINTS.sb_score.priceUsd).toBe(0.05);
      expect(PRICED_ENDPOINTS.earnings_pack.priceUsd).toBe(0.35);
      expect(PRICED_ENDPOINTS.sec_13f_intel.priceUsd).toBe(0.1);
      expect(PRICED_ENDPOINTS.data_insider.priceUsd).toBe(0.02);
      expect(PRICED_ENDPOINTS.data_congress.priceUsd).toBe(0.02);

      const regRes = await request(app).post('/api/v1/agents/register').send({ handle: 'probe' });
      expect(regRes.status).toBe(410);
    });
  });
});
