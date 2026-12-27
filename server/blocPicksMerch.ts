export const SHOPIFY_BLOC_PICKS_COLLECTION_URL =
  "https://thestockbloc.myshopify.com/collections/bloc-picks";

export const SHOPIFY_BLOC_PICKS_JSON_URL =
  "https://thestockbloc.myshopify.com/collections/bloc-picks/products.json?limit=50";

export const BLOC_PICKS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const BLOC_PICKS_FALLBACK_RETRY_MS = 60 * 1000; // 1 minute retry after upstream failure

export interface BlocPicksMerchItem {
  id: string;
  title: string;
  handle: string;
  price: string;
  priceAmount: number;
  image: string;
  url: string;
}

export interface BlocPicksMerchResponse {
  collectionUrl: string;
  source: "shopify_live" | "fallback";
  fetchedAt: string;
  count: number;
  products: BlocPicksMerchItem[];
}

interface ShopifyVariantRaw {
  price?: string | number | null;
}

interface ShopifyImageRaw {
  src?: string | null;
}

export interface ShopifyProductRaw {
  title?: string | null;
  handle?: string | null;
  variants?: ShopifyVariantRaw[] | null;
  images?: ShopifyImageRaw[] | null;
}

export const HOME_BLOC_PICKS_EXCLUDED_HANDLES: ReadonlySet<string> = new Set([
  "sb-bell-denim-bucket-hat",
  "rising-chart-letterman-jacket",
  "sb-bell-sherpa-jacket",
  "diagonal-blueprint-front-hit-tee",
]);

export const HOME_BLOC_PICKS_CANONICAL_ORDER: readonly string[] = [
  "paid-in-full",
  "one-billion-dollars",
  "pursuit-of-happiness",
  "warrens-buffet",
  "ring-the-bell-jacquard-crewneck",
  "market-close-jacquard-cardigan",
  "philly-woodcut-hoodie",
  "old-english-bell-hoodie",
  "bell-camo-crewneck",
  "capital-carry-duffle",
  "executive-crest-polo",
  "graffiti-bell-tee-1",
  "gothic-bell-front-hit-tee",
  "city-of-alpha-vintage-art-tee",
  "city-of-alpha-sweatsuit-hoodie",
  "city-of-alpha-sweatsuit-sweatpants",
];

const CANONICAL_ORDER_INDEX: ReadonlyMap<string, number> = new Map(
  HOME_BLOC_PICKS_CANONICAL_ORDER.map((handle, index) => [handle, index])
);

export function curateHomeBlocPicksProducts<T extends { handle: string }>(
  products: readonly T[]
): T[] {
  return products
    .filter((item) => !HOME_BLOC_PICKS_EXCLUDED_HANDLES.has(item.handle))
    .map((item, originalIndex) => ({
      item,
      originalIndex,
      rank: CANONICAL_ORDER_INDEX.get(item.handle) ?? Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => a.rank - b.rank || a.originalIndex - b.originalIndex)
    .map((entry) => entry.item);
}

/**
 * Exact 16-item Home Bloc Picks fallback list in canonical order when Shopify fetch fails.
 * Zero invented products, prices, or handles.
 */
export const BLOC_PICKS_FALLBACK_PRODUCTS: readonly BlocPicksMerchItem[] = [
  {
    id: "paid-in-full",
    title: "Paid In Full",
    price: "$39.99",
    priceAmount: 39.99,
    handle: "paid-in-full",
    url: "https://thestockbloc.myshopify.com/products/paid-in-full",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/paid-in-full-darkwall-gallery-exact-mockup.jpg?v=1798349046",
  },
  {
    id: "one-billion-dollars",
    title: "One Billion Dollars",
    price: "$39.99",
    priceAmount: 39.99,
    handle: "one-billion-dollars",
    url: "https://thestockbloc.myshopify.com/products/one-billion-dollars",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/one-billion-dollars-darkwall-gallery-exact-mockup.jpg?v=1798349064",
  },
  {
    id: "pursuit-of-happiness",
    title: "The Pursuit of Happiness",
    price: "$39.99",
    priceAmount: 39.99,
    handle: "pursuit-of-happiness",
    url: "https://thestockbloc.myshopify.com/products/pursuit-of-happiness",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/pursuit-of-happiness-darkwall-gallery-exact-mockup.jpg?v=1798351486",
  },
  {
    id: "warrens-buffet",
    title: "Warren's Buffet",
    price: "$39.99",
    priceAmount: 39.99,
    handle: "warrens-buffet",
    url: "https://thestockbloc.myshopify.com/products/warrens-buffet",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/warrens-buffet-darkwall-gallery-exact-mockup.jpg?v=1798351507",
  },
  {
    id: "ring-the-bell-jacquard-crewneck",
    title: "Ring The Bell Jacquard Crewneck",
    price: "$124.99",
    priceAmount: 124.99,
    handle: "ring-the-bell-jacquard-crewneck",
    url: "https://thestockbloc.myshopify.com/products/ring-the-bell-jacquard-crewneck",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/ring-the-bell-jacquard-crewneck_0_5d7cfa48-68c8-4b5c-b1de-aeb627947e06.jpg?v=1797544442",
  },
  {
    id: "market-close-jacquard-cardigan",
    title: "Market Close Jacquard Cardigan",
    price: "$119.99",
    priceAmount: 119.99,
    handle: "market-close-jacquard-cardigan",
    url: "https://thestockbloc.myshopify.com/products/market-close-jacquard-cardigan",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/market-close-jacquard-cardigan_0_79202350-1a1f-48d3-b94d-f9e26331ca7e.jpg?v=1797544458",
  },
  {
    id: "philly-woodcut-hoodie",
    title: "Philly Woodcut Hoodie",
    price: "$89.99",
    priceAmount: 89.99,
    handle: "philly-woodcut-hoodie",
    url: "https://thestockbloc.myshopify.com/products/philly-woodcut-hoodie",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/philly-woodcut-hoodie-jay-front.jpg?v=1797654215",
  },
  {
    id: "old-english-bell-hoodie",
    title: "Old English Bell Hoodie",
    price: "$119.99",
    priceAmount: 119.99,
    handle: "old-english-bell-hoodie",
    url: "https://thestockbloc.myshopify.com/products/old-english-bell-hoodie",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/old-english-bell-hoodie-jay-front.jpg?v=1797653919",
  },
  {
    id: "bell-camo-crewneck",
    title: "Bell Camo Crewneck",
    price: "$99.99",
    priceAmount: 99.99,
    handle: "bell-camo-crewneck",
    url: "https://thestockbloc.myshopify.com/products/bell-camo-crewneck",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/bell-camo-crewneck-material-front-2026-12-18.jpg?v=1797655037",
  },
  {
    id: "capital-carry-duffle",
    title: "Capital Carry Duffle",
    price: "$129.99",
    priceAmount: 129.99,
    handle: "capital-carry-duffle",
    url: "https://thestockbloc.myshopify.com/products/capital-carry-duffle",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/capital-carry-duffle-jay-clean-front.jpg?v=1797656666",
  },
  {
    id: "executive-crest-polo",
    title: "Executive Crest Polo",
    price: "$79.99",
    priceAmount: 79.99,
    handle: "executive-crest-polo",
    url: "https://thestockbloc.myshopify.com/products/executive-crest-polo",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/executive-crest-polo-jay-front.jpg?v=1797655643",
  },
  {
    id: "graffiti-bell-tee-1",
    title: "Graffiti Bell Tee",
    price: "$49.99",
    priceAmount: 49.99,
    handle: "graffiti-bell-tee-1",
    url: "https://thestockbloc.myshopify.com/products/graffiti-bell-tee-1",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/graffiti-bell-tee-jay-upload.jpg?v=1797656400",
  },
  {
    id: "gothic-bell-front-hit-tee",
    title: "Gothic Bell Front-Hit Tee",
    price: "$54.99",
    priceAmount: 54.99,
    handle: "gothic-bell-front-hit-tee",
    url: "https://thestockbloc.myshopify.com/products/gothic-bell-front-hit-tee",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/gothic-bell-front-hit-tee-jay-upload_289ce7f8-1c25-4f57-8cf0-b6e6a5770810.jpg?v=1797652680",
  },
  {
    id: "city-of-alpha-vintage-art-tee",
    title: "City of Alpha Vintage Art Tee",
    price: "$54.99",
    priceAmount: 54.99,
    handle: "city-of-alpha-vintage-art-tee",
    url: "https://thestockbloc.myshopify.com/products/city-of-alpha-vintage-art-tee",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/city-of-alpha-vintage-art-tee-jay-upload.jpg?v=1797652988",
  },
  {
    id: "city-of-alpha-sweatsuit-hoodie",
    title: "City of Alpha Sweatsuit Hoodie",
    price: "$89.99",
    priceAmount: 89.99,
    handle: "city-of-alpha-sweatsuit-hoodie",
    url: "https://thestockbloc.myshopify.com/products/city-of-alpha-sweatsuit-hoodie",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/city-of-alpha-sweatsuit-hoodie-jay-upload.jpg?v=1797653305",
  },
  {
    id: "city-of-alpha-sweatsuit-sweatpants",
    title: "City of Alpha Sweatsuit Sweatpants",
    price: "$69.99",
    priceAmount: 69.99,
    handle: "city-of-alpha-sweatsuit-sweatpants",
    url: "https://thestockbloc.myshopify.com/products/city-of-alpha-sweatsuit-sweatpants",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/city-of-alpha-sweatsuit-sweatpants-jay-upload.jpg?v=1797653514",
  },
];

export function extractLowestVariantPrice(
  variants?: ShopifyVariantRaw[] | null
): number | null {
  if (!Array.isArray(variants) || variants.length === 0) return null;
  let lowest = Infinity;
  for (const variant of variants) {
    const parsed = parseFloat(String(variant?.price ?? ""));
    if (Number.isFinite(parsed) && parsed > 0 && parsed < lowest) {
      lowest = parsed;
    }
  }
  return Number.isFinite(lowest) ? lowest : null;
}

export function mapShopifyBlocPicksProducts(
  rawProducts: ShopifyProductRaw[] | null | undefined
): BlocPicksMerchItem[] {
  if (!Array.isArray(rawProducts)) return [];
  const mapped: BlocPicksMerchItem[] = [];
  for (const p of rawProducts) {
    const title = String(p?.title ?? "").trim();
    const handle = String(p?.handle ?? "").trim();
    const lowestPrice = extractLowestVariantPrice(p?.variants);
    const firstImage = String(p?.images?.[0]?.src ?? "").trim();
    if (!title || !handle || lowestPrice === null) continue;
    mapped.push({
      id: handle,
      title,
      handle,
      price: `$${lowestPrice.toFixed(2)}`,
      priceAmount: lowestPrice,
      image: firstImage,
      url: `https://thestockbloc.myshopify.com/products/${handle}`,
    });
  }
  return mapped;
}

interface CachedBlocPicksEntry {
  expiresAtMs: number;
  payload: BlocPicksMerchResponse;
}

let cachedBlocPicks: CachedBlocPicksEntry | null = null;

export function clearBlocPicksMerchCache(): void {
  cachedBlocPicks = null;
}

export async function getBlocPicksMerch(options?: {
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
  nowMs?: number;
}): Promise<BlocPicksMerchResponse> {
  const nowMs = options?.nowMs ?? Date.now();
  const forceRefresh = options?.forceRefresh === true;

  if (!forceRefresh && cachedBlocPicks && nowMs < cachedBlocPicks.expiresAtMs) {
    return cachedBlocPicks.payload;
  }

  const fetchFn = options?.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7000);

  try {
    const response = await fetchFn(SHOPIFY_BLOC_PICKS_JSON_URL, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "StockBloc-Server/1.0",
      },
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`Shopify Bloc Picks HTTP ${response.status}`);
    }

    const json = (await response.json()) as { products?: ShopifyProductRaw[] };
    const products = curateHomeBlocPicksProducts(
      mapShopifyBlocPicksProducts(json?.products)
    );
    if (products.length === 0) {
      throw new Error("Shopify Bloc Picks returned empty product list");
    }

    const payload: BlocPicksMerchResponse = {
      collectionUrl: SHOPIFY_BLOC_PICKS_COLLECTION_URL,
      source: "shopify_live",
      fetchedAt: new Date(nowMs).toISOString(),
      count: products.length,
      products,
    };

    cachedBlocPicks = {
      expiresAtMs: nowMs + BLOC_PICKS_CACHE_TTL_MS,
      payload,
    };
    return payload;
  } catch {
    clearTimeout(timeoutId);
    const fallbackPayload: BlocPicksMerchResponse = {
      collectionUrl: SHOPIFY_BLOC_PICKS_COLLECTION_URL,
      source: "fallback",
      fetchedAt: new Date(nowMs).toISOString(),
      count: BLOC_PICKS_FALLBACK_PRODUCTS.length,
      products: [...BLOC_PICKS_FALLBACK_PRODUCTS],
    };

    cachedBlocPicks = {
      expiresAtMs: nowMs + BLOC_PICKS_FALLBACK_RETRY_MS,
      payload: fallbackPayload,
    };
    return fallbackPayload;
  }
}
