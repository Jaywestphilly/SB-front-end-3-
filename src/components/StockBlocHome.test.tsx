// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import {
  StockBlocHome,
  BLOC_PICKS_PRODUCTS,
  isStockBlocChannelVideo,
  STOCK_BLOC_CHANNEL_ID,
  STOCK_BLOC_SUBSCRIBE_URL,
  SHOPIFY_COLLECTION_URL,
} from "./StockBlocHome";
import { StockTicker } from "../types";

const MOCK_STOCKS: StockTicker[] = [
  {
    symbol: "NVDA",
    name: "NVIDIA Corporation",
    price: 138.4,
    change: 3.1,
    changePercent: 2.29,
    volume: "42M",
    marketCap: "3.4T",
    sbScore: 86,
    category: "AI & Tech",
  } as unknown as StockTicker,
];

const MIXED_YOUTUBE_PAYLOAD = {
  videos: [
    {
      id: `yt_${STOCK_BLOC_CHANNEL_ID}_sbLatest001`,
      youtubeId: "sbLatest001",
      videoUrl: "https://www.youtube.com/watch?v=sbLatest001",
      title: "NVDA 10-K Breakdown: What Changed Inside Data Center Risk",
      channelName: "Stock Bloc",
      category: "Stock Bloc",
      duration: "",
      views: "",
      publishedDate: "@stockbloc • Dec 16, 2026",
      thumbnailUrl: "https://img.youtube.com/vi/sbLatest001/hqdefault.jpg",
      timestamp: Date.parse("2026-12-16T18:00:00Z"),
    },
    {
      id: "yt_UCESLZhusAkFfsNsApnjF_Cg_allIn999999",
      youtubeId: "allIn999999",
      videoUrl: "https://www.youtube.com/watch?v=allIn999999",
      title: "All-In Podcast: Macro Debate Episode 210",
      channelName: "All-In Podcast",
      category: "Macro & Tech",
      duration: "",
      views: "",
      publishedDate: "Dec 16, 2026",
      thumbnailUrl: "https://img.youtube.com/vi/allIn999999/hqdefault.jpg",
      timestamp: Date.parse("2026-12-16T19:00:00Z"),
    },
    {
      id: "yt_UCvjj_9zbjCoGumBPprzrecg_peter888888",
      youtubeId: "peter888888",
      videoUrl: "https://www.youtube.com/watch?v=peter888888",
      title: "Peter Diamandis: Abundance Frontier Keynote",
      channelName: "Peter Diamandis",
      category: "AI & Longevity",
      duration: "",
      views: "",
      publishedDate: "Dec 15, 2026",
      thumbnailUrl: "https://img.youtube.com/vi/peter888888/hqdefault.jpg",
      timestamp: Date.parse("2026-12-15T12:00:00Z"),
    },
    {
      id: `yt_${STOCK_BLOC_CHANNEL_ID}_sbRecent002`,
      youtubeId: "sbRecent002",
      videoUrl: "https://www.youtube.com/watch?v=sbRecent002",
      title: "Space Data Centers & Power Grid Bottlenecks Explained",
      channelName: "Stock Bloc",
      category: "Stock Bloc",
      duration: "",
      views: "",
      publishedDate: "@stockbloc • Dec 12, 2026",
      thumbnailUrl: "https://img.youtube.com/vi/sbRecent002/hqdefault.jpg",
      timestamp: Date.parse("2026-12-12T16:00:00Z"),
    },
    {
      id: `yt_${STOCK_BLOC_CHANNEL_ID}_sbRecent003`,
      youtubeId: "sbRecent003",
      videoUrl: "https://www.youtube.com/watch?v=sbRecent003",
      title: "Reading 13F Filings Without Getting Trapped by 45-Day Lag",
      channelName: "Stock Bloc",
      category: "Stock Bloc",
      duration: "",
      views: "",
      publishedDate: "@stockbloc • Dec 8, 2026",
      thumbnailUrl: "https://img.youtube.com/vi/sbRecent003/hqdefault.jpg",
      timestamp: Date.parse("2026-12-08T14:00:00Z"),
    },
  ],
};

const LIVE_LEADERBOARD_PAYLOAD = {
  displayVersion: "Value Bench V3",
  benchmarkVersion: "PROFIT_BENCHMARK_V3",
  datasetCounts: { total: 40, public: 10, heldOut: 30 },
  count: 2,
  entries: [
    { agentName: "AlphaAgent", score: 54.8, runType: "free_verified" },
    { agentName: "BetaAgent", score: 47.2, runType: "free_verified" },
  ],
  internalBaselines: [
    { agentName: "Ticker Verdict", score: 39.25, runType: "internal" },
  ],
};

const DAILY_TRIGGERS_PAYLOAD = {
  asOf: "2026-12-16T20:00:00Z",
  windowHours: 24,
  triggers: [
    {
      ticker: "NVDA",
      event: "8-K",
      filedDate: "2026-12-16",
      items: ["2.02"],
    },
  ],
};

function makeJsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe("StockBlocHome — YouTube (@stockbloc only), Shopify Bloc Picks (16 live products), Value Bench & What Changed", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/intel/youtube-feed")) {
        return makeJsonResponse(MIXED_YOUTUBE_PAYLOAD);
      }
      if (url.includes("/api/v1/benchmark/leaderboard")) {
        return makeJsonResponse(LIVE_LEADERBOARD_PAYLOAD);
      }
      if (url.includes("/api/v1/signals/daily-triggers")) {
        return makeJsonResponse(DAILY_TRIGGERS_PAYLOAD);
      }
      if (url.includes("/api/13f/filings")) {
        return makeJsonResponse({ funds: [] });
      }
      if (url.includes("/api/merch/bloc-picks")) {
        return makeJsonResponse({
          collectionUrl: SHOPIFY_COLLECTION_URL,
          source: "shopify_live",
          fetchedAt: "2026-12-17T21:00:00.000Z",
          count: BLOC_PICKS_PRODUCTS.length,
          products: BLOC_PICKS_PRODUCTS.map((p) => ({
            id: p.id,
            title: p.name,
            handle: p.handle,
            price: p.price,
            image: p.imageUrl,
            url: p.url,
          })),
        });
      }
      return makeJsonResponse({}, false, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("strictly filters YouTube videos to @stockbloc only and rejects other creators", () => {
    expect(
      isStockBlocChannelVideo({
        id: `yt_${STOCK_BLOC_CHANNEL_ID}_abc12345678`,
        title: "Jay Video",
        channelName: "Stock Bloc",
      })
    ).toBe(true);

    expect(
      isStockBlocChannelVideo({
        id: "yt_UCESLZhusAkFfsNsApnjF_Cg_allIn999999",
        title: "All-In Episode",
        channelName: "All-In Podcast",
        publishedDate: "Dec 16, 2026",
      })
    ).toBe(false);

    expect(
      isStockBlocChannelVideo({
        id: "yt_UCvjj_9zbjCoGumBPprzrecg_peter888888",
        title: "Peter Diamandis",
        channelName: "Peter Diamandis",
        publishedDate: "Dec 15, 2026",
      })
    ).toBe(false);
  });

  it("renders Jay @stockbloc hero video with play embed, Subscribe CTA, recent grid, and zero other creators or fake stats", async () => {
    render(
      <StockBlocHome
        stocks={MOCK_STOCKS}
        onSelectStock={vi.fn()}
        onSelectTickerSymbol={vi.fn()}
        onSelectTab={vi.fn()}
      />
    );

    const h1s = screen.getAllByRole("heading", { level: 1 });
    expect(h1s).toHaveLength(1);

    const subscribeLink = screen.getByRole("link", { name: /Subscribe on YouTube/i });
    expect(subscribeLink.getAttribute("href")).toBe(STOCK_BLOC_SUBSCRIBE_URL);

    await waitFor(() => {
      expect(
        screen.getByText(/NVDA 10-K Breakdown: What Changed Inside Data Center Risk/i)
      ).toBeTruthy();
    });

    expect(screen.queryByText(/All-In Podcast/i)).toBeNull();
    expect(screen.queryByText(/Peter Diamandis/i)).toBeNull();
    expect(screen.queryByText(/subscribers/i)).toBeNull();
    expect(screen.queryByText(/\b\d+[KM]\s+views\b/i)).toBeNull();

    const recentGrid = screen.getByTestId("recent-stockbloc-videos");
    expect(
      within(recentGrid).getByText(/Space Data Centers & Power Grid Bottlenecks Explained/i)
    ).toBeTruthy();
    expect(within(recentGrid).getByText(/Dec 12, 2026/i)).toBeTruthy();
    const recentLinks = within(recentGrid).getAllByRole("link");
    expect(
      recentLinks.some(
        (a) => a.getAttribute("href") === "https://www.youtube.com/watch?v=sbRecent002"
      )
    ).toBe(true);

    const playBtn = screen.getByRole("button", {
      name: /Play NVDA 10-K Breakdown/i,
    });
    fireEvent.click(playBtn);

    const iframe = document.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute("src")).toContain(
      "https://www.youtube-nocookie.com/embed/sbLatest001"
    );
  });

  it("renders all 16 live Shopify Bloc Picks products in exact order with verified prices, dark-wall images, handles, and removes excluded items from Home Picks", async () => {
    expect(BLOC_PICKS_PRODUCTS).toHaveLength(16);

    render(
      <StockBlocHome
        stocks={MOCK_STOCKS}
        onSelectStock={vi.fn()}
        onSelectTickerSymbol={vi.fn()}
        onSelectTab={vi.fn()}
      />
    );

    // Collection CTA links directly to /collections/bloc-picks
    expect(SHOPIFY_COLLECTION_URL).toBe(
      "https://thestockbloc.myshopify.com/collections/bloc-picks"
    );
    const collectionLinks = screen.getAllByRole("link", {
      name: /Shop Bloc Picks|Shop All 16 Bloc Picks/i,
    });
    expect(
      collectionLinks.some((a) => a.getAttribute("href") === SHOPIFY_COLLECTION_URL)
    ).toBe(true);

    // Carousel contains products 1-8 in exact order
    const carousel = screen.getByTestId("bloc-picks-carousel");
    const carouselHeadings = Array.from(carousel.querySelectorAll("h3")).map((el) =>
      el.textContent?.trim()
    );
    expect(carouselHeadings).toEqual([
      "Paid In Full",
      "One Billion Dollars",
      "The Pursuit of Happiness",
      "Warren's Buffet",
      "Ring The Bell Jacquard Crewneck",
      "Market Close Jacquard Cardigan",
      "Philly Woodcut Hoodie",
      "Old English Bell Hoodie",
    ]);
    expect(within(carousel).getAllByText("$39.99")).toHaveLength(4);
    expect(within(carousel).getByText("$124.99")).toBeTruthy();

    // Featured pieces grid contains products 9-16 in exact order
    const featured = screen.getByTestId("featured-pieces-grid");
    const featuredHeadings = Array.from(featured.querySelectorAll("h4")).map((el) =>
      el.textContent?.trim()
    );
    expect(featuredHeadings).toEqual([
      "Bell Camo Crewneck",
      "Capital Carry Duffle",
      "Executive Crest Polo",
      "Graffiti Bell Tee",
      "Gothic Bell Front-Hit Tee",
      "City of Alpha Vintage Art Tee",
      "City of Alpha Sweatsuit Hoodie",
      "City of Alpha Sweatsuit Sweatpants",
    ]);
    expect(within(featured).getByText("$129.99")).toBeTruthy();
    expect(within(featured).getByText("$69.99")).toBeTruthy();
    expect(featured.querySelectorAll(".sb-terminal-card")).toHaveLength(8);
    expect(carousel.querySelectorAll(".sb-terminal-card")).toHaveLength(8);

    // Confirm server-side /api/merch/bloc-picks endpoint was queried (not direct browser Shopify CORS)
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes("/api/merch/bloc-picks"))
      ).toBe(true);
    });

    // Every product links to its exact Shopify handle URL and renders its dark-wall Shopify CDN image
    const paidInFullImg = screen.getByAltText("Paid In Full") as HTMLImageElement;
    expect(paidInFullImg.src).toContain(
      "cdn.shopify.com/s/files/1/0761/4251/0216/files/paid-in-full-darkwall-gallery-exact-mockup.jpg"
    );
    expect(paidInFullImg.getAttribute("referrerpolicy")).toBe("no-referrer");

    const warrenImg = screen.getByAltText("Warren's Buffet") as HTMLImageElement;
    expect(warrenImg.src).toContain(
      "cdn.shopify.com/s/files/1/0761/4251/0216/files/warrens-buffet-darkwall-gallery-exact-mockup.jpg"
    );

    const allLinks = screen.getAllByRole("link");
    for (const product of BLOC_PICKS_PRODUCTS) {
      expect(
        allLinks.some(
          (a) =>
            a.getAttribute("href") ===
            `https://thestockbloc.myshopify.com/products/${product.handle}`
        ),
        `Expected link for handle ${product.handle}`
      ).toBe(true);
    }

    // Removed Home Picks items and stale legacy merch MUST NOT appear on Home Bloc Picks
    expect(screen.queryByText(/Bucket Hat/i)).toBeNull();
    expect(screen.queryByText(/Letterman/i)).toBeNull();
    expect(screen.queryByText(/Sherpa/i)).toBeNull();
    expect(screen.queryByText(/Diagonal Blueprint/i)).toBeNull();
    expect(screen.queryByText(/Neon Logo Tee/i)).toBeNull();
    expect(screen.queryByText(/Quiet Snow/i)).toBeNull();
    expect(screen.queryByText(/Rising Chart Bomber Jacket/i)).toBeNull();
    expect(screen.queryByText(/Data Centers Need Space/i)).toBeNull();

    // Prev/Next carousel buttons are wired
    fireEvent.click(screen.getByRole("button", { name: /Next Bloc Picks/i }));
    fireEvent.click(screen.getByRole("button", { name: /Previous Bloc Picks/i }));
  });

  it("renders live Value Bench strip from leaderboard API and navigates to /benchmark", async () => {
    const onSelectTab = vi.fn();
    render(
      <StockBlocHome
        stocks={MOCK_STOCKS}
        onSelectStock={vi.fn()}
        onSelectTickerSymbol={vi.fn()}
        onSelectTab={onSelectTab}
      />
    );

    const strip = screen.getByTestId("value-bench-strip");
    expect(strip.className).toContain("sb-terminal-frame");

    await waitFor(() => {
      expect(within(strip).getByText("54.80")).toBeTruthy();
      expect(within(strip).getByText("30")).toBeTruthy();
    });

    const cta = within(strip).getByRole("link", { name: /View Value Bench/i });
    expect(cta.getAttribute("href")).toBe("/benchmark");
    fireEvent.click(cta);
    expect(onSelectTab).toHaveBeenCalledWith("benchmark");
  });

  it("renders compact What Changed below the fold preserving foldable two-pane layout and ticker search", async () => {
    render(
      <StockBlocHome
        stocks={MOCK_STOCKS}
        onSelectStock={vi.fn()}
        onSelectTickerSymbol={vi.fn()}
        onSelectTab={vi.fn()}
      />
    );

    const secondary = screen.getByTestId("home-what-changed-secondary");
    expect(within(secondary).getByRole("textbox", { name: /Search ticker/i })).toBeTruthy();

    await waitFor(() => {
      expect(within(secondary).getByTestId("what-changed-two-pane")).toBeTruthy();
      expect(
        within(secondary).getAllByText(/Filed Form 8-K disclosing quarterly results/i).length
      ).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByTestId("home-hero-two-pane").className).toContain("sb-fold-two-pane");
  });

  it("handles YouTube and leaderboard API failures honestly without fabricating videos or scores", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/intel/youtube-feed")) {
        return makeJsonResponse({ error: "Upstream unavailable" }, false, 503);
      }
      if (url.includes("/api/v1/benchmark/leaderboard")) {
        return makeJsonResponse({ error: "Unavailable" }, false, 503);
      }
      if (url.includes("/api/v1/signals/daily-triggers")) {
        return makeJsonResponse({ triggers: [], windowHours: 24, asOf: "2026-12-16T20:00:00Z" });
      }
      return makeJsonResponse({}, false, 404);
    });

    render(
      <StockBlocHome
        stocks={MOCK_STOCKS}
        onSelectStock={vi.fn()}
        onSelectTickerSymbol={vi.fn()}
        onSelectTab={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId("hero-video-empty-state")).toBeTruthy();
    });

    const strip = screen.getByTestId("value-bench-strip");
    expect(within(strip).queryByText("39.25")).toBeNull();
    expect(within(strip).queryByText("54.80")).toBeNull();
  });

  it("renders primary Build with Stock Bloc crystal service slabs with mailto:thestockbloc@gmail.com and /build navigation", async () => {
    const onSelectTab = vi.fn();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(makeJsonResponse({ videos: [] }));

    render(
      <StockBlocHome
        stocks={MOCK_STOCKS}
        onSelectStock={vi.fn()}
        onSelectTickerSymbol={vi.fn()}
        onSelectTab={onSelectTab}
      />
    );

    const buildSection = screen.getByTestId("home-build-section");
    expect(buildSection).toBeTruthy();
    expect(within(buildSection).getByTestId("home-build-slab-websites-apps")).toBeTruthy();
    expect(within(buildSection).getByTestId("home-build-slab-ai-workflows")).toBeTruthy();
    expect(within(buildSection).getByTestId("home-build-slab-lead-local")).toBeTruthy();
    expect(within(buildSection).getByTestId("home-build-slab-dashboards-apis")).toBeTruthy();

    const mailtoLink = within(buildSection).getByTestId("home-build-mailto-cta");
    expect(mailtoLink.getAttribute("href")).toContain("mailto:thestockbloc@gmail.com");

    const buildPageCta = within(buildSection).getByTestId("home-build-page-cta");
    fireEvent.click(buildPageCta);
    expect(onSelectTab).toHaveBeenCalledWith("build_hire");
  });
});

