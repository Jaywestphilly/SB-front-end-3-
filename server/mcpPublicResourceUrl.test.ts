// @vitest-environment node
import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { decodePaymentRequiredHeader } from '@x402/core/http';
import { app } from '../server.impl.js';
import {
  CANONICAL_PUBLIC_ORIGIN,
  resolvePublicOrigin,
  sanitizePublicOrigin,
  requestTrustsForwardedHeaders,
} from './publicOrigin.js';
import {
  PAID_MCP_TOOLS,
  buildMcpPaymentRequiredResponse,
  resolveInternalMcpBaseUrl,
} from './mcpService.js';
import {
  BASE_USDC_CONTRACT,
  getX402RecipientAddress,
  PRICED_ENDPOINTS,
} from './x402PaymentService.js';

const INTERNAL_ADDRESS = /127\.0\.0\.1|localhost|0\.0\.0\.0|\[::1\]|::1/i;
const INTERNAL_PORT = /:(3000|8080|5173)\b/;

function assertNoInternalAddress(serialized: string) {
  expect(serialized).not.toMatch(INTERNAL_ADDRESS);
  expect(serialized).not.toMatch(INTERNAL_PORT);
}

describe('Public MCP and x402 resource URLs', () => {
  it('ignores untrusted forwarded host and proto, and never advertises loopback', () => {
    const spoofed: any = {
      protocol: 'http',
      get: (header: string) => {
        const lower = header.toLowerCase();
        if (lower === 'host') return '127.0.0.1:3000';
        if (lower === 'x-forwarded-host') return 'evil.example';
        if (lower === 'x-forwarded-proto') return 'http';
        return undefined;
      },
      headers: {
        host: '127.0.0.1:3000',
        'x-forwarded-host': 'evil.example',
        'x-forwarded-proto': 'http',
      },
      socket: { localPort: 3000, remoteAddress: '127.0.0.1' },
    };

    expect(requestTrustsForwardedHeaders(spoofed)).toBe(false);
    expect(resolvePublicOrigin(spoofed)).toBe(CANONICAL_PUBLIC_ORIGIN);
    expect(resolveInternalMcpBaseUrl(spoofed)).toBe('http://127.0.0.1:3000');
    expect(sanitizePublicOrigin('http://127.0.0.1:3000')).toBe(CANONICAL_PUBLIC_ORIGIN);
    expect(sanitizePublicOrigin('http://localhost:8080')).toBe(CANONICAL_PUBLIC_ORIGIN);
    expect(sanitizePublicOrigin('https://stockbloc.ai.studio')).toBe(CANONICAL_PUBLIC_ORIGIN);
  });

  it('honors forwarded host and proto only from a trusted proxy, and still rejects internal targets', async () => {
    const trustedApp = express();
    trustedApp.set('trust proxy', 1);
    trustedApp.get('/origin', (req, res) => {
      res.json({
        origin: resolvePublicOrigin(req),
        trusted: requestTrustsForwardedHeaders(req),
      });
    });

    const canonical = await request(trustedApp)
      .get('/origin')
      .set('X-Forwarded-Host', 'stockbloc.ai.studio')
      .set('X-Forwarded-Proto', 'https');
    expect(canonical.body.trusted).toBe(true);
    expect(canonical.body.origin).toBe('https://stockbloc.ai.studio');

    const upgraded = await request(trustedApp)
      .get('/origin')
      .set('X-Forwarded-Host', 'stockbloc.ai.studio')
      .set('X-Forwarded-Proto', 'http');
    expect(upgraded.body.origin).toBe('https://stockbloc.ai.studio');

    const loopback = await request(trustedApp)
      .get('/origin')
      .set('X-Forwarded-Host', '127.0.0.1:3000')
      .set('X-Forwarded-Proto', 'http');
    expect(loopback.body.origin).toBe(CANONICAL_PUBLIC_ORIGIN);

    const spoofedPublic = await request(trustedApp)
      .get('/origin')
      .set('X-Forwarded-Host', 'evil.example')
      .set('X-Forwarded-Proto', 'https');
    expect(spoofedPublic.body.origin).toBe(CANONICAL_PUBLIC_ORIGIN);

    const fallsBackToHost: any = {
      app: trustedApp,
      protocol: 'http',
      headers: {
        host: 'www.stockbloc.ai.studio',
        'x-forwarded-host': '127.0.0.1:3000',
        'x-forwarded-proto': 'http',
      },
      get(name: string) {
        const value = this.headers[name.toLowerCase()];
        return typeof value === 'string' ? value : undefined;
      },
      socket: { remoteAddress: '127.0.0.1' },
    };
    expect(requestTrustsForwardedHeaders(fallsBackToHost)).toBe(true);
    expect(resolvePublicOrigin(fallsBackToHost)).toBe('https://www.stockbloc.ai.studio');

    const untrustedApp = express();
    untrustedApp.set('trust proxy', false);
    untrustedApp.get('/origin', (req, res) => {
      res.json({
        origin: resolvePublicOrigin(req),
        trusted: requestTrustsForwardedHeaders(req),
      });
    });
    const ignored = await request(untrustedApp)
      .get('/origin')
      .set('Host', 'stockbloc.ai.studio')
      .set('X-Forwarded-Host', '127.0.0.1:3000')
      .set('X-Forwarded-Proto', 'http');
    expect(ignored.body.trusted).toBe(false);
    expect(ignored.body.origin).toBe(CANONICAL_PUBLIC_ORIGIN);
  });

  it('builds a public https resource URL for every paid MCP tool', () => {
    for (const toolName of PAID_MCP_TOOLS) {
      const built = buildMcpPaymentRequiredResponse(toolName, 'http://127.0.0.1:3000', 'unit');
      const payload = built.result.structuredContent;
      expect(payload.resource.url).toBe(`${CANONICAL_PUBLIC_ORIGIN}/api/mcp/rpc#${toolName}`);
      expect(payload.x402Version).toBe(2);
      expect(payload.accepts[0].asset).toBe(BASE_USDC_CONTRACT);
      expect(payload.accepts[0].payTo).toBe(getX402RecipientAddress());
      assertNoInternalAddress(JSON.stringify(built));
    }
  });

  it('returns a public resource URL for unpaid get_ticker_verdict and preserves the x402 challenge', async () => {
    const res = await request(app)
      .post('/api/mcp/rpc')
      .set('Host', '127.0.0.1:3000')
      .set('X-Forwarded-Host', '127.0.0.1:3000')
      .set('X-Forwarded-Proto', 'http')
      .send({
        jsonrpc: '2.0',
        id: 'verdict_unpaid',
        method: 'tools/call',
        params: {
          name: 'get_ticker_verdict',
          arguments: { ticker: 'NVDA' },
        },
      });

    expect(res.status).toBe(200);
    const payload = res.body.result.structuredContent;
    expect(payload.status).toBe('payment_required');
    expect(payload.statusCode).toBe(402);
    expect(payload.x402Version).toBe(2);
    expect(payload.resource.url).toBe('https://stockbloc.ai.studio/api/mcp/rpc#get_ticker_verdict');
    expect(payload.accepts[0].amount).toBe(PRICED_ENDPOINTS.verdict.atomicAmount);
    expect(payload.accepts[0].amount).toBe('20000');
    expect(payload.accepts[0].asset).toBe(BASE_USDC_CONTRACT);
    expect(payload.accepts[0].payTo).toBe(getX402RecipientAddress());
    expect(payload.paymentDetails.facilitator).toBe('Coinbase Developer Platform (CDP) Facilitator');
    expect(payload.paymentDetails.facilitatorUrl).toBe('https://api.cdp.coinbase.com/platform/v2/x402');
    expect(payload.paymentDetails.instructions).toContain('transferWithAuthorization');
    expect(payload.resource.description).toContain('Free sample: https://stockbloc.ai.studio/api/v1/intelligence/verdict/sample');
    expect(payload.paymentDetails.priceUsd).toBe(0.02);
    assertNoInternalAddress(JSON.stringify(res.body));
    expect(res.body.result._meta['x402/payment-required'].resource.url).toBe(payload.resource.url);
  });

  it('keeps REST 402 resource URLs on the public origin', async () => {
    const res = await request(app)
      .get('/api/v1/market/quote?symbol=AAPL')
      .set('X-Forwarded-Host', '127.0.0.1:3000')
      .set('X-Forwarded-Proto', 'http');

    expect(res.status).toBe(402);
    expect(res.body.x402Version).toBe(2);
    expect(res.body.resource.url).toBe('https://stockbloc.ai.studio/api/v1/market/quote?symbol=AAPL');
    expect(res.body.accepts[0].amount).toBe('10000');
    expect(res.body.accepts[0].asset).toBe(BASE_USDC_CONTRACT);
    expect(res.body.accepts[0].payTo).toBe(getX402RecipientAddress());
    expect(res.body.paymentDetails.facilitator).toContain('Coinbase');
    expect(res.body.resource.description).toContain('Free sample: https://stockbloc.ai.studio/api/v1/market/quote/sample');

    const headerObj = decodePaymentRequiredHeader(res.headers['payment-required']);
    expect(headerObj.resource.url).toBe(res.body.resource.url);
    assertNoInternalAddress(JSON.stringify(res.body));
    assertNoInternalAddress(res.headers['payment-required']);
  });

  it('does not publish internal addresses in discovery, well-known x402, or MCP manifests', async () => {
    const [x402Res, mcpRes, manifestRes, llmsRes, mcpConfigRes] = await Promise.all([
      request(app).get('/.well-known/x402').set('X-Forwarded-Host', '127.0.0.1:3000'),
      request(app).get('/.well-known/mcp.json').set('X-Forwarded-Host', 'localhost:3000'),
      request(app).get('/api/v1/agents/manifest.json').set('Host', '127.0.0.1:3000'),
      request(app).get('/llms-full.txt').set('X-Forwarded-Proto', 'http').set('X-Forwarded-Host', '127.0.0.1:3000'),
      request(app).get('/mcp.json').set('X-Forwarded-Proto', 'http').set('X-Forwarded-Host', '127.0.0.1:8080'),
    ]);

    expect(x402Res.status).toBe(200);
    expect(mcpRes.status).toBe(200);
    expect(manifestRes.status).toBe(200);
    expect(llmsRes.status).toBe(200);
    expect(mcpConfigRes.status).toBe(200);

    expect(mcpRes.body.transport.url).toBe('https://stockbloc.ai.studio/api/mcp/rpc');
    expect(mcpConfigRes.body.httpServer.url).toBe('https://stockbloc.ai.studio/api/mcp/rpc');
    expect(llmsRes.text).toContain('https://stockbloc.ai.studio/api/mcp/rpc');
    expect(llmsRes.text).toContain('https://stockbloc.ai.studio/.well-known/x402');

    for (const body of [x402Res.text, mcpRes.text, manifestRes.text, llmsRes.text, mcpConfigRes.text]) {
      assertNoInternalAddress(body);
    }
  });
});
