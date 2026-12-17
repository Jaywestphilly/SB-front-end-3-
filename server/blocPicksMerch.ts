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

/**
 * Exact 16-item fallback list in canonical order when Shopify fetch fails.
 * Zero invented products, prices, or handles.
 */
export const BLOC_PICKS_FALLBACK_PRODUCTS: readonly BlocPicksMerchItem[] = [
  {
    id: "ring-the-bell-jacquard-crewneck",
    title: "Ring The Bell Jacquard Crewneck",
    price: "$124.99",
    priceAmount: 124.99,
    handle: "ring-the-bell-jacquard-crewneck",
    url: "https://thestockbloc.myshopify.com/products/ring-the-bell-jacquard-crewneck",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/ring-the-bell-jacquard-crewneck_0.jpg?v=1797536888",
  },
  {
    id: "market-close-jacquard-cardigan",
    title: "Market Close Jacquard Cardigan",
    price: "$119.99",
    priceAmount: 119.99,
    handle: "market-close-jacquard-cardigan",
    url: "https://thestockbloc.myshopify.com/products/market-close-jacquard-cardigan",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/market-close-jacquard-cardigan_0.jpg?v=1797536904",
  },
  {
    id: "philly-woodcut-hoodie",
    title: "Philly Woodcut Hoodie",
    price: "$89.99",
    priceAmount: 89.99,
    handle: "philly-woodcut-hoodie",
    url: "https://thestockbloc.myshopify.com/products/philly-woodcut-hoodie",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/philly-woodcut-hoodie_0_4cc42904-7bf2-48b9-b8b0-fdd37098ac7b.jpg?v=1797538801",
  },
  {
    id: "old-english-bell-hoodie",
    title: "Old English Bell Hoodie",
    price: "$119.99",
    priceAmount: 119.99,
    handle: "old-english-bell-hoodie",
    url: "https://thestockbloc.myshopify.com/products/old-english-bell-hoodie",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/old-english-bell-hoodie_0.jpg?v=1797536857",
  },
  {
    id: "bell-camo-crewneck",
    title: "Bell Camo Crewneck",
    price: "$99.99",
    priceAmount: 99.99,
    handle: "bell-camo-crewneck",
    url: "https://thestockbloc.myshopify.com/products/bell-camo-crewneck",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/bell-camo-crewneck_0.jpg?v=1797536873",
  },
  {
    id: "capital-carry-duffle",
    title: "Capital Carry Duffle",
    price: "$129.99",
    priceAmount: 129.99,
    handle: "capital-carry-duffle",
    url: "https://thestockbloc.myshopify.com/products/capital-carry-duffle",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/capital-carry-duffle_0_72f6451d-445b-4bad-9583-809c079b3cee.jpg?v=1797538762",
  },
  {
    id: "executive-crest-polo",
    title: "Executive Crest Polo",
    price: "$79.99",
    priceAmount: 79.99,
    handle: "executive-crest-polo",
    url: "https://thestockbloc.myshopify.com/products/executive-crest-polo",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/executive-crest-polo_0.jpg?v=1797536997",
  },
  {
    id: "graffiti-bell-tee-1",
    title: "Graffiti Bell Tee",
    price: "$49.99",
    priceAmount: 49.99,
    handle: "graffiti-bell-tee-1",
    url: "https://thestockbloc.myshopify.com/products/graffiti-bell-tee-1",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/graffiti-bell-tee-1_0_788345a8-d495-4f01-9197-19ac32569180.jpg?v=1797541809",
  },
  {
    id: "sb-bell-denim-bucket-hat",
    title: "Stock Bloc Denim Bucket Hat",
    price: "$39.99",
    priceAmount: 39.99,
    handle: "sb-bell-denim-bucket-hat",
    url: "https://thestockbloc.myshopify.com/products/sb-bell-denim-bucket-hat",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/mockup-jay-studio-teal.jpg?v=1794317487",
  },
  {
    id: "rising-chart-letterman-jacket",
    title: "Stock Bloc Rising Chart Letterman Jacket",
    price: "$91.99",
    priceAmount: 91.99,
    handle: "rising-chart-letterman-jacket",
    url: "https://thestockbloc.myshopify.com/products/rising-chart-letterman-jacket",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/mockup-jay-studio_48b40e69-8efe-40a4-9090-949032a29117.jpg?v=1794277875",
  },
  {
    id: "sb-bell-sherpa-jacket",
    title: "Stock Bloc SB Bell Sherpa Jacket",
    price: "$104.99",
    priceAmount: 104.99,
    handle: "sb-bell-sherpa-jacket",
    url: "https://thestockbloc.myshopify.com/products/sb-bell-sherpa-jacket",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/mockup-jay-olive.jpg?v=1794280836",
  },
  {
    id: "gothic-bell-front-hit-tee",
    title: "Gothic Bell Front-Hit Tee",
    price: "$54.99",
    priceAmount: 54.99,
    handle: "gothic-bell-front-hit-tee",
    url: "https://thestockbloc.myshopify.com/products/gothic-bell-front-hit-tee",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/gothic-bell-front-hit-tee_0.jpg?v=1797537011",
  },
  {
    id: "city-of-alpha-vintage-art-tee",
    title: "City of Alpha Vintage Art Tee",
    price: "$54.99",
    priceAmount: 54.99,
    handle: "city-of-alpha-vintage-art-tee",
    url: "https://thestockbloc.myshopify.com/products/city-of-alpha-vintage-art-tee",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/city-of-alpha-vintage-art-tee_0.jpg?v=1797537028",
  },
  {
    id: "diagonal-blueprint-front-hit-tee",
    title: "Diagonal Blueprint Front-Hit Tee",
    price: "$54.99",
    priceAmount: 54.99,
    handle: "diagonal-blueprint-front-hit-tee",
    url: "https://thestockbloc.myshopify.com/products/diagonal-blueprint-front-hit-tee",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/diagonal-blueprint-front-hit-tee_0.jpg?v=1797537045",
  },
  {
    id: "city-of-alpha-sweatsuit-hoodie",
    title: "City of Alpha Sweatsuit Hoodie",
    price: "$89.99",
    priceAmount: 89.99,
    handle: "city-of-alpha-sweatsuit-hoodie",
    url: "https://thestockbloc.myshopify.com/products/city-of-alpha-sweatsuit-hoodie",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/city-of-alpha-sweatsuit-hoodie_0_05b25d2b-55b7-4976-ae4c-f77c7a195e65.jpg?v=1797538820",
  },
  {
    id: "city-of-alpha-sweatsuit-sweatpants",
    title: "City of Alpha Sweatsuit Sweatpants",
    price: "$69.99",
    priceAmount: 69.99,
    handle: "city-of-alpha-sweatsuit-sweatpants",
    url: "https://thestockbloc.myshopify.com/products/city-of-alpha-sweatsuit-sweatpants",
    image:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/city-of-alpha-sweatsuit-sweatpants_0.jpg?v=1797537075",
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
    const products = mapShopifyBlocPicksProducts(json?.products);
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
