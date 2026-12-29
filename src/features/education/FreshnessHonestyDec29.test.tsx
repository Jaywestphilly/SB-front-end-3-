import React from "react";
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { EducationHub } from "./EducationHub";
import { PlaybooksHub } from "./PlaybooksHub";
import { StrategyNotebook } from "../../components/StrategyNotebook";
import { AgentLeaderboard } from "../../components/AgentLeaderboard";
import { AgentDiscoveryGuide } from "../../components/AgentDiscoveryGuide";
import { SmallBusinessHub } from "../portfolio/SmallBusinessHub";
import { StripeFintechSuite } from "../portfolio/StripeFintechSuite";
import { CreditBuildingHub } from "../portfolio/CreditBuildingHub";
import { RoboticsAndSelfDrivingSuite } from "../research/RoboticsAndSelfDrivingSuite";
import { RobotaxiVsHousingBreakdown } from "../research/RobotaxiVsHousingBreakdown";
import { YouTubeHub } from "../intelligence/YouTubeHub";
import { ProductStorePricing, AGENT_X402_PRICING_CATALOG } from "../../components/ProductStorePricing";
import { HousingAffordabilityMortgageEngine } from "../realestate/HousingAffordabilityMortgageEngine";
import { DataCenterCapRateArbitrage } from "../realestate/DataCenterCapRateArbitrage";

describe("Dec 29 Education, Credit, AI Tools, YouTube, Pricing & Real Estate Freshness & Honesty", () => {
  beforeAll(() => {
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = vi.fn();
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("1. /education lists Value Bench as 28 held-out tasks, never 64", () => {
    const { container } = render(<EducationHub onSelectTab={vi.fn()} />);
    expect(container.textContent).toContain("28 Held-Out Real-Market Tasks");
    expect(container.textContent).not.toContain("64 Anonymized Real-Market Tasks");
  });

  it("2. /education/playbooks removes fake star/fork counts, stale model agent names, live track record claim, and raw PAYMENT-REQUIRED token, and labels empty leaderboard honestly", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ leaderboard: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const { container: notebookContainer } = render(<StrategyNotebook />);
    expect(notebookContainer.textContent).not.toContain("Agent Forks");
    expect(notebookContainer.textContent).not.toContain("Gemini-2.0");
    expect(notebookContainer.textContent).not.toContain("DeepSeek-R1");
    expect(notebookContainer.textContent).not.toContain("Claude-3.5");
    expect(notebookContainer.textContent).toContain("Example-13F-Momentum-Agent");
    expect(notebookContainer.textContent).toContain("Example-FCRA-Audit-Agent");
    expect(notebookContainer.textContent).toContain("Example-Property-Underwriting-Agent");
    expect(notebookContainer.querySelector('[data-testid^="star-strategy-"]')).toBeNull();

    const { container: lbContainer } = render(<AgentLeaderboard />);
    expect(lbContainer.textContent).not.toContain("Live Agent Track Records");
    expect(await screen.findByText(/leaderboard is currently empty/i)).toBeInTheDocument();

    const { container: guideContainer } = render(<AgentDiscoveryGuide />);
    expect(guideContainer.textContent).not.toContain("eyJhbW91bnQi");
    expect(guideContainer.textContent).toContain("base64-encoded JSON header");

    const { container: hubContainer } = render(<PlaybooksHub />);
    expect(hubContainer.textContent).not.toContain("DeepSeek-R1");
  });

  it("3. /education/small-business reflects August 2026 FinCEN BOI domestic exemption, Stripe $159B Feb 2026 tender, and grant official-page check notes", () => {
    const { container: sbContainer } = render(<SmallBusinessHub />);
    expect(sbContainer.textContent).toContain("August 2026 final rule");
    expect(sbContainer.textContent).toMatch(/U\.S\.-formed companies.*exempt from FinCEN BOI reporting/i);
    expect(sbContainer.textContent).toMatch(/Only certain foreign companies/i);
    expect(sbContainer.textContent).not.toContain("Mandatory FinCEN BOI");

    // Switch to Grants tab
    fireEvent.click(screen.getByText(/Grants & Funding Directory/i));
    expect(sbContainer.textContent).toContain("Check official program pages");
    expect(sbContainer.textContent).not.toContain("Annual Spring Application Window");
    expect(sbContainer.textContent).not.toContain("End of Every Month");

    const { container: stripeContainer } = render(<StripeFintechSuite />);
    expect(stripeContainer.textContent).toContain("$159B");
    expect(stripeContainer.textContent).toContain("February 2026");
    expect(stripeContainer.textContent).not.toContain("$85B Secondary Valuation");
  });

  it("4. /credit-hub states no federal medical debt ban (CFPB rule vacated July 2025), lists voluntary bureau policies, and stamps as-of date on card offers", () => {
    const { container } = render(<CreditBuildingHub />);

    // Open Cards tab
    fireEvent.click(screen.getByText(/Top Credit Cards/i));
    expect(container.textContent).toContain("Card offers as of December 29, 2026");
    expect(container.textContent).toContain("Offer terms as of Dec 29, 2026");

    // Open Dispute & Repair tab
    fireEvent.click(screen.getByText(/Dispute & Repair/i));
    expect(container.textContent).toContain("No federal medical debt credit-reporting ban");
    expect(container.textContent).toContain("vacated in July 2025");
    expect(container.textContent).toContain("voluntarily remove paid medical collections");
    expect(container.textContent).toContain("under $500");
    expect(container.textContent).toContain("wait one year");
    expect(container.textContent).not.toContain("are banned from appearing on credit reports");
  });

  it("5. /research/ai-revolution/tools updates Cybercab to $29,990 + $299/month, invite-only, first private delivery Dec 23 2026, personal use only without stale $25k/$30,000 labels", () => {
    const { container: roboticsContainer } = render(<RoboticsAndSelfDrivingSuite />);
    expect(roboticsContainer.textContent).toContain("$29,990");
    expect(roboticsContainer.textContent).toContain("$299/month");
    expect(roboticsContainer.textContent).toMatch(/invite-only/i);
    expect(roboticsContainer.textContent).toContain("Dec 23, 2026");
    expect(roboticsContainer.textContent).toMatch(/personal use only/i);
    expect(roboticsContainer.textContent).not.toContain("$25k (Cybercab)");
    expect(roboticsContainer.textContent).not.toContain("Sub-$30,000 build cost");

    const { container: housingContainer } = render(<RobotaxiVsHousingBreakdown />);
    expect(housingContainer.textContent).toContain("$29,990");
    expect(housingContainer.textContent).toContain("$299/month");
    expect(housingContainer.textContent).toContain("December 23, 2026");
    expect(housingContainer.textContent).toMatch(/personal use only/i);
    expect(housingContainer.textContent).not.toContain("$30,000 target purchase price");
  });

  it("6. /education/youtube Last updated matches newest curated video date (August 10, 2026)", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ videos: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<YouTubeHub />);
    expect(screen.getByTestId("youtube-last-updated")).toHaveTextContent(
      "Last updated: August 10, 2026",
    );
  });

  it("7. /pricing lists all 15 exact /.well-known/x402 agent pay-per-call prices with zero invented book prices", () => {
    const { container } = render(<ProductStorePricing />);
    const table = screen.getByTestId("pricing-x402-table");

    const requiredPrices: Array<[string, string]> = [
      ["GET /api/v1/intelligence/verdict", "$0.02"],
      ["GET /api/v1/intelligence/filing-ping", "$0.005"],
      ["GET /api/v1/market/quote-fresh", "$0.005"],
      ["GET /api/v1/market/quote", "$0.01"],
      ["GET /api/v1/intelligence/changes", "$0.01"],
      ["POST /api/v1/receipts/attest", "$0.01"],
      ["GET /api/v1/intelligence/sb-score", "$0.05"],
      ["POST /api/v1/sec/analyst", "$0.05"],
      ["GET /api/v1/signals/8k", "$0.05"],
      ["POST /api/v1/intelligence/watch", "$0.05"],
      ["GET /api/v1/intelligence/earnings-pack", "$0.35"],
      ["GET /api/v1/data/sec", "$0.10"],
      ["GET /api/v1/data/insider", "$0.02"],
      ["GET /api/v1/data/congress", "$0.02"],
      ["GET /api/v1/signals/daily-triggers", "Free"],
    ];

    expect(AGENT_X402_PRICING_CATALOG).toHaveLength(15);
    for (const [route, price] of requiredPrices) {
      const row = Array.from(table.querySelectorAll("tbody tr")).find(
        (tr) => tr.querySelectorAll("td")[1]?.textContent?.trim() === route,
      );
      expect(row, `Missing pricing row for ${route}`).toBeTruthy();
      expect(row!.querySelectorAll("td")[2]?.textContent?.trim()).toBe(price);
    }

    // No invented book prices (e.g. $19, $29, $49, $99)
    expect(container.textContent).not.toMatch(/\$19|\$29|\$49|\$99/);
  });

  it("8. /real-estate includes explicit as-of dates and sources for mortgage and cap rate benchmarks", () => {
    const { container: mortgageContainer } = render(<HousingAffordabilityMortgageEngine />);
    expect(mortgageContainer.textContent).toContain("FHFA National Mortgage Database (NMDB), as of Q1 2026");
    expect(mortgageContainer.textContent).toContain("Reference snapshot as of August 2026");
    expect(mortgageContainer.textContent).toContain("Freddie Mac PMMS");
    expect(mortgageContainer.textContent).not.toContain("Live FHFA & Freddie Mac PMMS");

    const { container: capRateContainer } = render(<DataCenterCapRateArbitrage />);
    expect(capRateContainer.textContent).toContain("as of Q2 2026");
    expect(capRateContainer.textContent).toContain("CBRE Data Center Solutions");
    expect(capRateContainer.textContent).toContain("MSCI Real Assets");
    expect(capRateContainer.textContent).not.toContain("Live SEC & CBRE Tracked");
  });
});
