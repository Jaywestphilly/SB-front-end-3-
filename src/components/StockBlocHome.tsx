import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Bot,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  Mail,
  Play,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Target,
  Trophy,
  Wrench,
  Youtube,
} from "lucide-react";
import { StockTicker, ViewTab } from "../types";
import { WhatChangedHome } from "./WhatChangedHome";
import { CrystalFacetsOverlay } from "./ui/CrystalSlab";
import { triggerHaptic } from "../utils/haptics";

const HOME_BUILD_EMAIL = "thestockbloc@gmail.com";
const HOME_BUILD_MAILTO = `mailto:${HOME_BUILD_EMAIL}?subject=${encodeURIComponent(
  "Project Inquiry — Build with Stock Bloc"
)}`;

const HOME_BUILD_SERVICES = [
  {
    id: "websites-apps",
    title: "Business Websites & Web Apps",
    description:
      "Custom responsive websites, landing pages, member portals, and full-stack web applications built cleanly from scratch.",
    tone: "cyan" as const,
    icon: Globe,
  },
  {
    id: "ai-workflows",
    title: "AI Assistants & Workflows",
    description:
      "Custom AI chat assistants, internal knowledge tools, research automation, and practical model integrations.",
    tone: "teal" as const,
    icon: Bot,
  },
  {
    id: "lead-local",
    title: "Lead Capture & Local Tools",
    description:
      "Fast booking pages, quote calculators, interactive product showcases, and lead-routing workflows for local businesses.",
    tone: "emerald" as const,
    icon: Sparkles,
  },
  {
    id: "dashboards-apis",
    title: "Data Dashboards & Agent APIs",
    description:
      "Real-time financial or operational dashboards, structured data feeds, and MCP / API endpoints built for humans and AI agents.",
    tone: "sapphire" as const,
    icon: BarChart3,
  },
] as const;

export const STOCK_BLOC_CHANNEL_ID = "UCwNl7IKcxlC3fuA38VFReOw";
export const STOCK_BLOC_YOUTUBE_URL = "https://youtube.com/@stockbloc";
export const STOCK_BLOC_SUBSCRIBE_URL =
  "https://youtube.com/@stockbloc?sub_confirmation=1";
export const SHOPIFY_COLLECTION_URL =
  "https://thestockbloc.myshopify.com/collections/bloc-picks";
export const BLOC_PICKS_API_URL = "/api/merch/bloc-picks";

export interface BlocPickProduct {
  id: string;
  name: string;
  price: string;
  handle: string;
  url: string;
  imageUrl: string;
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

const HOME_BLOC_PICKS_ORDER_INDEX: ReadonlyMap<string, number> = new Map(
  HOME_BLOC_PICKS_CANONICAL_ORDER.map((handle, index) => [handle, index])
);

export function curateHomeBlocPicks(
  products: readonly BlocPickProduct[]
): BlocPickProduct[] {
  return products
    .filter((item) => !HOME_BLOC_PICKS_EXCLUDED_HANDLES.has(item.handle))
    .map((item, originalIndex) => ({
      item,
      originalIndex,
      rank: HOME_BLOC_PICKS_ORDER_INDEX.get(item.handle) ?? Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => a.rank - b.rank || a.originalIndex - b.originalIndex)
    .map((entry) => entry.item);
}

/**
 * Exact 16 Home Bloc Picks products from the live Shopify Bloc Picks collection
 * (https://thestockbloc.myshopify.com/collections/bloc-picks/products.json)
 * with verified handles, live prices, and dark-wall Shopify CDN imagery.
 */
export const BLOC_PICKS_PRODUCTS: readonly BlocPickProduct[] = [
  {
    id: "paid-in-full",
    name: "Paid In Full",
    price: "$39.99",
    handle: "paid-in-full",
    url: "https://thestockbloc.myshopify.com/products/paid-in-full",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/paid-in-full-darkwall-gallery-exact-mockup.jpg?v=1798349046",
  },
  {
    id: "one-billion-dollars",
    name: "One Billion Dollars",
    price: "$39.99",
    handle: "one-billion-dollars",
    url: "https://thestockbloc.myshopify.com/products/one-billion-dollars",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/one-billion-dollars-darkwall-gallery-exact-mockup.jpg?v=1798349064",
  },
  {
    id: "pursuit-of-happiness",
    name: "The Pursuit of Happiness",
    price: "$39.99",
    handle: "pursuit-of-happiness",
    url: "https://thestockbloc.myshopify.com/products/pursuit-of-happiness",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/pursuit-of-happiness-darkwall-gallery-exact-mockup.jpg?v=1798351486",
  },
  {
    id: "warrens-buffet",
    name: "Warren's Buffet",
    price: "$39.99",
    handle: "warrens-buffet",
    url: "https://thestockbloc.myshopify.com/products/warrens-buffet",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/warrens-buffet-darkwall-gallery-exact-mockup.jpg?v=1798351507",
  },
  {
    id: "ring-the-bell-jacquard-crewneck",
    name: "Ring The Bell Jacquard Crewneck",
    price: "$124.99",
    handle: "ring-the-bell-jacquard-crewneck",
    url: "https://thestockbloc.myshopify.com/products/ring-the-bell-jacquard-crewneck",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/ring-the-bell-jacquard-crewneck_0_5d7cfa48-68c8-4b5c-b1de-aeb627947e06.jpg?v=1797544442",
  },
  {
    id: "market-close-jacquard-cardigan",
    name: "Market Close Jacquard Cardigan",
    price: "$119.99",
    handle: "market-close-jacquard-cardigan",
    url: "https://thestockbloc.myshopify.com/products/market-close-jacquard-cardigan",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/market-close-jacquard-cardigan_0_79202350-1a1f-48d3-b94d-f9e26331ca7e.jpg?v=1797544458",
  },
  {
    id: "philly-woodcut-hoodie",
    name: "Philly Woodcut Hoodie",
    price: "$89.99",
    handle: "philly-woodcut-hoodie",
    url: "https://thestockbloc.myshopify.com/products/philly-woodcut-hoodie",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/philly-woodcut-hoodie-jay-front.jpg?v=1797654215",
  },
  {
    id: "old-english-bell-hoodie",
    name: "Old English Bell Hoodie",
    price: "$119.99",
    handle: "old-english-bell-hoodie",
    url: "https://thestockbloc.myshopify.com/products/old-english-bell-hoodie",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/old-english-bell-hoodie-jay-front.jpg?v=1797653919",
  },
  {
    id: "bell-camo-crewneck",
    name: "Bell Camo Crewneck",
    price: "$99.99",
    handle: "bell-camo-crewneck",
    url: "https://thestockbloc.myshopify.com/products/bell-camo-crewneck",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/bell-camo-crewneck-material-front-2026-12-18.jpg?v=1797655037",
  },
  {
    id: "capital-carry-duffle",
    name: "Capital Carry Duffle",
    price: "$129.99",
    handle: "capital-carry-duffle",
    url: "https://thestockbloc.myshopify.com/products/capital-carry-duffle",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/capital-carry-duffle-jay-clean-front.jpg?v=1797656666",
  },
  {
    id: "executive-crest-polo",
    name: "Executive Crest Polo",
    price: "$79.99",
    handle: "executive-crest-polo",
    url: "https://thestockbloc.myshopify.com/products/executive-crest-polo",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/executive-crest-polo-jay-front.jpg?v=1797655643",
  },
  {
    id: "graffiti-bell-tee-1",
    name: "Graffiti Bell Tee",
    price: "$49.99",
    handle: "graffiti-bell-tee-1",
    url: "https://thestockbloc.myshopify.com/products/graffiti-bell-tee-1",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/graffiti-bell-tee-jay-upload.jpg?v=1797656400",
  },
  {
    id: "gothic-bell-front-hit-tee",
    name: "Gothic Bell Front-Hit Tee",
    price: "$54.99",
    handle: "gothic-bell-front-hit-tee",
    url: "https://thestockbloc.myshopify.com/products/gothic-bell-front-hit-tee",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/gothic-bell-front-hit-tee-jay-upload_289ce7f8-1c25-4f57-8cf0-b6e6a5770810.jpg?v=1797652680",
  },
  {
    id: "city-of-alpha-vintage-art-tee",
    name: "City of Alpha Vintage Art Tee",
    price: "$54.99",
    handle: "city-of-alpha-vintage-art-tee",
    url: "https://thestockbloc.myshopify.com/products/city-of-alpha-vintage-art-tee",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/city-of-alpha-vintage-art-tee-jay-upload.jpg?v=1797652988",
  },
  {
    id: "city-of-alpha-sweatsuit-hoodie",
    name: "City of Alpha Sweatsuit Hoodie",
    price: "$89.99",
    handle: "city-of-alpha-sweatsuit-hoodie",
    url: "https://thestockbloc.myshopify.com/products/city-of-alpha-sweatsuit-hoodie",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/city-of-alpha-sweatsuit-hoodie-jay-upload.jpg?v=1797653305",
  },
  {
    id: "city-of-alpha-sweatsuit-sweatpants",
    name: "City of Alpha Sweatsuit Sweatpants",
    price: "$69.99",
    handle: "city-of-alpha-sweatsuit-sweatpants",
    url: "https://thestockbloc.myshopify.com/products/city-of-alpha-sweatsuit-sweatpants",
    imageUrl:
      "https://cdn.shopify.com/s/files/1/0761/4251/0216/files/city-of-alpha-sweatsuit-sweatpants-jay-upload.jpg?v=1797653514",
  },
];

export interface StockBlocYouTubeVideo {
  id: string;
  youtubeId?: string;
  videoUrl?: string;
  title: string;
  channelName?: string;
  channelId?: string;
  channelUrl?: string;
  category?: string;
  duration?: string;
  views?: string;
  publishedDate?: string;
  thumbnailUrl?: string;
  description?: string;
  isShort?: boolean;
  timestamp?: number;
}

interface YouTubeFeedPayload {
  videos?: StockBlocYouTubeVideo[];
  lastSyncedAt?: string;
  error?: string;
}

interface ServerBlocPicksProductPayload {
  id?: string;
  title?: string;
  name?: string;
  handle?: string;
  price?: string;
  image?: string;
  imageUrl?: string;
  url?: string;
}

interface ServerBlocPicksResponsePayload {
  collectionUrl?: string;
  source?: string;
  products?: ServerBlocPicksProductPayload[];
}

interface LeaderboardEntryLite {
  agentName?: string;
  modelName?: string;
  score?: number;
  runType?: string;
}

interface LeaderboardPayloadLite {
  displayVersion?: string;
  benchmarkVersion?: string;
  datasetCounts?: {
    total?: number;
    public?: number;
    heldOut?: number;
  };
  count?: number;
  entries?: LeaderboardEntryLite[];
  internalBaselines?: LeaderboardEntryLite[];
}

export interface StockBlocHomeProps {
  stocks: StockTicker[];
  onSelectStock: (stock: StockTicker) => void;
  onSelectTickerSymbol: (symbol: string) => void;
  onSelectTab: (tab: ViewTab) => void;
}

/**
 * Strictly accepts ONLY videos belonging to Jay's @stockbloc YouTube channel
 * (UCwNl7IKcxlC3fuA38VFReOw). Every other creator/podcast is rejected.
 */
export function isStockBlocChannelVideo(
  video: Partial<StockBlocYouTubeVideo> | null | undefined
): video is StockBlocYouTubeVideo {
  if (!video || typeof video.title !== "string" || !video.title.trim()) {
    return false;
  }

  const id = String(video.id || "").trim();
  const channelId = String(video.channelId || "").trim();
  const channelName = String(video.channelName || "")
    .trim()
    .toLowerCase();
  const publishedDate = String(video.publishedDate || "")
    .trim()
    .toLowerCase();
  const channelUrl = String(video.channelUrl || "")
    .trim()
    .toLowerCase();

  // Primary cryptographic/ID checks for Jay's @stockbloc channel
  if (channelId === STOCK_BLOC_CHANNEL_ID) return true;
  if (id.startsWith(`yt_${STOCK_BLOC_CHANNEL_ID}_`)) return true;
  if (channelUrl.includes("@stockbloc") || channelUrl.includes(STOCK_BLOC_CHANNEL_ID.toLowerCase())) {
    return true;
  }

  // Exact channelName or @stockbloc handle attribution from server RSS feed
  if (channelName === "stock bloc" || channelName === "@stockbloc") return true;
  if (publishedDate.includes("@stockbloc")) return true;

  return false;
}

export function extractYouTubeVideoId(video: StockBlocYouTubeVideo): string | null {
  if (video.youtubeId && /^[a-zA-Z0-9_-]{11}$/.test(video.youtubeId.trim())) {
    return video.youtubeId.trim();
  }
  const url = String(video.videoUrl || "");
  const watchMatch = url.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
  if (watchMatch) return watchMatch[1];
  const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
  if (shortMatch) return shortMatch[1];
  const shortsMatch = url.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
  if (shortsMatch) return shortsMatch[1];
  const idSuffix = String(video.id || "").match(
    new RegExp(`^yt_${STOCK_BLOC_CHANNEL_ID}_([a-zA-Z0-9_-]{11})$`)
  );
  if (idSuffix) return idSuffix[1];
  return null;
}

export function getVideoWatchUrl(video: StockBlocYouTubeVideo): string {
  const vid = extractYouTubeVideoId(video);
  if (vid) return `https://www.youtube.com/watch?v=${vid}`;
  if (video.videoUrl && /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(video.videoUrl)) {
    return video.videoUrl;
  }
  return STOCK_BLOC_YOUTUBE_URL;
}

export function getVideoThumbnailUrl(video: StockBlocYouTubeVideo): string | null {
  if (video.thumbnailUrl && /^https:\/\//i.test(video.thumbnailUrl.trim())) {
    return video.thumbnailUrl.trim();
  }
  const vid = extractYouTubeVideoId(video);
  return vid ? `https://img.youtube.com/vi/${vid}/hqdefault.jpg` : null;
}

function formatPublishedLabel(video: StockBlocYouTubeVideo): string {
  const raw = String(video.publishedDate || "").trim();
  if (raw) {
    const cleaned = raw.replace(/^@stockbloc\s*[•·|-]\s*/i, "").trim();
    if (cleaned) return cleaned;
  }
  if (typeof video.timestamp === "number" && Number.isFinite(video.timestamp) && video.timestamp > 0) {
    const d = new Date(video.timestamp);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
  }
  return "";
}

export const StockBlocHome: React.FC<StockBlocHomeProps> = ({
  stocks,
  onSelectStock,
  onSelectTickerSymbol,
  onSelectTab,
}) => {
  // ── 1. Live @stockbloc YouTube Feed State ──
  const [videos, setVideos] = useState<StockBlocYouTubeVideo[]>([]);
  const [videosLoading, setVideosLoading] = useState(true);
  const [videosError, setVideosError] = useState<string | null>(null);
  const [isPlayingHero, setIsPlayingHero] = useState(false);
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});

  // ── 2. Live Shopify Bloc Picks Collection State (16 exact products) ──
  const [blocPicks, setBlocPicks] = useState<BlocPickProduct[]>(() => [
    ...BLOC_PICKS_PRODUCTS,
  ]);
  const [failedMerchImages, setFailedMerchImages] = useState<Record<string, boolean>>({});
  const carouselTrackRef = useRef<HTMLDivElement>(null);

  const carouselProducts = useMemo(() => blocPicks.slice(0, 8), [blocPicks]);
  const featuredProducts = useMemo(() => blocPicks.slice(8, 16), [blocPicks]);

  // ── 3. Live Value Bench Leaderboard Strip State ──
  const [benchData, setBenchData] = useState<LeaderboardPayloadLite | null>(null);
  const [benchLoading, setBenchLoading] = useState(true);

  const loadYouTubeFeed = useCallback(async () => {
    setVideosLoading(true);
    setVideosError(null);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 9000);

    try {
      const res = await fetch("/api/intel/youtube-feed", {
        signal: controller.signal,
        credentials: "same-origin",
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        throw new Error("Could not load @stockbloc videos right now.");
      }

      const payload = (await res.json()) as YouTubeFeedPayload;
      const rawVideos = Array.isArray(payload?.videos) ? payload.videos : [];
      const stockBlocOnly = rawVideos
        .filter(isStockBlocChannelVideo)
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

      setVideos(stockBlocOnly);
    } catch (err: any) {
      clearTimeout(timeoutId);
      setVideos([]);
      setVideosError(
        err?.name === "AbortError"
          ? "YouTube feed timed out."
          : err?.message || "Could not load @stockbloc videos right now."
      );
    } finally {
      setVideosLoading(false);
    }
  }, []);

  useEffect(() => {
    loadYouTubeFeed();
  }, [loadYouTubeFeed]);

  // Fetch live Shopify Bloc Picks via server-side cached endpoint (/api/merch/bloc-picks)
  useEffect(() => {
    let active = true;
    if (typeof fetch !== "function") return;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    (async () => {
      try {
        const res = await fetch(BLOC_PICKS_API_URL, {
          signal: controller.signal,
          credentials: "same-origin",
        });
        clearTimeout(timeoutId);
        if (!res || !res.ok) return;
        const data = (await res.json()) as ServerBlocPicksResponsePayload;
        const raw = Array.isArray(data?.products) ? data.products : [];
        if (!active || raw.length === 0) return;

        const mapped: BlocPickProduct[] = [];
        for (const p of raw) {
          const handle = String(p?.handle || "").trim();
          const name = String(p?.title || p?.name || "").trim();
          const price = String(p?.price || "").trim();
          const imageUrl = String(p?.image || p?.imageUrl || "").trim();
          if (!handle || !name || !price) continue;
          mapped.push({
            id: handle,
            name,
            price,
            handle,
            url: `https://thestockbloc.myshopify.com/products/${handle}`,
            imageUrl,
          });
        }
        const curated = curateHomeBlocPicks(mapped);
        if (active && curated.length > 0) {
          setBlocPicks(curated);
        }
      } catch {
        clearTimeout(timeoutId);
        // Exact 16-item Bloc Picks fallback list stays active when fetch fails
      }
    })();

    return () => {
      active = false;
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);

  // Fetch live Value Bench leaderboard metrics (zero hardcoded scores)
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    (async () => {
      try {
        const res = await fetch("/api/v1/benchmark/leaderboard", {
          signal: controller.signal,
          credentials: "same-origin",
        });
        clearTimeout(timeoutId);
        if (!res.ok) {
          if (active) setBenchData(null);
          return;
        }
        const json = (await res.json()) as LeaderboardPayloadLite;
        if (active) setBenchData(json);
      } catch {
        clearTimeout(timeoutId);
        if (active) setBenchData(null);
      } finally {
        if (active) setBenchLoading(false);
      }
    })();

    return () => {
      active = false;
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);

  const latestVideo = videos[0] || null;
  const recentVideos = useMemo(() => videos.slice(1, 7), [videos]);
  const latestVideoId = latestVideo ? extractYouTubeVideoId(latestVideo) : null;
  const latestThumbUrl = latestVideo ? getVideoThumbnailUrl(latestVideo) : null;
  const latestDateLabel = latestVideo ? formatPublishedLabel(latestVideo) : "";
  const latestViews =
    latestVideo && typeof latestVideo.views === "string" && latestVideo.views.trim()
      ? latestVideo.views.trim()
      : "";
  const latestDuration =
    latestVideo && typeof latestVideo.duration === "string" && latestVideo.duration.trim()
      ? latestVideo.duration.trim()
      : "";

  const scrollCarousel = useCallback((direction: "prev" | "next") => {
    triggerHaptic("light");
    const el = carouselTrackRef.current;
    if (!el) return;
    const step = Math.max(268, Math.round(el.clientWidth * 0.75));
    const delta = direction === "next" ? step : -step;
    if (typeof el.scrollBy === "function") {
      el.scrollBy({ left: delta, behavior: "smooth" });
    } else {
      el.scrollLeft += delta;
    }
  }, []);

  // Derive honest live Value Bench summary strictly from API payload
  const liveBenchSummary = useMemo(() => {
    if (!benchData) return null;
    const verifiedEntries = Array.isArray(benchData.entries) ? benchData.entries : [];
    const baselines = Array.isArray(benchData.internalBaselines)
      ? benchData.internalBaselines
      : [];

    const topVerified = verifiedEntries.reduce<LeaderboardEntryLite | null>(
      (best, curr) => {
        if (typeof curr?.score !== "number" || !Number.isFinite(curr.score)) return best;
        if (!best || typeof best.score !== "number" || curr.score > best.score) return curr;
        return best;
      },
      null
    );

    const primaryBaseline =
      baselines.find(
        (b) => typeof b?.score === "number" && Number.isFinite(b.score)
      ) || null;

    const heldOutCount =
      typeof benchData.datasetCounts?.heldOut === "number" &&
      Number.isFinite(benchData.datasetCounts.heldOut)
        ? benchData.datasetCounts.heldOut
        : null;

    const displayVersion =
      typeof benchData.displayVersion === "string" && benchData.displayVersion.trim()
        ? benchData.displayVersion.trim()
        : "Value Bench V4";

    return {
      displayVersion,
      verifiedCount: verifiedEntries.length,
      topVerified,
      primaryBaseline,
      heldOutCount,
    };
  }, [benchData]);

  return (
    <div
      data-testid="stockbloc-home"
      className="sb-fold-container w-full max-w-3xl min-[900px]:max-w-6xl min-w-0 overflow-x-clip mx-auto px-3 sm:px-6 pt-2 sm:pt-8 pb-[calc(15rem+env(safe-area-inset-bottom,34px))] sm:pb-52 space-y-10 sm:space-y-16"
    >
      {/* ═══════════════════════════════════════════════════════════════════════
          SECTION 1 — HERO: JAY / STOCK BLOC YOUTUBE (@stockbloc ONLY)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section aria-labelledby="sb-home-hero-heading" className="relative space-y-3 sm:space-y-6">
        <div
          aria-hidden="true"
          className="sb-hero-caustic-aura pointer-events-none absolute -inset-x-6 -inset-y-6 -z-10"
        />
        <div
          data-testid="home-hero-two-pane"
          className="sb-fold-two-pane sb-fold-two-pane--weighted items-center"
        >
          {/* Left Pane: Editorial Headline & Subscribe CTA */}
          <div className="sb-fold-pane-left space-y-2 sm:space-y-5">
            <div className="text-[11px] sm:text-xs font-mono uppercase tracking-[0.22em] text-[#00f5d4]">
              Jay &middot; @stockbloc on YouTube
            </div>

            <h1
              id="sb-home-hero-heading"
              className="text-[clamp(1.75rem,4.4vw,3.55rem)] font-black font-display text-[#f2faff] tracking-tight leading-[1.03] text-balance"
            >
              Stock Bloc.
              <span className="block text-[#00f5d4] mt-0.5 sm:mt-1">
                Arena, YouTube, Merch &amp; Build.
              </span>
            </h1>

            <p className="text-xs sm:text-base font-sans text-[#cde2f0] leading-snug sm:leading-relaxed max-w-xl">
              Play the 90-second paper-trading Arena, watch Jay&apos;s latest{" "}
              <span className="font-mono text-[#00f5d4]">@stockbloc</span>{" "}
              deep dives, shop official Bloc Picks merch, or build with Stock Bloc.
            </p>

            {/* Primary & Secondary CTAs — shared sb-crystal-slab crystal bars */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-1.5 sm:gap-3 pt-0.5 max-w-md sm:max-w-none">
              <a
                href="/the-arena"
                data-testid="home-hero-arena-cta"
                data-crystal-tone="cyan"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  onSelectTab("the_arena");
                }}
                className="sb-x-cta sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive inline-flex items-center justify-center gap-2 xeno-cmd-btn font-alien-hud font-bold text-xs sm:text-sm uppercase tracking-[0.09em] text-white cursor-pointer"
              >
                <CrystalFacetsOverlay />
                <span className="inline-flex items-center gap-2.5">
                  <Target className="w-4 h-4 shrink-0 text-[#5efce8] drop-shadow-[0_0_8px_rgba(0,245,212,0.8)]" aria-hidden="true" />
                  <span className="drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">PLAY THE ARENA</span>
                </span>
                <ArrowRight className="w-4 h-4 shrink-0 text-cyan-100" aria-hidden="true" />
              </a>

              <a
                href={STOCK_BLOC_SUBSCRIBE_URL}
                data-testid="home-hero-subscribe-cta"
                data-crystal-tone="emerald"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => triggerHaptic("selection")}
                className="sb-x-cta sb-hologlass-btn sb-hologlass-btn--green sb-crystal-slab sb-crystal-slab--emerald sb-crystal-slab--interactive inline-flex items-center justify-center gap-2 xeno-cmd-btn font-alien-hud font-bold text-xs sm:text-sm uppercase tracking-[0.08em] text-white cursor-pointer"
              >
                <CrystalFacetsOverlay />
                <span className="inline-flex items-center gap-2.5">
                  <Youtube className="w-4 h-4 shrink-0 text-emerald-200 drop-shadow-[0_0_8px_rgba(16,185,129,0.85)]" aria-hidden="true" />
                  <span className="drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">Subscribe on YouTube</span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 text-emerald-100" aria-hidden="true" />
              </a>

              <a
                href="#bloc-picks"
                data-testid="home-hero-shop-cta"
                data-crystal-tone="sapphire"
                onClick={() => triggerHaptic("light")}
                className="sb-x-cta sb-hologlass-btn sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--shop-sapphire sb-crystal-slab--interactive inline-flex items-center justify-center gap-2 xeno-cmd-btn text-white font-alien-hud font-bold text-xs sm:text-sm uppercase tracking-[0.08em] cursor-pointer"
              >
                <CrystalFacetsOverlay />
                <span className="inline-flex items-center gap-2.5">
                  <ShoppingBag className="w-4 h-4 shrink-0 text-[#93c5fd] drop-shadow-[0_0_8px_rgba(56,189,248,0.65)]" aria-hidden="true" />
                  <span className="sb-glow-sapphire">Shop Bloc Picks</span>
                </span>
                <ArrowRight className="w-4 h-4 shrink-0 text-[#bae6fd] sm:hidden" aria-hidden="true" />
              </a>

              <a
                href="/build"
                data-testid="home-hero-build-cta"
                data-crystal-tone="teal"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  onSelectTab("build_hire");
                }}
                className="sb-x-cta sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--teal sb-crystal-slab--interactive inline-flex items-center justify-center gap-2 xeno-cmd-btn font-alien-hud font-bold text-xs sm:text-sm uppercase tracking-[0.08em] text-white cursor-pointer"
              >
                <CrystalFacetsOverlay />
                <span className="inline-flex items-center gap-2.5">
                  <Wrench className="w-4 h-4 shrink-0 text-teal-200 drop-shadow-[0_0_8px_rgba(20,184,166,0.8)]" aria-hidden="true" />
                  <span className="drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">Build With Stock Bloc</span>
                </span>
                <ArrowRight className="w-4 h-4 shrink-0 text-teal-100" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Right Pane: Latest @stockbloc Video Floating Crystal Slab */}
          <div className="sb-fold-pane-right">
            <div
              data-testid="hero-latest-video-frame"
              className="sb-crystal-video-card overflow-hidden flex flex-col"
            >
              {videosLoading ? (
                <div
                  aria-label="Loading latest @stockbloc video"
                  className="p-3 sm:p-4 space-y-3"
                >
                  <div className="sb-crystal-video-stage aspect-video w-full bg-[#071f36]/45 glass-skeleton-shimmer" />
                  <div className="h-5 w-4/5 bg-[#00f5d4]/15 animate-pulse" />
                  <div className="h-3.5 w-1/3 bg-slate-700/50 animate-pulse" />
                </div>
              ) : videosError || !latestVideo ? (
                <div
                  data-testid="hero-video-empty-state"
                  className="aspect-video w-full bg-[#061c32]/38 p-5 sm:p-6 flex flex-col items-center justify-center text-center gap-4"
                >
                  <div className="space-y-1.5 max-w-sm">
                    <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-[#00f5d4]">
                      {videosError ? (
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      ) : (
                        <Youtube className="w-4 h-4 shrink-0" />
                      )}
                      <span>@stockbloc Channel</span>
                    </div>
                    <p className="text-sm font-sans text-slate-200">
                      {videosError || "No @stockbloc uploads loaded yet."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <a
                      href={STOCK_BLOC_YOUTUBE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-crystal-tone="emerald"
                      className="sb-hologlass-btn sb-hologlass-btn--green sb-crystal-slab sb-crystal-slab--emerald sb-crystal-slab--interactive min-h-[48px] px-4 py-2.5 inline-flex items-center gap-2 font-mono font-bold text-xs uppercase tracking-wider text-white"
                    >
                      <CrystalFacetsOverlay />
                      <span>Open @stockbloc</span>
                      <ExternalLink className="w-3.5 h-3.5 text-emerald-200" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        loadYouTubeFeed();
                      }}
                      data-crystal-tone="cyan"
                      className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[48px] px-4 py-2.5 inline-flex items-center gap-1.5 text-white font-mono font-bold text-xs uppercase tracking-wider cursor-pointer"
                    >
                      <CrystalFacetsOverlay />
                      <RefreshCw className="w-3.5 h-3.5 text-[#00f5d4]" />
                      <span>Retry</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* 16:9 Crystal Frame Stage: Thumbnail + Normal-Size Play Gem or Live Embed */}
                  <div className="p-2.5 sm:p-3.5 pb-2 sm:pb-2.5">
                    <div className="sb-crystal-video-stage aspect-video w-full bg-[#05182c]/45">
                      {isPlayingHero && latestVideoId ? (
                        <iframe
                          src={`https://www.youtube-nocookie.com/embed/${latestVideoId}?autoplay=1&rel=0`}
                          title={latestVideo.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      ) : (
                        <div className="relative w-full h-full group">
                          {latestThumbUrl && !failedThumbs[latestVideo.id] ? (
                            <img
                              src={latestThumbUrl}
                              alt={latestVideo.title}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedThumbs((prev) => ({
                                  ...prev,
                                  [latestVideo.id]: true,
                                }))
                              }
                              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-[#0a2a46]/48 via-[#051a32]/42 to-[#041226]/48 flex flex-col items-center justify-center p-6 text-center">
                              <Youtube className="w-10 h-10 text-[#00f5d4]/60 mb-2" />
                              <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#00f5d4]/80">
                                @stockbloc
                              </span>
                            </div>
                          )}

                          <div className="absolute inset-0 bg-gradient-to-t from-[#041122]/65 via-transparent to-transparent pointer-events-none" />

                          {/* Normal-Size Crystal Play Gem */}
                          {latestVideoId ? (
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic("selection");
                                setIsPlayingHero(true);
                              }}
                              aria-label={`Play ${latestVideo.title}`}
                              className="absolute inset-0 w-full h-full flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]"
                            >
                              <span
                                data-testid="hero-video-play-gem"
                                className="sb-x-play sb-crystal-slab sb-crystal-slab--cyan sb-crystal-jewel-btn"
                              >
                                <CrystalFacetsOverlay variant="keycap" />
                                <Play
                                  className="relative z-[2] w-5 h-5 fill-white text-white ml-0.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]"
                                  aria-hidden="true"
                                />
                              </span>
                            </button>
                          ) : (
                            <a
                              href={getVideoWatchUrl(latestVideo)}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Watch ${latestVideo.title} on YouTube`}
                              className="absolute inset-0 w-full h-full flex items-center justify-center"
                            >
                              <span
                                data-testid="hero-video-play-gem"
                                className="sb-x-play sb-crystal-slab sb-crystal-slab--cyan sb-crystal-jewel-btn"
                              >
                                <CrystalFacetsOverlay variant="keycap" />
                                <Play
                                  className="relative z-[2] w-5 h-5 fill-white text-white ml-0.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]"
                                  aria-hidden="true"
                                />
                              </span>
                            </a>
                          )}

                          {/* Pointed Crystal Lozenge Latest Upload Badge */}
                          <div className="absolute top-2.5 left-2.5 z-20 pointer-events-none">
                            <span
                              data-testid="latest-upload-badge"
                              className="sb-crystal-gem-pill inline-flex items-center px-3 bg-[#062a3e]/62 backdrop-blur-sm text-[10.5px] font-mono font-extrabold uppercase tracking-[0.14em] text-[#5efce8] shadow-[0_6px_16px_rgba(0,0,0,0.65)]"
                            >
                              Latest Upload
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Clear Crystal Lower Facet: Title, Date & Watch on YouTube Crystal Button (no black bar) */}
                  <div className="sb-crystal-video-facet px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <h2 className="text-sm sm:text-base font-sans font-bold text-white leading-snug line-clamp-2 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]">
                        {latestVideo.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono text-cyan-100/85">
                        <span className="text-[#5efce8] font-bold">@stockbloc</span>
                        {latestDateLabel && (
                          <>
                            <span aria-hidden="true" className="text-cyan-300/40">·</span>
                            <span>{latestDateLabel}</span>
                          </>
                        )}
                        {latestDuration && (
                          <>
                            <span aria-hidden="true" className="text-cyan-300/40">·</span>
                            <span className="tabular-nums-strict">{latestDuration}</span>
                          </>
                        )}
                        {latestViews && (
                          <>
                            <span aria-hidden="true" className="text-cyan-300/40">·</span>
                            <span className="tabular-nums-strict">{latestViews}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <a
                      href={getVideoWatchUrl(latestVideo)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => triggerHaptic("light")}
                      data-crystal-tone="cyan"
                      data-testid="hero-watch-youtube-btn"
                      className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[48px] px-4 py-2 inline-flex items-center justify-center gap-1.5 text-xs font-mono font-extrabold uppercase tracking-wider text-white shrink-0"
                    >
                      <CrystalFacetsOverlay />
                      <span>Watch on YouTube</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#5efce8]" aria-hidden="true" />
                    </a>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ═════════════════════════════════════════════════════════════════════
            SECTION 2 — RECENT @STOCKBLOC VIDEOS GRID
           ═════════════════════════════════════════════════════════════════════ */}
        {!videosLoading && recentVideos.length > 0 && (
          <div
            data-testid="recent-stockbloc-videos"
            className="space-y-4 pt-2"
          >
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-cyan-300/20 pb-3">
              <div className="space-y-0.5">
                <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#00f5d4]/85">
                  @stockbloc Channel Feed
                </div>
                <h2 className="text-lg sm:text-xl font-black font-display text-[#f2faff] tracking-wide">
                  Recent Videos
                </h2>
              </div>

              <a
                href={STOCK_BLOC_YOUTUBE_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-crystal-tone="diamond"
                className="sb-hologlass-btn sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-mono font-bold uppercase tracking-wider text-white min-h-[48px]"
              >
                <CrystalFacetsOverlay />
                <span>All @stockbloc Videos</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#5efce8]" aria-hidden="true" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
              {recentVideos.map((video) => {
                const thumbUrl = getVideoThumbnailUrl(video);
                const dateLabel = formatPublishedLabel(video);
                const watchUrl = getVideoWatchUrl(video);
                const videoViews =
                  typeof video.views === "string" && video.views.trim()
                    ? video.views.trim()
                    : "";

                return (
                  <a
                    key={video.id}
                    href={watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => triggerHaptic("light")}
                    data-testid={`recent-video-slab-${video.id}`}
                    className="sb-crystal-video-card group flex flex-col h-full overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]"
                  >
                    <div className="p-2.5 sm:p-3 pb-2">
                      <div className="sb-crystal-video-stage aspect-video w-full bg-[#05182c]/45">
                        {thumbUrl && !failedThumbs[video.id] ? (
                          <img
                            src={thumbUrl}
                            alt={video.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedThumbs((prev) => ({
                                ...prev,
                                [video.id]: true,
                              }))
                            }
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#0a2a46]/48 to-[#041226]/48 flex items-center justify-center">
                            <Youtube className="w-8 h-8 text-[#00f5d4]/50" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-[#041122]/55 via-transparent to-transparent pointer-events-none" />
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <span className="sb-x-play sb-crystal-slab sb-crystal-slab--cyan sb-crystal-jewel-btn">
                            <CrystalFacetsOverlay variant="keycap" />
                            <Play className="relative z-[2] w-5 h-5 fill-white text-white ml-0.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]" aria-hidden="true" />
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="sb-crystal-video-facet px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col justify-between gap-2.5 flex-1">
                      <h3 className="text-sm font-sans font-bold text-white group-hover:text-[#5efce8] transition-colors leading-snug line-clamp-2 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]">
                        {video.title}
                      </h3>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-cyan-100/85 pt-2 border-t border-cyan-300/20">
                        <span className="truncate">
                          {dateLabel || "@stockbloc"}
                          {videoViews ? ` · ${videoViews}` : ""}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#5efce8] font-bold shrink-0">
                          <span>Watch on YouTube</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          SECTION 3 — BLOC PICKS MERCH CAROUSEL (DARK WALL) & FEATURED PIECES
         ═══════════════════════════════════════════════════════════════════════ */}
      <section
        id="bloc-picks"
        aria-labelledby="bloc-picks-heading"
        className="space-y-8 scroll-mt-24"
      >
        {/* Crystal Merch Carousel Container */}
        <div className="sb-crystal-video-card p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-cyan-300/25 pb-4">
            <div className="space-y-1">
              <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#00f5d4]">
                Official Stock Bloc Apparel &middot; {blocPicks.length} Pieces
              </div>
              <h2
                id="bloc-picks-heading"
                className="text-2xl sm:text-3xl font-black font-display sb-glow-sapphire tracking-tight"
              >
                Bloc Picks
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Carousel Prev / Next Controls */}
              <div className="flex items-center gap-1.5 mr-1">
                <button
                  type="button"
                  onClick={() => scrollCarousel("prev")}
                  aria-label="Previous Bloc Picks"
                  className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-w-[44px] min-h-[44px] flex items-center justify-center text-white cursor-pointer"
                >
                  <CrystalFacetsOverlay variant="keycap" />
                  <ChevronLeft className="w-5 h-5 relative z-[2]" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollCarousel("next")}
                  aria-label="Next Bloc Picks"
                  className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-w-[44px] min-h-[44px] flex items-center justify-center text-white cursor-pointer"
                >
                  <CrystalFacetsOverlay variant="keycap" />
                  <ChevronRight className="w-5 h-5 relative z-[2]" aria-hidden="true" />
                </button>
              </div>

              <a
                href={SHOPIFY_COLLECTION_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-crystal-tone="sapphire"
                onClick={() => triggerHaptic("selection")}
                className="sb-hologlass-btn sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--shop-sapphire sb-crystal-slab--interactive min-h-[44px] px-4 py-2.5 inline-flex items-center gap-2 font-mono font-bold text-xs uppercase tracking-wider text-white"
              >
                <CrystalFacetsOverlay />
                <span className="sb-glow-sapphire">Shop Bloc Picks</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#93c5fd]" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Horizontal Crystal Merch Carousel */}
          <div
            ref={carouselTrackRef}
            data-testid="bloc-picks-carousel"
            className="flex gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2 pr-4"
          >
            {carouselProducts.map((item) => {
              const showImg = Boolean(item.imageUrl && !failedMerchImages[item.id]);

              return (
                <article
                  key={item.id}
                  className="sb-terminal-card sb-crystal-merch-card w-[250px] sm:w-[272px] shrink-0 snap-start flex flex-col justify-between overflow-hidden"
                >
                  <div className="p-2.5 pb-2">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="sb-crystal-video-stage block relative aspect-square w-full bg-[#05182c]/45 overflow-hidden group"
                    >
                      {showImg ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedMerchImages((prev) => ({
                              ...prev,
                              [item.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full bg-[radial-gradient(circle_at_50%_30%,rgba(0,245,212,0.16),rgba(6,24,42,0.44)_72%)] flex flex-col items-center justify-center p-4 text-center gap-2">
                          <ShoppingBag
                            className="w-7 h-7 text-[#00f5d4]/55"
                            aria-hidden="true"
                          />
                          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8fb2c9]">
                            Bloc Picks
                          </span>
                        </div>
                      )}
                    </a>
                  </div>

                  <div className="sb-crystal-video-facet px-3.5 py-3 flex flex-col justify-between gap-3 flex-1">
                    <div className="space-y-1">
                      <h3 className="font-sans font-bold text-sm text-[#f2faff] leading-snug line-clamp-2 min-h-[2.5rem] drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)]">
                        {item.name}
                      </h3>
                      <div className="text-base font-mono font-bold sb-glow-cyan tabular-nums-strict">
                        {item.price}
                      </div>
                    </div>

                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-crystal-tone="sapphire"
                      onClick={() => triggerHaptic("selection")}
                      className="sb-hologlass-btn sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--shop-sapphire sb-crystal-slab--interactive min-h-[44px] w-full px-4 py-2.5 flex items-center justify-center gap-1.5 text-white font-mono font-bold text-xs uppercase tracking-wider"
                    >
                      <CrystalFacetsOverlay />
                      <span className="sb-glow-sapphire">Shop</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#93c5fd]" aria-hidden="true" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Featured Pieces Grid (Remaining 8 Bloc Picks from the 16-piece Shopify collection) */}
        <div data-testid="featured-pieces-grid" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#00f5d4]/20 pb-3">
            <div className="space-y-0.5">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#00f5d4]/80">
                Bloc Picks Collection
              </div>
              <h3 className="text-lg sm:text-xl font-black font-display text-[#f2faff] tracking-wide">
                Featured Pieces
              </h3>
            </div>

            <div className="flex items-center gap-4">
              <a
                href={SHOPIFY_COLLECTION_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => triggerHaptic("selection")}
                className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4] hover:text-[#00ff9d] transition-colors min-h-[44px]"
              >
                <span>Shop All {blocPicks.length} Bloc Picks</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featuredProducts.map((item) => {
              const showImg = Boolean(item.imageUrl && !failedMerchImages[item.id]);

              return (
                <article
                  key={item.id}
                  className="sb-terminal-card sb-crystal-merch-card flex flex-col justify-between overflow-hidden"
                >
                  <div className="p-2.5 pb-2">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="sb-crystal-video-stage block relative aspect-square w-full bg-[#05182c]/45 overflow-hidden group"
                    >
                      {showImg ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedMerchImages((prev) => ({
                              ...prev,
                              [item.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full bg-[radial-gradient(circle_at_50%_30%,rgba(0,255,157,0.14),rgba(6,24,42,0.44)_72%)] flex flex-col items-center justify-center p-4 text-center gap-2">
                          <ShoppingBag
                            className="w-7 h-7 text-[#00f5d4]/50"
                            aria-hidden="true"
                          />
                          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8fb2c9]">
                            Bloc Picks
                          </span>
                        </div>
                      )}
                    </a>
                  </div>

                  <div className="sb-crystal-video-facet px-3.5 py-3 flex flex-col justify-between gap-3 flex-1">
                    <div className="space-y-1">
                      <h4 className="font-sans font-bold text-sm text-[#f2faff] leading-snug line-clamp-2 min-h-[2.5rem] drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)]">
                        {item.name}
                      </h4>
                      <div className="text-base font-mono font-bold sb-glow-cyan tabular-nums-strict">
                        {item.price}
                      </div>
                    </div>

                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-crystal-tone="sapphire"
                      onClick={() => triggerHaptic("selection")}
                      className="sb-hologlass-btn sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--shop-sapphire sb-crystal-slab--interactive min-h-[44px] w-full px-4 py-2.5 flex items-center justify-center gap-1.5 text-white font-mono font-bold text-xs uppercase tracking-wider"
                    >
                      <CrystalFacetsOverlay />
                      <span className="sb-glow-sapphire">Shop</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#93c5fd]" aria-hidden="true" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          SECTION 3.5 — STOCK BLOC: THE ARENA (CRYSTAL SLAB)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section aria-labelledby="home-arena-tile-heading">
        <div
          data-testid="home-arena-tile"
          className="sb-crystal-video-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
        >
          <div className="space-y-2.5 min-w-0">
            <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono uppercase tracking-[0.18em] text-[#00f5d4]">
              <Target className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>SIMULATION</span>
              <span className="text-slate-600">&middot;</span>
              <span className="text-slate-200">90 Seconds</span>
              <span className="text-slate-600">&middot;</span>
              <span className="text-slate-300">Fake Money Only</span>
            </div>

            <h2
              id="home-arena-tile-heading"
              className="text-xl sm:text-2xl font-black font-display sb-glow-sapphire tracking-tight text-balance"
            >
              Stock Bloc: The Arena
            </h2>

            <p className="text-sm sm:text-base font-sans text-[#cde2f0] max-w-2xl leading-relaxed">
              Learn trading discipline in 90 seconds without risking real money. Watch{" "}
              <span className="text-rose-300 font-semibold">FOMO</span> get liquidated,{" "}
              <span className="text-sky-200 font-semibold">Paper Hands</span> panic-sell bottoms,{" "}
              <span className="text-sky-300 font-semibold">Diamond Hands</span> ride every drop, and{" "}
              <span className="text-[#00f5d4] font-semibold">Aegis</span> survive with stops and patience.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href="/the-arena"
              data-testid="home-arena-tile-cta"
              data-crystal-tone="cyan"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                triggerHaptic("selection");
                onSelectTab("the_arena");
              }}
              className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[48px] px-6 py-3 inline-flex items-center justify-center gap-2 font-mono font-extrabold text-xs sm:text-sm uppercase tracking-wider text-white shrink-0 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <span>PLAY THE ARENA</span>
              <ArrowRight className="w-4 h-4 text-[#5efce8]" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          SECTION 3.8 — BUILD WITH STOCK BLOC (PRIMARY CRYSTAL SERVICE SLABS)
          Mirrors exact real services from /build with zero invented claims.
         ═══════════════════════════════════════════════════════════════════════ */}
      <section
        id="build-with-stock-bloc"
        data-testid="home-build-section"
        aria-labelledby="home-build-heading"
        className="space-y-5"
      >
        <div className="sb-crystal-video-card p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-cyan-300/20 pb-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.2em] text-[#00f5d4]">
                <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Direct Build Inquiries &middot; Stock Bloc</span>
              </div>
              <h2
                id="home-build-heading"
                className="text-2xl sm:text-3xl font-black font-display sb-glow-sapphire tracking-tight"
              >
                Build With Stock Bloc
              </h2>
              <p className="text-sm font-sans text-[#cde2f0] leading-relaxed">
                Websites, web apps, AI assistants, lead tools, and data dashboards built directly by Stock Bloc.
                Send a short note about what you need to{" "}
                <a
                  href={HOME_BUILD_MAILTO}
                  className="font-mono font-bold text-[#5efce8] underline decoration-cyan-400/50 underline-offset-4 hover:text-white"
                >
                  {HOME_BUILD_EMAIL}
                </a>
                .
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href={HOME_BUILD_MAILTO}
                data-testid="home-build-mailto-cta"
                data-crystal-tone="emerald"
                onClick={() => triggerHaptic("selection")}
                className="sb-hologlass-btn sb-hologlass-btn--green sb-crystal-slab sb-crystal-slab--emerald sb-crystal-slab--interactive min-h-[48px] px-5 py-2.5 inline-flex items-center justify-center gap-2 font-mono font-extrabold text-xs uppercase tracking-wider text-white"
              >
                <CrystalFacetsOverlay />
                <Mail className="w-4 h-4 text-emerald-200 shrink-0" aria-hidden="true" />
                <span>Email {HOME_BUILD_EMAIL}</span>
              </a>

              <a
                href="/build"
                data-testid="home-build-page-cta"
                data-crystal-tone="teal"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  onSelectTab("build_hire");
                }}
                className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--teal sb-crystal-slab--interactive min-h-[48px] px-4 py-2.5 inline-flex items-center justify-center gap-2 font-mono font-bold text-xs uppercase tracking-wider text-white cursor-pointer"
              >
                <CrystalFacetsOverlay />
                <span>Open Build Page</span>
                <ArrowRight className="w-4 h-4 text-[#5efce8]" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {HOME_BUILD_SERVICES.map((service) => {
              const IconComp = service.icon;
              return (
                <article
                  key={service.id}
                  data-testid={`home-build-slab-${service.id}`}
                  className="sb-crystal-build-slab p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <span
                      className={`sb-crystal-slab sb-crystal-slab--${service.tone} w-10 h-10 inline-flex items-center justify-center`}
                      aria-hidden="true"
                    >
                      <CrystalFacetsOverlay variant="keycap" />
                      <IconComp className="relative z-[2] w-4 h-4 text-white" />
                    </span>
                    <h3 className="text-sm font-display font-extrabold text-white leading-snug sb-glow-sapphire">
                      {service.title}
                    </h3>
                    <p className="text-xs font-sans text-[#cde2f0] leading-relaxed">
                      {service.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          SECTION 4 — LIVE VALUE BENCH PROOF STRIP (ZERO HARDCODED SCORES)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section aria-labelledby="value-bench-strip-heading">
        <div
          data-testid="value-bench-strip"
          className="sb-terminal-frame sb-accent-emerald p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
        >
          <div className="space-y-2 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#00ff9d]">
              <Trophy className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {liveBenchSummary?.displayVersion || "Value Bench V4"} &middot; Free to Run
              </span>
            </div>

            <h2
              id="value-bench-strip-heading"
              className="text-xl sm:text-2xl font-black font-display text-[#f2faff] tracking-tight text-balance"
            >
              The Stock Bloc Value Bench
            </h2>

            <p className="text-sm font-sans text-[#cde2f0] max-w-2xl">
              Beat cash and the index on held-out financial tasks, or you did not
              create value. Signed Ed25519 receipts, free public scoring.
            </p>
          </div>

          {/* Live Metrics (strictly from /api/v1/benchmark/leaderboard; omitted if unavailable) */}
          <div className="flex flex-wrap items-center gap-4 sm:gap-6 shrink-0">
            {benchLoading ? (
              <div
                aria-label="Loading live Value Bench stats"
                className="flex items-center gap-4"
              >
                <div className="h-11 w-24 bg-[#00ff9d]/12 animate-pulse" />
                <div className="h-11 w-24 bg-[#00ff9d]/12 animate-pulse" />
              </div>
            ) : (
              liveBenchSummary && (
                <div className="flex flex-wrap items-center gap-5 sm:gap-6 border-l border-[#00ff9d]/25 pl-4 sm:pl-6">
                  {liveBenchSummary.topVerified &&
                  typeof liveBenchSummary.topVerified.score === "number" ? (
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[#8fb2c9]">
                        Top Verified
                      </div>
                      <div className="text-xl sm:text-2xl font-mono font-bold text-[#00ff9d] tabular-nums-strict">
                        {liveBenchSummary.topVerified.score.toFixed(2)}
                      </div>
                    </div>
                  ) : liveBenchSummary.primaryBaseline &&
                    typeof liveBenchSummary.primaryBaseline.score === "number" ? (
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[#8fb2c9]">
                        Verdict Baseline
                      </div>
                      <div className="text-xl sm:text-2xl font-mono font-bold text-[#00f5d4] tabular-nums-strict">
                        {liveBenchSummary.primaryBaseline.score.toFixed(2)}
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#8fb2c9]">
                      Verified Runs
                    </div>
                    <div className="text-xl sm:text-2xl font-mono font-bold text-[#f2faff] tabular-nums-strict">
                      {liveBenchSummary.verifiedCount}
                    </div>
                  </div>

                  {liveBenchSummary.heldOutCount !== null && (
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[#8fb2c9]">
                        Held-Out Tasks
                      </div>
                      <div className="text-xl sm:text-2xl font-mono font-bold text-[#f2faff] tabular-nums-strict">
                        {liveBenchSummary.heldOutCount}
                      </div>
                    </div>
                  )}
                </div>
              )
            )}

            <a
              href="/benchmark"
              onClick={(e) => {
                e.preventDefault();
                triggerHaptic("selection");
                onSelectTab("benchmark");
              }}
              className="sb-hologlass-btn sb-hologlass-btn--green xeno-cmd-btn-emerald min-h-[44px] px-5 py-3 inline-flex items-center justify-center gap-2 font-mono font-bold text-xs uppercase tracking-wider text-white shrink-0"
            >
              <span>View Value Bench</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          SECTION 5 — WHAT CHANGED (SECONDARY COMPACT BELOW THE FOLD)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section
        data-testid="home-what-changed-secondary"
        aria-label="What Changed live SEC filings"
        className="border-t border-[#00f5d4]/20 pt-8 sm:pt-10"
      >
        <WhatChangedHome
          compact
          stocks={stocks}
          onSelectStock={onSelectStock}
          onSelectTickerSymbol={onSelectTickerSymbol}
        />
      </section>
    </div>
  );
};

export default StockBlocHome;
