import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  BLOC_PICKS_FALLBACK_PRODUCTS,
  HOME_BLOC_PICKS_EXCLUDED_HANDLES,
  SHOPIFY_BLOC_PICKS_COLLECTION_URL,
  SHOPIFY_BLOC_PICKS_JSON_URL,
  clearBlocPicksMerchCache,
  curateHomeBlocPicksProducts,
  getBlocPicksMerch,
  mapShopifyBlocPicksProducts,
} from "./blocPicksMerch.js";

const EXPECTED_16_FALLBACK = [
  ["Paid In Full", "$39.99", "paid-in-full"],
  ["One Billion Dollars", "$39.99", "one-billion-dollars"],
  ["The Pursuit of Happiness", "$39.99", "pursuit-of-happiness"],
  ["Warren's Buffet", "$39.99", "warrens-buffet"],
  ["Ring The Bell Jacquard Crewneck", "$124.99", "ring-the-bell-jacquard-crewneck"],
  ["Market Close Jacquard Cardigan", "$119.99", "market-close-jacquard-cardigan"],
  ["Philly Woodcut Hoodie", "$89.99", "philly-woodcut-hoodie"],
  ["Old English Bell Hoodie", "$119.99", "old-english-bell-hoodie"],
  ["Bell Camo Crewneck", "$99.99", "bell-camo-crewneck"],
  ["Capital Carry Duffle", "$129.99", "capital-carry-duffle"],
  ["Executive Crest Polo", "$79.99", "executive-crest-polo"],
  ["Graffiti Bell Tee", "$49.99", "graffiti-bell-tee-1"],
  ["Gothic Bell Front-Hit Tee", "$54.99", "gothic-bell-front-hit-tee"],
  ["City of Alpha Vintage Art Tee", "$54.99", "city-of-alpha-vintage-art-tee"],
  ["City of Alpha Sweatsuit Hoodie", "$89.99", "city-of-alpha-sweatsuit-hoodie"],
  ["City of Alpha Sweatsuit Sweatpants", "$69.99", "city-of-alpha-sweatsuit-sweatpants"],
] as const;

describe("server/blocPicksMerch — live Shopify Bloc Picks server fetch, short cache & exact 16-item fallback", () => {
  beforeEach(() => {
    clearBlocPicksMerchCache();
  });

  it("maps Shopify title, handle, first image, lowest variant price, and exact product URL", () => {
    const mapped = mapShopifyBlocPicksProducts([
      {
        title: "Paid In Full",
        handle: "paid-in-full",
        variants: [{ price: "43.99" }, { price: "39.99" }, { price: "41.99" }],
        images: [
          { src: "https://cdn.shopify.com/first.jpg" },
          { src: "https://cdn.shopify.com/second.jpg" },
        ],
      },
    ]);

    expect(mapped).toEqual([
      {
        id: "paid-in-full",
        title: "Paid In Full",
        handle: "paid-in-full",
        price: "$39.99",
        priceAmount: 39.99,
        image: "https://cdn.shopify.com/first.jpg",
        url: "https://thestockbloc.myshopify.com/products/paid-in-full",
      },
    ]);
  });

  it("fetches live Shopify Bloc Picks server-side, excludes removed Home Picks items, orders canonically, and serves short-TTL cache", async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      expect(String(url)).toBe(SHOPIFY_BLOC_PICKS_JSON_URL);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          products: [
            {
              title: "Ring The Bell Jacquard Crewneck",
              handle: "ring-the-bell-jacquard-crewneck",
              variants: [{ price: "124.99" }],
              images: [{ src: "https://cdn.shopify.com/bell.jpg" }],
            },
            {
              title: "Stock Bloc Denim Bucket Hat",
              handle: "sb-bell-denim-bucket-hat",
              variants: [{ price: "39.99" }],
              images: [{ src: "https://cdn.shopify.com/bucket.jpg" }],
            },
            {
              title: "Warren's Buffet",
              handle: "warrens-buffet",
              variants: [{ price: "39.99" }],
              images: [{ src: "https://cdn.shopify.com/warren.jpg" }],
            },
            {
              title: "Paid In Full",
              handle: "paid-in-full",
              variants: [{ price: "39.99" }],
              images: [{ src: "https://cdn.shopify.com/paid.jpg" }],
            },
            {
              title: "Diagonal Blueprint Front-Hit Tee",
              handle: "diagonal-blueprint-front-hit-tee",
              variants: [{ price: "54.99" }],
              images: [{ src: "https://cdn.shopify.com/diag.jpg" }],
            },
          ],
        }),
      } as unknown as Response;
    });

    const first = await getBlocPicksMerch({
      fetchImpl: fetchMock as unknown as typeof fetch,
      nowMs: 1_000_000,
    });
    expect(first.source).toBe("shopify_live");
    expect(first.collectionUrl).toBe(SHOPIFY_BLOC_PICKS_COLLECTION_URL);
    expect(first.products.map((p) => p.handle)).toEqual([
      "paid-in-full",
      "warrens-buffet",
      "ring-the-bell-jacquard-crewneck",
    ]);
    expect(first.products[0].price).toBe("$39.99");

    // Second call within 5-minute TTL hits cache
    const second = await getBlocPicksMerch({
      fetchImpl: fetchMock as unknown as typeof fetch,
      nowMs: 1_000_000 + 60_000,
    });
    expect(second.source).toBe("shopify_live");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // After TTL expires, refreshes from Shopify
    await getBlocPicksMerch({
      fetchImpl: fetchMock as unknown as typeof fetch,
      nowMs: 1_000_000 + 6 * 60_000,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns the exact 16-product fallback list in exact order when Shopify fetch fails and excludes removed Home Picks items", async () => {
    const failingFetch = vi.fn(async () => {
      throw new Error("Upstream timeout");
    });

    const res = await getBlocPicksMerch({
      fetchImpl: failingFetch as unknown as typeof fetch,
      nowMs: 2_000_000,
    });

    expect(res.source).toBe("fallback");
    expect(res.collectionUrl).toBe(SHOPIFY_BLOC_PICKS_COLLECTION_URL);
    expect(res.count).toBe(16);
    expect(res.products).toHaveLength(16);

    const tuples = res.products.map((p) => [p.title, p.price, p.handle]);
    expect(tuples).toEqual(EXPECTED_16_FALLBACK);

    for (const p of res.products) {
      expect(p.url).toBe(`https://thestockbloc.myshopify.com/products/${p.handle}`);
      expect(HOME_BLOC_PICKS_EXCLUDED_HANDLES.has(p.handle)).toBe(false);
    }

    // Confirm BLOC_PICKS_FALLBACK_PRODUCTS contains zero excluded or stale legacy products
    const allTitles = BLOC_PICKS_FALLBACK_PRODUCTS.map((p) => p.title).join(" ");
    expect(allTitles).not.toMatch(
      /Neon Logo|Quiet Snow|Bomber|Data Centers|Bucket Hat|Letterman|Sherpa|Diagonal Blueprint/i
    );

    // Direct helper check for all 4 excluded handles
    const curated = curateHomeBlocPicksProducts([
      { handle: "sb-bell-denim-bucket-hat" },
      { handle: "rising-chart-letterman-jacket" },
      { handle: "sb-bell-sherpa-jacket" },
      { handle: "diagonal-blueprint-front-hit-tee" },
      { handle: "warrens-buffet" },
      { handle: "pursuit-of-happiness" },
      { handle: "one-billion-dollars" },
      { handle: "paid-in-full" },
    ]);
    expect(curated.map((x) => x.handle)).toEqual([
      "paid-in-full",
      "one-billion-dollars",
      "pursuit-of-happiness",
      "warrens-buffet",
    ]);
  });
});
