import fs from "fs";
import path from "path";
import { describe, it, expect } from "vitest";
import {
  CANONICAL_ORIGIN,
  PUBLIC_SEO_ROUTES,
  SITEMAP_LASTMOD,
  generateSitemapXml,
  getSitemapRoutes,
  renderPublicPageHtml,
  resolveSeoRoute,
} from "./seoRoutes.js";

const INDEX_HTML_PATH = path.resolve(process.cwd(), "index.html");
const PUBLIC_SITEMAP_PATH = path.resolve(process.cwd(), "public/sitemap.xml");
const PUBLIC_ROBOTS_PATH = path.resolve(process.cwd(), "public/robots.txt");

describe("SEO routes, server HTML rendering, sitemap.xml, and robots.txt", () => {
  const indexTemplate = fs.readFileSync(INDEX_HTML_PATH, "utf-8");

  it("ensures every route in PUBLIC_SEO_ROUTES has a strictly unique title and non-empty metadata", () => {
    const titles = new Set<string>();
    const paths = new Set<string>();

    for (const route of PUBLIC_SEO_ROUTES) {
      expect(paths.has(route.path), `Duplicate route path: ${route.path}`).toBe(false);
      paths.add(route.path);

      expect(titles.has(route.title), `Duplicate title on ${route.path}: ${route.title}`).toBe(false);
      titles.add(route.title);

      expect(route.title.trim().length).toBeGreaterThan(10);
      expect(route.description.trim().length).toBeGreaterThan(25);
      expect(route.heading.trim().length).toBeGreaterThan(2);
      expect(route.summary.trim().length).toBeGreaterThan(20);
    }
  });

  it("renders unique title, description, canonical, Open Graph, GSC comment, and H1 for every sitemap route", () => {
    const sitemapRoutes = getSitemapRoutes();
    expect(sitemapRoutes.length).toBeGreaterThanOrEqual(30);

    const renderedTitles = new Set<string>();

    for (const route of sitemapRoutes) {
      expect(route.path.startsWith("/")).toBe(true);
      expect(route.path.includes("?")).toBe(false);
      expect(route.path.includes("#")).toBe(false);
      expect(route.path.startsWith("/api")).toBe(false);

      const { html, canonicalUrl, noindex } = renderPublicPageHtml(indexTemplate, route.path, {});
      expect(noindex).toBe(false);
      expect(canonicalUrl).toBe(
        route.path === "/" ? `${CANONICAL_ORIGIN}/` : `${CANONICAL_ORIGIN}${route.path}`
      );

      const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
      expect(titleMatch).not.toBeNull();
      const title = titleMatch![1];
      expect(renderedTitles.has(title), `Duplicate rendered title: ${title}`).toBe(false);
      renderedTitles.add(title);

      expect(html).toContain(`<link rel="canonical" href="${canonicalUrl}" />`);
      expect(html).toContain(`<meta name="description" content="`);
      expect(html).toContain(`<meta property="og:title" content="`);
      expect(html).toContain(`<meta property="og:description" content="`);
      expect(html).toContain(`<meta property="og:url" content="${canonicalUrl}" />`);
      expect(html).toContain('<meta name="google-site-verification" content="0x-Vy7FhE5CIvY7D5P9flfr6qDZfGdJVb4L1LRSYM6g" />');
      expect(html).toContain("<h1");
      expect(html).not.toContain('name="robots" content="noindex');
    }
  });

  it("renders Dyson Swarm (/labs/dyson-swarm) with dedicated Dyson Swarm orbital telemetry metadata and crawlable H1", () => {
    const { html, canonicalUrl, noindex } = renderPublicPageHtml(
      indexTemplate,
      "/labs/dyson-swarm",
      {}
    );

    expect(noindex).toBe(false);
    expect(canonicalUrl).toBe(`${CANONICAL_ORIGIN}/labs/dyson-swarm`);
    expect(html).toContain("<title>Stock Bloc Labs | Dyson Swarm &amp; Orbital Telemetry</title>");
    expect(html).toContain("Dyson Swarm orbital telemetry");
    expect(html).toMatch(/<h1[^>]*>Dyson Swarm &amp; Orbital Telemetry<\/h1>/);
    expect(html).toContain("/api/v1/space/telemetry ($0.05 USDC x402)");
    expect(html).toContain('<meta name="google-site-verification" content="0x-Vy7FhE5CIvY7D5P9flfr6qDZfGdJVb4L1LRSYM6g" />');
  });

  it("canonicalizes query-parameter variants and alias routes cleanly with noindex", () => {
    const homeStock = renderPublicPageHtml(indexTemplate, "/", { stock: "NVDA" });
    expect(homeStock.canonicalUrl).toBe(`${CANONICAL_ORIGIN}/`);
    expect(homeStock.noindex).toBe(true);
    expect(homeStock.html).toContain(`<link rel="canonical" href="${CANONICAL_ORIGIN}/" />`);
    expect(homeStock.html).toContain(`<meta name="robots" content="noindex, follow" />`);

    const watchlistStock = renderPublicPageHtml(indexTemplate, "/watchlist", { stock: "NVDA" });
    expect(watchlistStock.canonicalUrl).toBe(`${CANONICAL_ORIGIN}/watchlist`);
    expect(watchlistStock.noindex).toBe(true);

    const aliasResolved = resolveSeoRoute("/what-changed");
    expect(aliasResolved.spec.path).toBe("/");
    expect(aliasResolved.isAlias).toBe(true);
    const aliasRendered = renderPublicPageHtml(indexTemplate, "/what-changed", {});
    expect(aliasRendered.canonicalUrl).toBe(`${CANONICAL_ORIGIN}/`);
    expect(aliasRendered.noindex).toBe(true);

    const myBlocRendered = renderPublicPageHtml(indexTemplate, "/my-bloc", {});
    expect(myBlocRendered.noindex).toBe(true);
  });

  it("keeps public/sitemap.xml synchronized with generateSitemapXml() and excludes junk routes", () => {
    const generated = generateSitemapXml();
    const onDisk = fs.readFileSync(PUBLIC_SITEMAP_PATH, "utf-8");

    expect(onDisk.trim()).toBe(generated.trim());
    expect(generated).toContain(`<lastmod>${SITEMAP_LASTMOD}</lastmod>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/labs</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/labs/dyson-swarm</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/labs/satellite-map</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/labs/forecasts</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/labs/backtest</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/labs/research</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/labs/arena</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/education</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/education/ai-basics</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/education/ai-glossary</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/education/mit-courses</loc>`);
    expect(generated).toContain(`<lastmod>2026-12-15</lastmod>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/terms</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/privacy</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/merch</loc>`);
    expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}/build</loc>`);
    expect(
      generated.match(new RegExp(`<loc>${CANONICAL_ORIGIN}/build</loc>`, "g"))
    ).toHaveLength(1);

    // Must exclude APIs, local/checkout/admin pages, aliases, and query variants
    expect(generated).not.toContain("/api/");
    expect(generated).not.toContain("/my-bloc");
    expect(generated).not.toContain("/checkout/success");
    expect(generated).not.toContain("/developers/earnings");
    expect(generated).not.toContain("/what-changed");
    expect(generated).not.toContain("?stock=");
  });

  it("serves /education as a real indexable hub (not an alias) alongside /education/ai-basics and /education/ai-glossary", () => {
    const eduResolved = resolveSeoRoute("/education");
    expect(eduResolved.spec.path).toBe("/education");
    expect(eduResolved.isAlias).toBe(false);

    const eduRendered = renderPublicPageHtml(indexTemplate, "/education", {});
    expect(eduRendered.noindex).toBe(false);
    expect(eduRendered.canonicalUrl).toBe(`${CANONICAL_ORIGIN}/education`);
    expect(eduRendered.html).toMatch(/<h1[^>]*>Stock Bloc Education<\/h1>/);
    expect(eduRendered.html).toContain('href="/education/ai-basics"');
    expect(eduRendered.html).toContain('href="/education/ai-glossary"');
    expect(eduRendered.html).toContain('href="/education/mit-courses"');
    expect(eduRendered.html).toContain('href="/ai-revolution"');

    const aiRevRendered = renderPublicPageHtml(indexTemplate, "/ai-revolution", {});
    expect(aiRevRendered.noindex).toBe(false);
    expect(aiRevRendered.canonicalUrl).toBe(`${CANONICAL_ORIGIN}/ai-revolution`);
    expect(aiRevRendered.html).toContain('href="/education/ai-basics"');

    const basicsRendered = renderPublicPageHtml(indexTemplate, "/education/ai-basics", {});
    expect(basicsRendered.noindex).toBe(false);
    expect(basicsRendered.canonicalUrl).toBe(`${CANONICAL_ORIGIN}/education/ai-basics`);
    expect(basicsRendered.html).toMatch(/<h1[^>]*>Start Here: AI Basics<\/h1>/);

    const glossaryRendered = renderPublicPageHtml(indexTemplate, "/education/ai-glossary", {});
    expect(glossaryRendered.noindex).toBe(false);
    expect(glossaryRendered.canonicalUrl).toBe(`${CANONICAL_ORIGIN}/education/ai-glossary`);
    expect(glossaryRendered.html).toMatch(/<h1[^>]*>AI Glossary<\/h1>/);
  });

  it("excludes redirecting /books route from sitemap and updates lastmod on cleaned side pages", () => {
    const generated = generateSitemapXml();
    expect(generated).not.toContain(`${CANONICAL_ORIGIN}/books</loc>`);

    const cleanedSidePages = [
      "/community",
      "/ai-revolution",
      "/pricing",
      "/education/playbooks",
      "/education/youtube",
      "/education/small-business",
      "/real-estate",
      "/credit-hub",
    ];

    for (const p of cleanedSidePages) {
      const route = PUBLIC_SEO_ROUTES.find((r) => r.path === p);
      expect(route?.lastmod).toBe("2026-12-15");
      expect(generated).toContain(`<loc>${CANONICAL_ORIGIN}${p}</loc>\n    <lastmod>2026-12-15</lastmod>`);
    }
  });

  it("preserves robots.txt allow and AI crawler rules while advertising sitemap.xml", () => {
    const robots = fs.readFileSync(PUBLIC_ROBOTS_PATH, "utf-8");
    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Allow: /");
    expect(robots).toContain("User-agent: GPTBot");
    expect(robots).toContain("User-agent: ClaudeBot");
    expect(robots).toContain("User-agent: PerplexityBot");
    expect(robots).toContain(`Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`);
  });
});

