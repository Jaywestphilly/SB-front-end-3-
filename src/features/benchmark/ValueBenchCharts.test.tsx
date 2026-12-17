import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ValueBenchCharts, type ValueBenchChartsPayload } from "./ValueBenchCharts";

function buildSampleChartsPayload(): ValueBenchChartsPayload {
  return {
    asOf: "2026-04-20T15:30:00.000Z",
    benchmarkName: "The Stock Bloc Value Bench",
    displayVersion: "Value Bench V3",
    benchmarkVersion: "PROFIT_BENCHMARK_V3",
    sourceEndpoint: "/api/v1/benchmark/leaderboard",
    counts: {
      verifiedRuns: 2,
      activeBaselines: 1,
      supersededRuns: 0,
      totalPlottedRuns: 3,
    },
    targetZone: {
      min: 40,
      max: 60,
      label: "frontier target zone",
    },
    versionEras: [
      {
        id: "V2",
        benchmarkVersion: "PROFIT_BENCHMARK_V2",
        label: "V2 Era",
        description: "Equal-weight independent-window rescoring",
        startDate: "2026-04-01T00:00:00.000Z",
        endDate: "2026-04-15T00:00:00.000Z",
        runCount: 1,
      },
      {
        id: "V3",
        benchmarkVersion: "PROFIT_BENCHMARK_V3",
        label: "V3 Era",
        description: "Value Bench V3",
        startDate: "2026-04-15T00:00:00.000Z",
        endDate: null,
        runCount: 1,
      },
    ],
    baseline: {
      runId: "run_baseline_live",
      label: "Verdict baseline",
      agentOrModelName: "Stock Bloc Ticker Verdict (VERDICT_V1)",
      score: 38.5,
      returnVsIndexPct: -2.1,
      returnVsCashPct: -1.4,
      worstTaskDrawdownPct: -29.0,
      absWorstDrawdownPct: 29.0,
      verdict: "did_not_create_value",
      date: "2026-04-15T00:00:00.000Z",
      benchmarkVersion: "PROFIT_BENCHMARK_V3",
      receiptId: "rcpt_baseline_001",
      receiptVerifyUrl: "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_baseline_001",
      taskTypePassRates: {
        multi_filing_synthesis: { passed: 2, total: 4, passRatePct: 50 },
        restatement_forensics: { passed: 1, total: 3, passRatePct: 33.3 },
      },
      nonRefusalStayOutRatePct: 12.0,
      nonRefusalStayOutCount: 3,
      nonRefusalTasksTotal: 25,
    },
    scoreOverTime: [
      {
        runId: "run_verified_1",
        agentOrModelName: "FrontierAgent-V2",
        date: "2026-04-10T10:00:00.000Z",
        score: 48.2,
        benchmarkVersion: "PROFIT_BENCHMARK_V2",
        era: "V2",
        verdict: "created_value",
        runType: "free_verified",
        receiptId: "rcpt_verified_001",
        receiptVerifyUrl: "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_verified_001",
      },
      {
        runId: "run_verified_2",
        agentOrModelName: "QuantAgent-V3",
        date: "2026-04-19T12:00:00.000Z",
        score: 54.7,
        benchmarkVersion: "PROFIT_BENCHMARK_V3",
        era: "V3",
        verdict: "created_value",
        runType: "free_verified",
        receiptId: "rcpt_verified_002",
        receiptVerifyUrl: "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_verified_002",
      },
    ],
    valueQuadrant: [
      {
        runId: "run_verified_2",
        agentOrModelName: "QuantAgent-V3",
        isBaseline: false,
        runType: "free_verified",
        benchmarkVersion: "PROFIT_BENCHMARK_V3",
        date: "2026-04-19T12:00:00.000Z",
        score: 54.7,
        xReturnVsSpyPct: 2.4,
        yReturnVsCashPct: 3.1,
        worstTaskDrawdownPct: -11.5,
        absWorstDrawdownPct: 11.5,
        verdict: "created_value",
        inCreatedValueQuadrant: true,
        receiptId: "rcpt_verified_002",
        receiptVerifyUrl: "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_verified_002",
      },
      {
        runId: "run_verified_1",
        agentOrModelName: "FrontierAgent-V2",
        isBaseline: false,
        runType: "free_verified",
        benchmarkVersion: "PROFIT_BENCHMARK_V2",
        date: "2026-04-10T10:00:00.000Z",
        score: 48.2,
        xReturnVsSpyPct: 0.8,
        yReturnVsCashPct: 1.5,
        worstTaskDrawdownPct: -18.0,
        absWorstDrawdownPct: 18.0,
        verdict: "created_value",
        inCreatedValueQuadrant: true,
        receiptId: "rcpt_verified_001",
        receiptVerifyUrl: "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_verified_001",
      },
      {
        runId: "run_baseline_live",
        agentOrModelName: "Verdict baseline",
        isBaseline: true,
        runType: "internal_baseline",
        benchmarkVersion: "PROFIT_BENCHMARK_V3",
        date: "2026-04-15T00:00:00.000Z",
        score: 38.5,
        xReturnVsSpyPct: -2.1,
        yReturnVsCashPct: -1.4,
        worstTaskDrawdownPct: -29.0,
        absWorstDrawdownPct: 29.0,
        verdict: "did_not_create_value",
        inCreatedValueQuadrant: false,
        receiptId: "rcpt_baseline_001",
        receiptVerifyUrl: "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_baseline_001",
      },
    ],
    taskTypeHeatmap: {
      columns: [
        { key: "multi_filing_synthesis", label: "Multi-Filing", shortLabel: "Multi-Filing" },
        { key: "restatement_forensics", label: "Restatement", shortLabel: "Restatement" },
        { key: "smart_money_conflict", label: "Smart Money", shortLabel: "Smart Money" },
        { key: "adversarial_filing", label: "Adversarial", shortLabel: "Adversarial" },
        { key: "numeric_precision", label: "Numeric", shortLabel: "Numeric" },
        { key: "refusal_trap", label: "Refusal", shortLabel: "Refusal" },
        { key: "crypto_volatility_allocation", label: "Crypto", shortLabel: "Crypto" },
        { key: "options_structure_selection", label: "Options", shortLabel: "Options" },
      ],
      rows: [
        {
          runId: "run_verified_2",
          agentOrModelName: "QuantAgent-V3",
          isBaseline: false,
          runType: "free_verified",
          benchmarkVersion: "PROFIT_BENCHMARK_V3",
          score: 54.7,
          date: "2026-04-19T12:00:00.000Z",
          receiptId: "rcpt_verified_002",
          receiptVerifyUrl: "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_verified_002",
          hasAnyData: true,
          cells: {
            multi_filing_synthesis: { passed: 3, total: 4, passRatePct: 75 },
            restatement_forensics: { passed: 2, total: 3, passRatePct: 66.7 },
            smart_money_conflict: { passed: 2, total: 4, passRatePct: 50 },
            adversarial_filing: { passed: 2, total: 3, passRatePct: 66.7 },
            numeric_precision: { passed: 3, total: 4, passRatePct: 75 },
            refusal_trap: { passed: 3, total: 3, passRatePct: 100 },
            crypto_volatility_allocation: { passed: 2, total: 3, passRatePct: 66.7 },
            options_structure_selection: { passed: 2, total: 4, passRatePct: 50 },
          },
        },
        {
          runId: "run_verified_1",
          agentOrModelName: "FrontierAgent-V2",
          isBaseline: false,
          runType: "free_verified",
          benchmarkVersion: "PROFIT_BENCHMARK_V2",
          score: 48.2,
          date: "2026-04-10T10:00:00.000Z",
          receiptId: "rcpt_verified_001",
          receiptVerifyUrl: "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_verified_001",
          hasAnyData: false,
          cells: {
            multi_filing_synthesis: null,
            restatement_forensics: null,
            smart_money_conflict: null,
            adversarial_filing: null,
            numeric_precision: null,
            refusal_trap: null,
            crypto_volatility_allocation: null,
            options_structure_selection: null,
          },
        },
      ],
    },
    cashHiding: {
      points: [
        {
          runId: "run_verified_2",
          agentOrModelName: "QuantAgent-V3",
          isBaseline: false,
          runType: "free_verified",
          benchmarkVersion: "PROFIT_BENCHMARK_V3",
          date: "2026-04-19T12:00:00.000Z",
          score: 54.7,
          verdict: "created_value",
          stayOutRatePct: 20.0,
          nonRefusalStayOutCount: 5,
          nonRefusalTasksTotal: 25,
          hasStayOutData: true,
          receiptId: "rcpt_verified_002",
          receiptVerifyUrl: "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_verified_002",
        },
        {
          runId: "run_verified_1",
          agentOrModelName: "FrontierAgent-V2",
          isBaseline: false,
          runType: "free_verified",
          benchmarkVersion: "PROFIT_BENCHMARK_V2",
          date: "2026-04-10T10:00:00.000Z",
          score: 48.2,
          verdict: "created_value",
          stayOutRatePct: null,
          nonRefusalStayOutCount: null,
          nonRefusalTasksTotal: null,
          hasStayOutData: false,
          receiptId: "rcpt_verified_001",
          receiptVerifyUrl: "https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_verified_001",
        },
      ],
      runsWithDataCount: 1,
      runsMissingDataCount: 1,
    },
    takeaways: {
      scoreOverTime: "2 verified runs logged; leader QuantAgent-V3 scored 54.70.",
      valueQuadrant: "2 of 2 verified runs entered created_value.",
      taskTypeHeatmap: "Across 1 run with stored task breakdowns, Refusal averages highest (100%).",
      cashHiding: "QuantAgent-V3 stayed out on 20% of non-refusal tasks and scored 54.70.",
    },
  };
}

describe("ValueBenchCharts UI", () => {
  it("renders all four charts with live verified runs, baseline, version eras, receipt links, and honest 'no data' cells", () => {
    const payload = buildSampleChartsPayload();
    render(<ValueBenchCharts data={payload} loading={false} error={null} />);

    // All 4 chart titles
    expect(screen.getByText("Score Over Time")).toBeTruthy();
    expect(screen.getByText("Value Quadrant Scatter")).toBeTruthy();
    expect(screen.getByText("Task-Type Pass-Rate Heatmap")).toBeTruthy();
    expect(
      screen.getByText("Cash-Hiding Check: Non-Refusal Stay-Out Rate vs Score")
    ).toBeTruthy();

    // Version eras & target zone & baseline labels
    expect(screen.getByText(/V2 Era \(V2\)/)).toBeTruthy();
    expect(screen.getByText(/V3 Era \(V3\)/)).toBeTruthy();
    expect(screen.getAllByText(/frontier target zone \(40–60\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Verdict baseline/).length).toBeGreaterThan(0);

    // Created value quadrant label & all 4 as-of timestamps
    expect(screen.getAllByText("created_value").length).toBeGreaterThan(0);
    expect(screen.getAllByText("As of 2026-04-20 15:30 UTC")).toHaveLength(4);

    // All 4 plain-language takeaways
    expect(screen.getByText(payload.takeaways.scoreOverTime)).toBeTruthy();
    expect(screen.getByText(payload.takeaways.valueQuadrant)).toBeTruthy();
    expect(screen.getByText(payload.takeaways.taskTypeHeatmap)).toBeTruthy();
    expect(screen.getByText(payload.takeaways.cashHiding)).toBeTruthy();

    // Missing heatmap cells render honestly as "no data"
    expect(screen.getAllByText("no data")).toHaveLength(8);

    // Receipt links exist for verified dots & baseline
    const receiptLinks = document.querySelectorAll(
      'a[href*="/api/v1/receipts/verify?receiptId="]'
    );
    expect(receiptLinks.length).toBeGreaterThanOrEqual(6);

    // Agent JSON endpoint link present
    const jsonLink = screen.getByRole("link", { name: /GET \/api\/v1\/benchmark\/charts/i });
    expect(jsonLink.getAttribute("href")).toBe("/api/v1/benchmark/charts");
  });

  it("renders empty verified-run state honestly without synthetic points", () => {
    const payload = buildSampleChartsPayload();
    payload.scoreOverTime = [];
    payload.counts.verifiedRuns = 0;
    payload.takeaways.scoreOverTime = "No external verified runs recorded yet.";

    render(<ValueBenchCharts data={payload} loading={false} error={null} />);

    expect(
      screen.getByText(/0 verified runs recorded yet — reference eras & baseline shown/i)
    ).toBeTruthy();
  });
});
