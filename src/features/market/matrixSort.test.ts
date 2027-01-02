import { describe, it, expect } from "vitest";
import { StockTicker } from "../../types";
import {
  extractRealMetricValue,
  getSortAvailability,
  parseStrictPositiveMetric,
  sortWatchlistStocks,
} from "./matrixSort";

const NOW_MS = Date.parse("2027-01-01T21:00:00.000Z");
const FRESH_TS = "2027-01-01T20:58:00.000Z";
const STALE_TS = "2027-01-01T17:00:00.000Z";

function makeStock(overrides: Partial<StockTicker>): StockTicker {
  return {
    symbol: "TEST",
    name: "Test Corp",
    price: 100,
    change: 1,
    changePercent: 1.0,
    category: "ai_infra",
    sparkline: [],
    history: {},
    marketCap: "",
    high52: 120,
    low52: 80,
    volume: "10M",
    volumeNum: 10_000_000,
    avgVolumeNum: 8_000_000,
    description: "Test ticker",
    tags: ["AI & Tech"],
    lastUpdatedIso: FRESH_TS,
    dataSource: "Third-party market data feed",
    ...overrides,
  };
}

describe("Matrix Sort truth audit — zero synthetic fallbacks, missing values last, deterministic ties", () => {
  const fixtureStocks: StockTicker[] = [
    makeStock({
      symbol: "NVDA",
      name: "NVIDIA",
      price: 140.5,
      changePercent: 4.25,
      volume: "52.4M",
      volumeNum: 52_400_000,
      marketCap: "$3.42T",
      quantMetrics: { rsi14: 68.4, volatility: 48.2, sma20: 132, volumeVsAvg20Ratio: 1.4, percentile52Week: 88 },
      rsi: 68.4,
      category: "ai_infra",
    }),
    makeStock({
      symbol: "MSFT",
      name: "Microsoft",
      price: 420.0,
      changePercent: 1.15,
      volume: "22.1M",
      volumeNum: 22_100_000,
      marketCap: "$3.12T",
      quantMetrics: { rsi14: 68.4, volatility: 24.5, sma20: 410, volumeVsAvg20Ratio: 1.1, percentile52Week: 76 },
      rsi: 68.4,
      category: "ai_infra",
    }),
    makeStock({
      symbol: "PLTR",
      name: "Palantir",
      price: 78.2,
      changePercent: -2.8,
      volume: "65.0M",
      volumeNum: 65_000_000,
      marketCap: "$180.5B",
      quantMetrics: { rsi14: 41.2, volatility: 74.9, sma20: 82, volumeVsAvg20Ratio: 1.6, percentile52Week: 62 },
      rsi: 41.2,
      lastUpdatedIso: STALE_TS,
      category: "ai_infra",
    }),
    makeStock({
      symbol: "PEND",
      name: "Pending Co",
      price: 0,
      changePercent: 0,
      quotePending: true,
      volume: "—",
      volumeNum: null,
      marketCap: "N/A",
      quantMetrics: null,
      rsi: undefined,
      sparkline: [10, 11, 12], // short sparkline MUST NOT fabricate RSI 50 or fake volatility
      category: "robotics",
    }),
    makeStock({
      symbol: "SPARSE",
      name: "Sparse Feed Inc",
      price: 55.0,
      changePercent: 0.5,
      volume: "N/A",
      volumeNum: null,
      marketCap: "",
      quantMetrics: { rsi14: null, volatility: null },
      rsi: undefined,
      sparkline: [50, 52, 54, 55], // only 4 points -> canonical RSI & volatility MUST be null
      category: "robotics",
    }),
  ];

  it("never fabricates RSI 50 or heuristic volatility when canonical metrics are absent", () => {
    const sparse = fixtureStocks.find((s) => s.symbol === "SPARSE")!;
    const pend = fixtureStocks.find((s) => s.symbol === "PEND")!;

    expect(extractRealMetricValue(sparse, "rsi").available).toBe(false);
    expect(extractRealMetricValue(sparse, "rsi").numeric).toBeNull();
    expect(extractRealMetricValue(sparse, "volatility").available).toBe(false);
    expect(extractRealMetricValue(sparse, "volatility").numeric).toBeNull();

    expect(extractRealMetricValue(pend, "rsi").available).toBe(false);
    expect(extractRealMetricValue(pend, "volatility").available).toBe(false);
    expect(extractRealMetricValue(pend, "price").available).toBe(false);
    expect(extractRealMetricValue(pend, "changePercent").available).toBe(false);
    expect(extractRealMetricValue(pend, "volume").available).toBe(false);
    expect(extractRealMetricValue(pend, "marketCap").available).toBe(false);
    expect(extractRealMetricValue(pend, "signal").available).toBe(false);
  });

  it("strictly parses positive metric suffixes (T/B/M/K) and rejects N/A, --, 0, and empty strings", () => {
    expect(parseStrictPositiveMetric("$3.42T")).toBeCloseTo(3.42e12, -6);
    expect(parseStrictPositiveMetric("180.5B")).toBeCloseTo(180.5e9, -4);
    expect(parseStrictPositiveMetric("52.4M")).toBeCloseTo(52.4e6, -2);
    expect(parseStrictPositiveMetric("810K")).toBe(810_000);
    expect(parseStrictPositiveMetric("N/A")).toBeNull();
    expect(parseStrictPositiveMetric("--")).toBeNull();
    expect(parseStrictPositiveMetric("—")).toBeNull();
    expect(parseStrictPositiveMetric("")).toBeNull();
    expect(parseStrictPositiveMetric(0)).toBeNull();
  });

  it("sorts Market Cap accurately in both desc and asc, pushing missing values LAST in BOTH directions", () => {
    const desc = sortWatchlistStocks(fixtureStocks, "marketCap", "desc", { nowMs: NOW_MS });
    expect(desc.map((e) => e.stock.symbol)).toEqual(["NVDA", "MSFT", "PLTR", "PEND", "SPARSE"]);
    expect(desc[0].rank).toBe(1);
    expect(desc[0].badge?.value).toBe("$3.42T");
    expect(desc[3].rank).toBeNull();
    expect(desc[3].badge?.available).toBe(false);
    expect(desc[4].rank).toBeNull();

    const asc = sortWatchlistStocks(fixtureStocks, "marketCap", "asc", { nowMs: NOW_MS });
    // Missing values MUST STILL be last in ascending order (never sorted as 0 at #1!)
    expect(asc.map((e) => e.stock.symbol)).toEqual(["PLTR", "MSFT", "NVDA", "PEND", "SPARSE"]);
    expect(asc[0].rank).toBe(1);
    expect(asc[0].badge?.value).toBe("$180.50B");
    expect(asc[3].rank).toBeNull();
    expect(asc[4].rank).toBeNull();
  });

  it("handles exact ties with shared competition rank and deterministic 1D% + symbol tie-breakers (RSI)", () => {
    const desc = sortWatchlistStocks(fixtureStocks, "rsi", "desc", { nowMs: NOW_MS });
    // NVDA & MSFT both have RSI 68.4 -> both rank #1, NVDA ahead of MSFT by higher 1D% (+4.25% > +1.15%)
    expect(desc.map((e) => e.stock.symbol)).toEqual(["NVDA", "MSFT", "PLTR", "PEND", "SPARSE"]);
    expect(desc[0].rank).toBe(1);
    expect(desc[1].rank).toBe(1);
    expect(desc[2].rank).toBe(3); // competition ranking skips #2 after two-way tie at #1
    expect(desc[3].rank).toBeNull();
    expect(desc[4].rank).toBeNull();

    const asc = sortWatchlistStocks(fixtureStocks, "rsi", "asc", { nowMs: NOW_MS });
    expect(asc.map((e) => e.stock.symbol)).toEqual(["PLTR", "NVDA", "MSFT", "PEND", "SPARSE"]);
    expect(asc[0].rank).toBe(1);
    expect(asc[1].rank).toBe(2);
    expect(asc[2].rank).toBe(2);
    expect(asc[3].rank).toBeNull();
  });

  it("sorts Volatility, Volume, Price, 1D Change (Gainers/Losers), and SB Score strictly on real payload fields with missing LAST", () => {
    const volDesc = sortWatchlistStocks(fixtureStocks, "volatility", "desc", { nowMs: NOW_MS });
    expect(volDesc.map((e) => e.stock.symbol)).toEqual(["PLTR", "NVDA", "MSFT", "PEND", "SPARSE"]);
    expect(volDesc[0].badge?.value).toBe("74.9%");
    expect(volDesc[0].badge?.isStale).toBe(true);
    expect(volDesc[0].badge?.freshnessLabel).toContain("Stale");

    const volumeAsc = sortWatchlistStocks(fixtureStocks, "volume", "asc", { nowMs: NOW_MS });
    expect(volumeAsc.map((e) => e.stock.symbol)).toEqual(["MSFT", "NVDA", "PLTR", "PEND", "SPARSE"]);

    const priceAsc = sortWatchlistStocks(fixtureStocks, "price", "asc", { nowMs: NOW_MS });
    expect(priceAsc.map((e) => e.stock.symbol)).toEqual(["SPARSE", "PLTR", "NVDA", "MSFT", "PEND"]);

    const gainers = sortWatchlistStocks(fixtureStocks, "changePercent", "desc", { nowMs: NOW_MS });
    expect(gainers.map((e) => e.stock.symbol)).toEqual(["NVDA", "MSFT", "SPARSE", "PLTR", "PEND"]);

    const losers = sortWatchlistStocks(fixtureStocks, "changePercent", "asc", { nowMs: NOW_MS });
    expect(losers.map((e) => e.stock.symbol)).toEqual(["PLTR", "SPARSE", "MSFT", "NVDA", "PEND"]);

    const sbDesc = sortWatchlistStocks(fixtureStocks, "signal", "desc", { nowMs: NOW_MS });
    // PEND has quotePending=true -> score null -> MUST sort LAST
    expect(sbDesc[sbDesc.length - 1].stock.symbol).toBe("PEND");
    expect(sbDesc[sbDesc.length - 1].rank).toBeNull();
  });

  it("marks unavailable metrics (Dividend, Beta, Short Interest, or empty Market Cap) honestly as Data unavailable", () => {
    expect(getSortAvailability(fixtureStocks, "dividendYield").available).toBe(false);
    expect(getSortAvailability(fixtureStocks, "dividendYield").reason).toMatch(/data unavailable/i);
    expect(getSortAvailability(fixtureStocks, "beta").available).toBe(false);
    expect(getSortAvailability(fixtureStocks, "shortInterest").available).toBe(false);

    // Simulate live feed where marketCap is empty across all tickers
    const noCapStocks = fixtureStocks.map((s) => ({ ...s, marketCap: "" }));
    const capAvail = getSortAvailability(noCapStocks, "marketCap");
    expect(capAvail.available).toBe(false);
    expect(capAvail.validCount).toBe(0);
    expect(capAvail.reason).toMatch(/data unavailable/i);
  });

  it("preserves active sort order and re-ranks cleanly when filtered by category or search query", () => {
    const aiOnly = fixtureStocks.filter((s) => s.category === "ai_infra");
    const sortedAiByVolDesc = sortWatchlistStocks(aiOnly, "volatility", "desc", { nowMs: NOW_MS });
    expect(sortedAiByVolDesc.map((e) => e.stock.symbol)).toEqual(["PLTR", "NVDA", "MSFT"]);
    expect(sortedAiByVolDesc.map((e) => e.rank)).toEqual([1, 2, 3]);

    const searchFiltered = aiOnly.filter((s) =>
      `${s.symbol} ${s.name}`.toLowerCase().includes("nv") || s.symbol === "PLTR"
    );
    const sortedSearch = sortWatchlistStocks(searchFiltered, "volatility", "desc", { nowMs: NOW_MS });
    expect(sortedSearch.map((e) => e.stock.symbol)).toEqual(["PLTR", "NVDA"]);
    expect(sortedSearch.map((e) => e.rank)).toEqual([1, 2]);
  });

  it("enforces P/E positive ranking with Negative EPS ('Neg EPS') sorted LAST in BOTH asc and desc", () => {
    const peStocks: StockTicker[] = [
      makeStock({
        symbol: "HBM",
        peRatio: "14.19",
        peStatus: "positive",
        fundamentalsMeta: {
          pe: {
            value: 14.19,
            status: "positive",
            epsTtm: 1.44,
            filingDate: "2026-03-27",
            source: "SEC EDGAR 40-F",
            rule: "negative last",
          },
        },
      }),
      makeStock({
        symbol: "AAPL",
        peRatio: "37.56",
        peStatus: "positive",
        fundamentalsMeta: {
          pe: {
            value: 37.56,
            status: "positive",
            epsTtm: 8.98,
            filingDate: "2026-11-03",
            source: "SEC EDGAR 10-K",
            rule: "negative last",
          },
        },
      }),
      makeStock({
        symbol: "LOSS",
        peRatio: undefined,
        peStatus: "negative_eps",
        fundamentalsMeta: {
          pe: {
            value: null,
            status: "negative_eps",
            epsTtm: -1.85,
            filingDate: "2026-11-05",
            source: "SEC EDGAR 10-Q",
            rule: "negative last",
          },
        },
      }),
      makeStock({
        symbol: "SPY",
        peRatio: undefined,
        peStatus: "unavailable",
      }),
    ];

    const peAsc = sortWatchlistStocks(peStocks, "peRatio", "asc", { nowMs: NOW_MS });
    expect(peAsc.map((e) => e.stock.symbol)).toEqual(["HBM", "AAPL", "LOSS", "SPY"]);
    expect(peAsc[0].rank).toBe(1);
    expect(peAsc[0].badge?.value).toBe("14.2x");
    expect(peAsc[2].rank).toBeNull();
    expect(peAsc[2].badge?.available).toBe(false);
    expect(peAsc[2].badge?.unavailableLabel).toBe("Neg EPS ($-1.85)");
    expect(peAsc[3].rank).toBeNull();

    const peDesc = sortWatchlistStocks(peStocks, "peRatio", "desc", { nowMs: NOW_MS });
    expect(peDesc.map((e) => e.stock.symbol)).toEqual(["AAPL", "HBM", "LOSS", "SPY"]);
    expect(peDesc[2].rank).toBeNull();
    expect(peDesc[3].rank).toBeNull();
  });

  it("ranks verified 0.00% SEC dividend non-payers ahead of missing/unmapped ETFs in BOTH directions", () => {
    const divStocks: StockTicker[] = [
      makeStock({
        symbol: "NVDA",
        dividendYield: "0.39%",
        dividendStatus: "payer",
        fundamentalsMeta: {
          dividend: {
            yieldPct: 0.39,
            status: "payer",
            dpsTtm: 0.52,
            filingDate: "2026-12-09",
            source: "SEC EDGAR 10-Q",
          },
        },
      }),
      makeStock({
        symbol: "AMZN",
        dividendYield: "0.00%",
        dividendStatus: "verified_nonpayer",
        fundamentalsMeta: {
          dividend: {
            yieldPct: 0,
            status: "verified_nonpayer",
            dpsTtm: 0,
            filingDate: "2026-10-30",
            source: "SEC EDGAR 10-Q",
          },
        },
      }),
      makeStock({
        symbol: "BTC-USD",
        dividendYield: undefined,
        dividendStatus: "unavailable",
        fundamentalsMeta: {
          dividend: {
            yieldPct: null,
            status: "unavailable",
            dpsTtm: null,
            source: "SEC EDGAR (unmapped)",
          },
        },
      }),
    ];

    const desc = sortWatchlistStocks(divStocks, "dividendYield", "desc", { nowMs: NOW_MS });
    expect(desc.map((e) => e.stock.symbol)).toEqual(["NVDA", "AMZN", "BTC-USD"]);
    expect(desc[1].rank).toBe(2);
    expect(desc[1].badge?.value).toBe("0.00%");
    expect(desc[1].badge?.detailLabel).toBe("Verified non-payer");
    expect(desc[2].rank).toBeNull();
    expect(desc[2].badge?.available).toBe(false);

    const asc = sortWatchlistStocks(divStocks, "dividendYield", "asc", { nowMs: NOW_MS });
    expect(asc.map((e) => e.stock.symbol)).toEqual(["AMZN", "NVDA", "BTC-USD"]);
    expect(asc[0].rank).toBe(1);
    expect(asc[0].badge?.value).toBe("0.00%");
    expect(asc[2].rank).toBeNull();
  });

  it("sorts 1Y Beta and FINRA Biweekly Short Interest with settlement date, Delayed (Biweekly) freshness, and missing/no-SEC-shares last", () => {
    const stocks: StockTicker[] = [
      makeStock({
        symbol: "HBM",
        beta: 2.44,
        shortInterest: 2.7,
        fundamentalsMeta: {
          beta: {
            value: 2.44,
            sampleCount: 250,
            dateRange: "2026-01-05..2026-12-31",
            benchmark: "SPY",
            formula: "OLS",
            source: "Yahoo 1Y Daily Returns vs SPY",
          },
          shortInterest: {
            sharesShort: 10_665_954,
            percentOfSecShares: 2.7,
            daysToCover: 2.4,
            averageDailyVolume: 4_400_000,
            changePercent: 1.5,
            settlementDate: "2026-12-15",
            delayedLabel: "Delayed (Biweekly)",
            source: "FINRA Consolidated Short Interest",
            sourceUrl: "https://www.finra.org/finra-data/browse-catalog/equity-short-interest/data",
          },
        },
      }),
      makeStock({
        symbol: "NVDA",
        beta: 2.5,
        shortInterest: 1.53,
        fundamentalsMeta: {
          beta: {
            value: 2.5,
            sampleCount: 250,
            dateRange: "2026-01-05..2026-12-31",
            benchmark: "SPY",
            formula: "OLS",
            source: "Yahoo 1Y Daily Returns vs SPY",
          },
          shortInterest: {
            sharesShort: 368_321_563,
            percentOfSecShares: 1.53,
            daysToCover: 1.4,
            averageDailyVolume: 263_000_000,
            changePercent: 5.0,
            settlementDate: "2026-12-15",
            delayedLabel: "Delayed (Biweekly)",
            source: "FINRA Consolidated Short Interest",
            sourceUrl: "https://www.finra.org/finra-data/browse-catalog/equity-short-interest/data",
          },
        },
      }),
      makeStock({
        symbol: "SPY",
        beta: 1.0,
        fundamentalsMeta: {
          beta: {
            value: 1.0,
            sampleCount: 250,
            dateRange: "2026-01-05..2026-12-31",
            benchmark: "SPY",
            formula: "OLS",
            source: "Yahoo 1Y Daily Returns vs SPY",
          },
          shortInterest: {
            sharesShort: 72_000_000,
            percentOfSecShares: null,
            daysToCover: 1.2,
            averageDailyVolume: 60_000_000,
            changePercent: null,
            settlementDate: "2026-12-15",
            delayedLabel: "Delayed (Biweekly)",
            source: "FINRA Consolidated Short Interest",
            sourceUrl: "https://www.finra.org/finra-data/browse-catalog/equity-short-interest/data",
          },
        },
      }),
    ];

    const shortDesc = sortWatchlistStocks(stocks, "shortInterest", "desc", { nowMs: NOW_MS });
    expect(shortDesc.map((e) => e.stock.symbol)).toEqual(["HBM", "NVDA", "SPY"]);
    expect(shortDesc[0].badge?.value).toBe("2.70%");
    expect(shortDesc[0].badge?.freshnessLabel).toBe("Delayed (Biweekly)");
    expect(shortDesc[0].badge?.sourceLabel).toBe("FINRA · 2026-12-15");
    expect(shortDesc[0].badge?.detailLabel).toContain("2.4d DTC");
    // ETF with no SEC shares stays unranked at the bottom instead of mixing raw share counts into % sort
    expect(shortDesc[2].rank).toBeNull();
    expect(shortDesc[2].badge?.unavailableLabel).toContain("no SEC shares");

    const betaDesc = sortWatchlistStocks(stocks, "beta", "desc", { nowMs: NOW_MS });
    expect(betaDesc.map((e) => e.stock.symbol)).toEqual(["NVDA", "HBM", "SPY"]);
    expect(betaDesc[0].badge?.detailLabel).toBe("N=250 · 2026-01-05..2026-12-31");
  });
});
