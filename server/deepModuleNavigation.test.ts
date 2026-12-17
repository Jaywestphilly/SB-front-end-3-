import fs from 'fs';
import path from 'path';
import { describe, it, expect } from 'vitest';
import {
  resolveSeoRoute,
  renderPublicPageHtml,
  generateSitemapXml,
  PUBLIC_SEO_ROUTES,
} from './seoRoutes';
import { INITIAL_STOCKS } from '../src/data/stocks';

const ROOT = process.cwd();
const SITEMAP_PATH = path.join(ROOT, 'public', 'sitemap.xml');
const INDEX_HTML_PATH = path.join(ROOT, 'index.html');

function extractSitemapPaths(xml: string): string[] {
  const locs = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1].trim());
  return locs.map((loc) => {
    const parsed = new URL(loc);
    return parsed.pathname || '/';
  });
}

describe('Deep-module direct links, sitemap parity, 404s, redirects & zero seed prices', () => {
  const sitemapXml = fs.readFileSync(SITEMAP_PATH, 'utf8');
  const indexHtml = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
  const sitemapPaths = extractSitemapPaths(sitemapXml);

  it('keeps public/sitemap.xml in sync with generateSitemapXml() and includes /terminal', () => {
    expect(sitemapXml.trim()).toBe(generateSitemapXml().trim());
    expect(sitemapPaths).toContain('/terminal');
    expect(sitemapPaths).not.toContain('/podcasts');
    expect(sitemapPaths).not.toContain('/watch');
    expect(sitemapPaths).not.toContain('/apple-watch');
  });

  it('cold-loads EVERY sitemap route with a unique <title>, 200 OK (notFound=false), and non-home content marker', () => {
    expect(sitemapPaths.length).toBeGreaterThanOrEqual(15);

    const homeResolved = resolveSeoRoute('/');
    const homeRendered = renderPublicPageHtml(indexHtml, '/');
    const homeTitleMatch = homeRendered.html.match(/<title>([^<]+)<\/title>/i);
    const homeTitle = homeTitleMatch?.[1]?.trim() || '';
    expect(homeRendered.notFound).toBe(false);
    expect(homeRendered.noindex).toBe(false);
    expect(homeTitle.length).toBeGreaterThan(5);

    const seenTitles = new Map<string, string>();

    for (const routePath of sitemapPaths) {
      const rendered = renderPublicPageHtml(indexHtml, routePath);
      expect(rendered.notFound, `Expected ${routePath} to resolve (not 404)`).toBe(false);
      expect(rendered.noindex, `Expected sitemap route ${routePath} to be indexable`).toBe(false);
      expect(rendered.html).not.toContain('noindex');

      const titleMatch = rendered.html.match(/<title>([^<]+)<\/title>/i);
      const title = titleMatch?.[1]?.trim() || '';
      expect(title.length, `Missing <title> for ${routePath}`).toBeGreaterThan(5);

      const duplicateOf = seenTitles.get(title);
      expect(
        duplicateOf,
        `Duplicate <title> "${title}" shared by ${duplicateOf} and ${routePath}`
      ).toBeUndefined();
      seenTitles.set(title, routePath);

      if (routePath !== '/') {
        const { spec } = resolveSeoRoute(routePath);
        expect(spec.path).toBe(routePath);
        expect(spec.heading).not.toBe(homeResolved.spec.heading);
        const unescapedHtml = rendered.html.replace(/&amp;/g, '&');
        expect(unescapedHtml).toContain(spec.heading.slice(0, 20));
      }
    }
  });

  it('marks every non-sitemap secondary SEO route as noindex (explicitly excluded from sitemap)', () => {
    const nonSitemapRoutes = PUBLIC_SEO_ROUTES.filter((r) => !r.inSitemap);
    expect(nonSitemapRoutes.length).toBeGreaterThan(0);

    for (const route of nonSitemapRoutes) {
      expect(
        route.indexable,
        `Non-sitemap route ${route.path} must explicitly set indexable: false`
      ).toBe(false);
      const rendered = renderPublicPageHtml(indexHtml, route.path);
      expect(rendered.notFound).toBe(false);
      expect(rendered.noindex).toBe(true);
      expect(rendered.html).toContain('noindex');
    }
  });

  it('returns real 404 NotFound state (notFound=true + noindex, nofollow) for unknown routes and removed dead routes', () => {
    const unknownPaths = [
      '/this-route-does-not-exist',
      '/random/deep/404-path',
      '/podcasts',
      '/watch',
      '/apple-watch',
    ];

    for (const badPath of unknownPaths) {
      const resolved = resolveSeoRoute(badPath);
      expect(resolved.isNotFound, `Expected ${badPath} to be isNotFound`).toBe(true);
      expect(resolved.spec.indexable).toBe(false);

      const rendered = renderPublicPageHtml(indexHtml, badPath);
      expect(rendered.notFound).toBe(true);
      expect(rendered.noindex).toBe(true);
      expect(rendered.html).toContain('noindex, nofollow');
      expect(rendered.html).toMatch(/<title>[^<]*404[^<]*<\/title>/i);
    }
  });

  it('resolves both /ticker/:symbol and /stock/:symbol cold with unique ticker metadata and canonical /ticker/:symbol', () => {
    for (const sym of ['NVDA', 'ANT']) {
      const tickerRendered = renderPublicPageHtml(indexHtml, `/ticker/${sym}`);
      expect(tickerRendered.notFound).toBe(false);
      expect(tickerRendered.canonicalUrl).toBe(`https://stockbloc.ai.studio/ticker/${sym}`);
      expect(tickerRendered.html).toContain(sym);

      const stockRendered = renderPublicPageHtml(indexHtml, `/stock/${sym}`);
      expect(stockRendered.notFound).toBe(false);
      expect(stockRendered.canonicalUrl).toBe(`https://stockbloc.ai.studio/ticker/${sym}`);
      expect(stockRendered.noindex).toBe(true);
      expect(stockRendered.html).toContain(sym);
    }
  });

  it('keeps server redirects for /markets -> /watchlist and /shop -> /merch and preserves 410 register route', () => {
    const serverImpl = fs.readFileSync(path.join(ROOT, 'server.impl.ts'), 'utf8');
    expect(serverImpl).toContain("'/markets': '/watchlist'");
    expect(serverImpl).toContain("'/shop': '/merch'");
    expect(serverImpl).toContain('410');
  });

  it('ships ZERO hardcoded seed prices in INITIAL_STOCKS or client market modules', () => {
    expect(INITIAL_STOCKS.length).toBeGreaterThan(50);
    for (const stock of INITIAL_STOCKS) {
      expect(stock.price, `Hardcoded price on ${stock.symbol}`).toBe(0);
      expect(stock.change, `Hardcoded change on ${stock.symbol}`).toBe(0);
      expect(stock.changePercent, `Hardcoded changePercent on ${stock.symbol}`).toBe(0);
      expect(stock.quotePending, `quotePending must be true on ${stock.symbol}`).toBe(true);
      expect(stock.sparkline, `Hardcoded sparkline on ${stock.symbol}`).toEqual([]);
      if (stock.history) {
        const allHistoryEmpty = Object.values(stock.history).every(
          (series) => Array.isArray(series) && series.length === 0
        );
        expect(allHistoryEmpty, `Hardcoded history points on ${stock.symbol}`).toBe(true);
      }
    }

    const auditedClientFiles = [
      'src/data/stocks.ts',
      'src/components/BloombergTerminalModal.tsx',
      'src/components/TsunamiVolatilityTicker.tsx',
      'src/features/research/WarGovUfoHub.tsx',
      'src/features/realestate/HousingAffordabilityMortgageEngine.tsx',
      'src/utils/stockBlocApi.ts',
    ];
    const forbiddenSeedLiterals = [
      '138.25',
      '5,912.40',
      '20,410.15',
      '96,400',
      '468.20',
      '79800',
      '67450',
      '172.5',
      '8420.0',
    ];

    for (const relPath of auditedClientFiles) {
      const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
      for (const literal of forbiddenSeedLiterals) {
        expect(
          content.includes(literal),
          `Found forbidden hardcoded seed price "${literal}" in ${relPath}`
        ).toBe(false);
      }
    }
  });
});
