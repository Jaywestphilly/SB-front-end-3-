import fs from "fs";
import os from "os";
import path from "path";
import { describe, it, expect } from "vitest";
import {
  calculateOlsBeta,
  computeDynamicFundamentalsForPrice,
  extractSecFundamentalsFromCompanyFacts,
  loadPersistedFundamentalsCache,
  parseFinraShortInterestRows,
  savePersistedFundamentalsCache,
  FundamentalsCachePayload,
  BETA_MIN_OVERLAP_DAYS,
  PE_NEGATIVE_EPS_RULE,
} from "./fundamentalsService.js";

const NOW_MS = Date.parse("2027-01-02T00:00:00.000Z");

describe("Official Free Fundamentals Pipeline (SEC EDGAR + FINRA + 1Y OLS Beta)", () => {
  it("extracts US-GAAP SEC shares, FY+YTD TTM diluted EPS, and TTM cash dividends accurately (NVDA-style)", () => {
    const companyFacts = {
      entityName: "NVIDIA CORP",
      facts: {
        dei: {
          EntityCommonStockSharesOutstanding: {
            units: {
              shares: [
                {
                  val: 24_000_000_000,
                  end: "2026-12-07",
                  filed: "2026-12-09",
                  accn: "0001045810-26-000101",
                  form: "10-Q",
                },
              ],
            },
          },
        },
        "us-gaap": {
          EarningsPerShareDiluted: {
            units: {
              "USD/shares": [
                { start: "2025-01-27", end: "2026-01-25", val: 4.9, accn: "0001045810-26-000021", form: "10-K", filed: "2026-02-25" },
                { start: "2025-01-27", end: "2025-10-26", val: 3.14, accn: "0001045810-26-000101", form: "10-Q", filed: "2026-12-09" },
                { start: "2026-01-26", end: "2026-10-25", val: 7.55, accn: "0001045810-26-000101", form: "10-Q", filed: "2026-12-09" },
              ],
            },
          },
          CommonStockDividendsPerShareDeclared: {
            units: {
              "USD/shares": [
                { start: "2025-01-27", end: "2026-01-25", val: 0.04, accn: "0001045810-26-000021", form: "10-K", filed: "2026-02-25" },
                { start: "2025-01-27", end: "2025-10-26", val: 0.03, accn: "0001045810-26-000101", form: "10-Q", filed: "2026-12-09" },
                { start: "2026-01-26", end: "2026-10-25", val: 0.51, accn: "0001045810-26-000101", form: "10-Q", filed: "2026-12-09" },
              ],
            },
          },
        },
      },
    };

    const extracted = extractSecFundamentalsFromCompanyFacts(companyFacts, "1045810", NOW_MS);
    expect(extracted.secShares?.sharesOutstanding).toBe(24_000_000_000);
    expect(extracted.secShares?.filingDate).toBe("2026-12-09");
    expect(extracted.secShares?.accessionNumber).toBe("0001045810-26-000101");
    expect(extracted.secShares?.secFilingUrl).toBe(
      "https://www.sec.gov/Archives/edgar/data/1045810/000104581026000101/"
    );

    // 4.90 + 7.55 - 3.14 = 9.31
    expect(extracted.secEps?.epsTtm).toBeCloseTo(9.31, 4);
    expect(extracted.secEps?.method).toBe("fy_plus_ytd_delta");

    // 0.04 + 0.51 - 0.03 = 0.52
    expect(extracted.secDividend.status).toBe("payer");
    expect(extracted.secDividend.dpsTtm).toBeCloseTo(0.52, 4);

    // Dynamic calculation against live quote price ($134.85)
    const computed = computeDynamicFundamentalsForPrice(
      {
        symbol: "NVDA",
        cik: "0001045810",
        entityName: "NVIDIA CORP",
        edgarBrowseUrl: "https://www.sec.gov/edgar/browse/?CIK=0001045810",
        companyFactsUrl: "https://data.sec.gov/api/xbrl/companyfacts/CIK0001045810.json",
        secShares: extracted.secShares,
        secEps: extracted.secEps,
        secDividend: extracted.secDividend,
        beta: null,
        shortInterest: null,
        snapshotPrice: 134.85,
        snapshotPriceTimestamp: "2027-01-01T21:58:26.866Z",
        marketCap: null,
        peRatio: null,
        peStatus: "unavailable",
        peRule: PE_NEGATIVE_EPS_RULE,
        dividendYieldPct: null,
        dividendStatus: "unavailable",
        updatedAt: "2027-01-01T22:00:00.000Z",
      },
      134.85,
      "2027-01-01T21:58:26.866Z",
      { updatedAt: "2027-01-01T22:00:00.000Z", stale: false, staleLabel: null }
    );

    expect(computed?.marketCap).toBe(3_236_400_000_000);
    expect(computed?.peStatus).toBe("positive");
    expect(computed?.peRatio).toBeCloseTo(14.48, 2);
    expect(computed?.dividendStatus).toBe("payer");
    expect(computed?.dividendYieldPct).toBeCloseTo(0.39, 2);
    expect(computed?.fundamentalsMeta.marketCap?.label).toContain("0001045810-26-000101");
  });

  it("extracts IFRS-Full filings (HBM-style 40-F) including aggregate cash dividends divided by SEC shares", () => {
    const hbmFacts = {
      entityName: "Hudbay Minerals Inc.",
      facts: {
        dei: {
          EntityCommonStockSharesOutstanding: {
            units: {
              shares: [
                {
                  val: 395_521_903,
                  end: "2025-12-31",
                  filed: "2026-03-27",
                  accn: "0001062993-26-001648",
                  form: "40-F",
                },
              ],
            },
          },
        },
        "ifrs-full": {
          DilutedEarningsLossPerShare: {
            units: {
              "USD/shares": [
                {
                  start: "2025-01-01",
                  end: "2025-12-31",
                  val: 1.44,
                  accn: "0001062993-26-001648",
                  form: "40-F",
                  filed: "2026-03-27",
                },
              ],
            },
          },
          DividendsPaidClassifiedAsFinancingActivities: {
            units: {
              USD: [
                {
                  start: "2025-01-01",
                  end: "2025-12-31",
                  val: 5_600_000,
                  accn: "0001062993-26-001648",
                  form: "40-F",
                  filed: "2026-03-27",
                },
              ],
            },
          },
        },
      },
    };

    const extracted = extractSecFundamentalsFromCompanyFacts(hbmFacts, "1322422", NOW_MS);
    expect(extracted.secShares?.sharesOutstanding).toBe(395_521_903);
    expect(extracted.secEps?.epsTtm).toBeCloseTo(1.44, 4);
    expect(extracted.secEps?.taxonomy).toBe("ifrs-full");
    expect(extracted.secDividend.status).toBe("payer");
    expect(extracted.secDividend.dpsTtm).toBeCloseTo(5_600_000 / 395_521_903, 4);
  });

  it("enforces negative EPS rule (peStatus='negative_eps', peRatio=null) and verified SEC non-payer dividend rule (0.00%)", () => {
    const lossMakingNonPayerFacts = {
      entityName: "GROWTH LABS INC",
      facts: {
        dei: {
          EntityCommonStockSharesOutstanding: {
            units: {
              shares: [
                {
                  val: 100_000_000,
                  end: "2026-09-30",
                  filed: "2026-11-05",
                  accn: "0001234567-26-000010",
                  form: "10-Q",
                },
              ],
            },
          },
        },
        "us-gaap": {
          EarningsPerShareDiluted: {
            units: {
              "USD/shares": [
                { start: "2025-10-01", end: "2026-09-30", val: -2.45, accn: "0001234567-26-000010", form: "10-K", filed: "2026-11-05" },
              ],
            },
          },
        },
      },
    };

    const extracted = extractSecFundamentalsFromCompanyFacts(lossMakingNonPayerFacts, "1234567", NOW_MS);
    expect(extracted.secEps?.epsTtm).toBe(-2.45);
    expect(extracted.secDividend.status).toBe("verified_nonpayer");
    expect(extracted.secDividend.dpsTtm).toBe(0);

    const computed = computeDynamicFundamentalsForPrice(
      {
        symbol: "GROW",
        cik: "0001234567",
        entityName: "GROWTH LABS INC",
        edgarBrowseUrl: null,
        companyFactsUrl: null,
        secShares: extracted.secShares,
        secEps: extracted.secEps,
        secDividend: extracted.secDividend,
        beta: null,
        shortInterest: null,
        snapshotPrice: 50,
        snapshotPriceTimestamp: "2027-01-01T21:00:00.000Z",
        marketCap: null,
        peRatio: null,
        peStatus: "negative_eps",
        peRule: PE_NEGATIVE_EPS_RULE,
        dividendYieldPct: 0,
        dividendStatus: "verified_nonpayer",
        updatedAt: "2027-01-01T22:00:00.000Z",
      },
      50,
      "2027-01-01T21:00:00.000Z",
      { updatedAt: "2027-01-01T22:00:00.000Z", stale: false, staleLabel: null }
    );

    expect(computed?.peStatus).toBe("negative_eps");
    expect(computed?.peRatio).toBeNull();
    expect(computed?.dividendStatus).toBe("verified_nonpayer");
    expect(computed?.dividendYieldPct).toBe(0);
  });

  it("calculates exact 1Y OLS Beta vs SPY (Cov/Var), records sample count & date range, and rejects < 60 overlapping days", () => {
    const spySeries: Array<{ date: string; close: number }> = [];
    const doubleBetaStock: Array<{ date: string; close: number }> = [];
    let spyPrice = 500;
    let stockPrice = 100;

    for (let i = 0; i < 120; i++) {
      const dt = new Date(Date.UTC(2026, 0, 2 + i)).toISOString().slice(0, 10);
      const rSpy = i % 3 === 0 ? 0.012 : i % 3 === 1 ? -0.008 : 0.004;
      spyPrice = spyPrice * (1 + rSpy);
      stockPrice = stockPrice * (1 + 2 * rSpy);
      spySeries.push({ date: dt, close: spyPrice });
      doubleBetaStock.push({ date: dt, close: stockPrice });
    }

    const spySelf = calculateOlsBeta(spySeries, spySeries, BETA_MIN_OVERLAP_DAYS);
    expect(spySelf?.beta).toBe(1);
    expect(spySelf?.sampleCount).toBe(119);
    expect(spySelf?.dateRange).toContain("..");

    const res2x = calculateOlsBeta(doubleBetaStock, spySeries, BETA_MIN_OVERLAP_DAYS);
    expect(res2x?.beta).toBeCloseTo(2.0, 2);
    expect(res2x?.sampleCount).toBe(119);
    expect(res2x?.benchmark).toBe("SPY");

    // Insufficient history (< 60 overlapping returns) MUST return null (Data unavailable)
    const shortHistory = doubleBetaStock.slice(0, 40);
    expect(calculateOlsBeta(shortHistory, spySeries, BETA_MIN_OVERLAP_DAYS)).toBeNull();
  });

  it("parses FINRA biweekly short interest rows, selects latest settlementDate, computes % of SEC shares, and applies Delayed (Biweekly) label", () => {
    const rows = [
      {
        symbolCode: "NVDA",
        settlementDate: "2026-11-30",
        currentShortPositionQuantity: 300_000_000,
        previousShortPositionQuantity: 290_000_000,
        averageDailyVolumeQuantity: 250_000_000,
        daysToCoverQuantity: 1.2,
        changePercent: 3.45,
        marketClassCode: "NNM",
      },
      {
        symbolCode: "NVDA",
        settlementDate: "2026-12-15",
        currentShortPositionQuantity: 368_321_563,
        previousShortPositionQuantity: 300_000_000,
        averageDailyVolumeQuantity: 263_000_000,
        daysToCoverQuantity: 1.4,
        changePercent: 22.77,
        marketClassCode: "NNM",
      },
      {
        symbolCode: "SPY",
        settlementDate: "2026-12-15",
        currentShortPositionQuantity: 72_000_000,
        averageDailyVolumeQuantity: 60_000_000,
        daysToCoverQuantity: 1.2,
        marketClassCode: "ARCA",
      },
    ];

    const parsed = parseFinraShortInterestRows(rows, { NVDA: 24_000_000_000, SPY: null });
    expect(parsed.NVDA.settlementDate).toBe("2026-12-15");
    expect(parsed.NVDA.sharesShort).toBe(368_321_563);
    expect(parsed.NVDA.daysToCover).toBe(1.4);
    expect(parsed.NVDA.percentOfSecShares).toBeCloseTo(1.53, 2);
    expect(parsed.NVDA.delayedLabel).toBe("Delayed (Biweekly)");

    // ETF without SEC shares retains honest FINRA share count while percentOfSecShares stays null
    expect(parsed.SPY.sharesShort).toBe(72_000_000);
    expect(parsed.SPY.percentOfSecShares).toBeNull();
  });

  it("persists daily cache on disk and labels aged cache (>24h) honestly as Stale (cached YYYY-MM-DD)", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sb-fund-test-"));
    const tmpCache = path.join(tmpDir, "fundamentals_cache.json");

    const samplePayload: FundamentalsCachePayload = {
      version: 1,
      updated_at: "2026-12-28T15:00:00.000Z",
      cached_date: "2026-12-28",
      stale: false,
      stale_label: null,
      last_error: null,
      sources: {
        sec_edgar: "SEC EDGAR",
        finra_short_interest: "FINRA",
        beta_price_history: "Yahoo 1Y",
      },
      pe_negative_eps_rule: PE_NEGATIVE_EPS_RULE,
      dividend_nonpayer_rule: "rule",
      beta_rule: "rule",
      short_interest_rule: "rule",
      coverage: {
        totalTickers: 0,
        marketCapCount: 0,
        pePositiveCount: 0,
        peNegativeEpsCount: 0,
        peTotalVerifiedEpsCount: 0,
        dividendPayerCount: 0,
        dividendVerifiedNonPayerCount: 0,
        dividendTotalVerifiedCount: 0,
        betaCount: 0,
        shortInterestFinraCount: 0,
        shortInterestPercentSecCount: 0,
      },
      tickers: {},
    };

    savePersistedFundamentalsCache(samplePayload, tmpCache);

    // 4 days later -> MUST load as stale with explicit cached date label
    const loadedStale = loadPersistedFundamentalsCache(
      tmpCache,
      Date.parse("2027-01-01T18:00:00.000Z")
    );
    expect(loadedStale?.stale).toBe(true);
    expect(loadedStale?.stale_label).toBe("Stale (cached 2026-12-28)");

    // Within 24h -> fresh
    const loadedFresh = loadPersistedFundamentalsCache(
      tmpCache,
      Date.parse("2026-12-29T10:00:00.000Z")
    );
    expect(loadedFresh?.stale).toBe(false);
    expect(loadedFresh?.stale_label).toBeNull();

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("normalizes TSM 1 ADR = 5 ordinary shares (~$1.76T cap, 0.62% FINRA short %) and guards TWD dividends from false 0.00% non-payer", () => {
    const tsmFacts = {
      entityName: "Taiwan Semiconductor Manufacturing Company Limited",
      facts: {
        "ifrs-full": {
          NumberOfSharesIssued: {
            units: {
              shares: [
                {
                  val: 25_932_524_521,
                  end: "2025-12-31",
                  filed: "2026-04-16",
                  accn: "0001628280-26-025362",
                  form: "20-F",
                },
              ],
            },
          },
          DividendsPaidClassifiedAsFinancingActivities: {
            units: {
              TWD: [
                {
                  start: "2025-01-01",
                  end: "2025-12-31",
                  val: 466_780_000_000,
                  accn: "0001628280-26-025362",
                  form: "20-F",
                  filed: "2026-04-16",
                },
              ],
            },
          },
        },
      },
    };

    const extracted = extractSecFundamentalsFromCompanyFacts(tsmFacts, "1046179", NOW_MS, "TSM");
    // 25,932,524,521 ordinary shares ÷ 5 = 5,186,504,904 ADRs
    expect(extracted.secShares?.sharesOutstanding).toBe(5_186_504_904);
    expect(extracted.secShares?.ordinarySharesOutstanding).toBe(25_932_524_521);
    expect(extracted.secShares?.ordinarySharesPerAdr).toBe(5);

    // Must NEVER label TSM as 0.00% verified_nonpayer when it files TWD dividends
    expect(extracted.secDividend.status).toBe("unavailable");
    expect(extracted.secDividend.dpsTtm).toBeNull();
    expect(extracted.secDividend.unavailableReason).toContain("TWD");

    const finra = parseFinraShortInterestRows(
      [
        {
          symbolCode: "TSM",
          settlementDate: "2026-12-15",
          currentShortPositionQuantity: 32_410_950,
          daysToCoverQuantity: 2.8,
        },
      ],
      { TSM: extracted.secShares?.sharesOutstanding }
    );
    // 32.41M / 5.1865B ADS = 0.62% (NOT 0.12%!)
    expect(finra.TSM.percentOfSecShares).toBeCloseTo(0.62, 2);

    const computed = computeDynamicFundamentalsForPrice(
      {
        symbol: "TSM",
        cik: "0001046179",
        entityName: extracted.entityName,
        edgarBrowseUrl: "https://www.sec.gov/edgar/browse/?CIK=0001046179",
        companyFactsUrl: "https://data.sec.gov/api/xbrl/companyfacts/CIK0001046179.json",
        secShares: extracted.secShares,
        secEps: extracted.secEps,
        secDividend: extracted.secDividend,
        beta: null,
        shortInterest: finra.TSM,
        snapshotPrice: 339.09,
        snapshotPriceTimestamp: "2027-01-01T21:58:26.866Z",
        marketCap: null,
        peRatio: null,
        peStatus: "unavailable",
        peRule: PE_NEGATIVE_EPS_RULE,
        dividendYieldPct: null,
        dividendStatus: "unavailable",
        updatedAt: "2027-01-02T00:00:00.000Z",
      },
      339.09,
      "2027-01-01T21:58:26.866Z",
      { updatedAt: "2027-01-02T00:00:00.000Z", stale: false, staleLabel: null }
    );

    // ~$1.7587T (NOT $8.79T!)
    expect(computed?.marketCap).toBeGreaterThan(1_700_000_000_000);
    expect(computed?.marketCap).toBeLessThan(1_820_000_000_000);
    expect(computed?.fundamentalsMeta.marketCap?.label).toContain("1 ADR = 5 ord");
    expect(computed?.dividendStatus).toBe("unavailable");
    expect(computed?.dividendYieldPct).toBeNull();
  });

  it("catches BABA cover-page DEI 10x XBRL typo, applies 1 ADS = 8 ordinary shares to shares/EPS/dividends, and guards ASML EUR dividends", () => {
    const babaFacts = {
      entityName: "Alibaba Group Holding Limited",
      facts: {
        dei: {
          EntityCommonStockSharesOutstanding: {
            units: {
              shares: [
                {
                  val: 1_858_037_427, // Missing trailing digit (10x XBRL cover-page typo)
                  end: "2026-03-31",
                  filed: "2026-05-20",
                  accn: "0001193125-26-231755",
                  form: "20-F",
                },
              ],
            },
          },
        },
        "us-gaap": {
          CommonStockSharesOutstanding: {
            units: {
              shares: [
                {
                  val: 18_580_374_278, // Exact ordinary share count in same filing
                  end: "2026-03-31",
                  filed: "2026-05-20",
                  accn: "0001193125-26-231755",
                  form: "20-F",
                },
              ],
            },
          },
          EarningsPerShareDiluted: {
            units: {
              "USD/shares": [
                {
                  start: "2025-04-01",
                  end: "2026-03-31",
                  val: 0.8, // Per ordinary share
                  accn: "0001193125-26-231755",
                  form: "20-F",
                  filed: "2026-05-20",
                },
              ],
            },
          },
          PaymentsOfDividends: {
            units: {
              USD: [
                {
                  start: "2025-04-01",
                  end: "2026-03-31",
                  val: 4_890_000_000,
                  accn: "0001193125-26-231755",
                  form: "20-F",
                  filed: "2026-05-20",
                },
              ],
            },
          },
        },
      },
    };

    const baba = extractSecFundamentalsFromCompanyFacts(babaFacts, "1577552", NOW_MS, "BABA");
    expect(baba.secShares?.ordinarySharesOutstanding).toBe(18_580_374_278);
    expect(baba.secShares?.sharesOutstanding).toBe(2_322_546_785);
    expect(baba.secShares?.ordinarySharesPerAdr).toBe(8);
    expect(baba.secEps?.epsTtm).toBeCloseTo(6.4, 4);
    expect(baba.secDividend.status).toBe("payer");
    expect(baba.secDividend.dpsTtm).toBeCloseTo(4_890_000_000 / 2_322_546_785, 3);

    const asmlFacts = {
      entityName: "ASML HOLDING NV",
      facts: {
        "us-gaap": {
          CommonStockSharesOutstanding: {
            units: {
              shares: [
                {
                  val: 385_417_665,
                  end: "2025-12-31",
                  filed: "2026-02-25",
                  accn: "0001628280-26-011378",
                  form: "20-F",
                },
              ],
            },
          },
          CommonStockDividendsPerShareCashPaid: {
            units: {
              "EUR/shares": [
                {
                  start: "2025-01-01",
                  end: "2025-12-31",
                  val: 6.4,
                  accn: "0001628280-26-011378",
                  form: "20-F",
                  filed: "2026-02-25",
                },
              ],
            },
          },
        },
      },
    };

    const asml = extractSecFundamentalsFromCompanyFacts(asmlFacts, "937966", NOW_MS, "ASML");
    expect(asml.secShares?.sharesOutstanding).toBe(385_417_665);
    expect(asml.secDividend.status).toBe("unavailable");
    expect(asml.secDividend.unavailableReason).toContain("EUR");
  });
});
