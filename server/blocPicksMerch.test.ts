import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  BLOC_PICKS_FALLBACK_PRODUCTS,
  SHOPIFY_BLOC_PICKS_COLLECTION_URL,
  SHOPIFY_BLOC_PICKS_JSON_URL,
  clearBlocPicksMerchCache,
  getBlocPicksMerch,
  mapShopifyBlocPicksProducts,
} from "./blocPicksMerch.js";

const EXPECTED_16_FALLBACK = [
  ["Ring The Bell Jacquard Crewneck", "$124.99", "ring-the-bell-jacquard-crewneck"],
  ["Market Close Jacquard Cardigan", "$119.99", "market-close-jacquard-cardigan"],
  ["Philly Woodcut Hoodie", "$89.99", "philly-woodcut-hoodie"],
  ["Old English Bell Hoodie", "$119.99", "old-english-bell-hoodie"],
  ["Bell Camo Crewneck", "$99.99", "bell-camo-crewneck"],
  ["Capital Carry Duffle", "$129.99", "capital-carry-duffle"],
  ["Executive Crest Polo", "$79.99", "executive-crest-polo"],
  ["Graffiti Bell Tee", "$49.99", "graffiti-bell-tee-1"],
  ["Stock Bloc Denim Bucket Hat", "$39.99", "sb-bell-denim-bucket-hat"],
  ["Stock Bloc Rising Chart Letterman Jacket", "$91.99", "rising-chart-letterman-jacket"],
  ["Stock Bloc SB Bell Sherpa Jacket", "$104.99", "sb-bell-sherpa-jacket"],
  ["Gothic Bell Front-Hit Tee", "$54.99", "gothic-bell-front-hit-tee"],
  ["City of Alpha Vintage Art Tee", "$54.99", "city-of-alpha-vintage-art-tee"],
  ["Diagonal Blueprint Front-Hit Tee", "$54.99", "diagonal-blueprint-front-hit-tee"],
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
        title: "Stock Bloc Rising Chart Letterman Jacket",
        handle: "rising-chart-letterman-jacket",
        variants: [{ price: "93.99" }, { price: "91.99" }, { price: "95.00" }],
        images: [
          { src: "https://cdn.shopify.com/first.jpg" },
          { src: "https://cdn.shopify.com/second.jpg" },
        ],
      },
    ]);

    expect(mapped).toEqual([
      {
        id: "rising-chart-letterman-jacket",
        title: "Stock Bloc Rising Chart Letterman Jacket",
        handle: "rising-chart-letterman-jacket",
        price: "$91.99",
        priceAmount: 91.99,
        image: "https://cdn.shopify.com/first.jpg",
        url: "https://thestockbloc.myshopify.com/products/rising-chart-letterman-jacket",
      },
    ]);
  });

  it("fetches live Shopify Bloc Picks server-side and serves short-TTL cached response without hitting Shopify repeatedly", async () => {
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
    expect(first.products).toHaveLength(1);
    expect(first.products[0].price).toBe("$124.99");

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

  it("returns the exact 16-product fallback list in exact order when Shopify fetch fails", async () => {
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
    }

    // Confirm BLOC_PICKS_FALLBACK_PRODUCTS contains zero stale legacy products
    const allTitles = BLOC_PICKS_FALLBACK_PRODUCTS.map((p) => p.title).join(" ");
    expect(allTitles).not.toMatch(/Neon Logo|Quiet Snow|Bomber|Data Centers/i);
  });
});
