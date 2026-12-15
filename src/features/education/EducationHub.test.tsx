import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { EducationHub } from "./EducationHub";
import { AiBasicsHub, AI_TOOL_CATEGORIES, STARTER_PROMPTS } from "./AiBasicsHub";
import { AiGlossaryHub, AI_GLOSSARY_TERMS } from "./AiGlossaryHub";
import { MitCoursesHub } from "./MitCoursesHub";
import { ROUTE_MAP, TAB_TO_ROUTE } from "../../app/router";

describe("Stock Bloc Education hub, AI Basics, AI Glossary, and University Lectures", () => {
  it("routes /education directly to the Education hub without redirecting to mit_courses", () => {
    expect(ROUTE_MAP["/education"]).toBe("education");
    expect(TAB_TO_ROUTE.education).toBe("/education");
    expect(ROUTE_MAP["/education/ai-basics"]).toBe("ai_basics");
    expect(TAB_TO_ROUTE.ai_basics).toBe("/education/ai-basics");
    expect(ROUTE_MAP["/education/ai-glossary"]).toBe("ai_glossary");
    expect(TAB_TO_ROUTE.ai_glossary).toBe("/education/ai-glossary");
    expect(ROUTE_MAP["/education/mit-courses"]).toBe("mit_courses");
    expect(TAB_TO_ROUTE.mit_courses).toBe("/education/mit-courses");
  });

  it("renders /education hub with H1, visible Last updated dates, and real anchor links to all 8 tracks", () => {
    const onSelectTab = vi.fn();
    render(<EducationHub onSelectTab={onSelectTab} />);

    expect(screen.getByRole("heading", { level: 1, name: /stock bloc education/i })).toBeInTheDocument();
    expect(screen.getAllByText(/last updated:/i).length).toBeGreaterThanOrEqual(8);

    const expectedPaths = [
      "/education/ai-basics",
      "/education/ai-glossary",
      "/education/terminal-guide",
      "/education/investopedia",
      "/education/small-business",
      "/education/playbooks",
      "/education/youtube",
      "/education/mit-courses",
    ];

    const links = screen.getAllByRole("link");
    const hrefs = links.map((a) => a.getAttribute("href"));
    for (const path of expectedPaths) {
      expect(hrefs, `Missing track anchor for ${path}`).toContain(path);
    }

    const aiBasicsLink = links.find((a) => a.getAttribute("href") === "/education/ai-basics")!;
    fireEvent.click(aiBasicsLink);
    expect(onSelectTab).toHaveBeenCalledWith("ai_basics");
  });

  it("renders Start Here: AI Basics with all 5 lessons, 6 tool categories, 3 starter prompts, real Stock Bloc prices, and 10-minute exercises", () => {
    render(<AiBasicsHub onSelectTab={vi.fn()} />);

    expect(screen.getByRole("heading", { level: 1, name: /start here: ai basics/i })).toBeInTheDocument();
    expect(screen.getByText(/last updated:/i)).toBeInTheDocument();

    // All 5 lessons present as H2 headings
    expect(screen.getByRole("heading", { level: 2, name: /what ai actually is, and what it is not/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /the tools that matter/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /prompting basics/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /agents explained/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /safety and money/i })).toBeInTheDocument();

    // Every lesson ends with an under-10-minute try-this callout
    expect(screen.getAllByText(/try this in under 10 minutes/i)).toHaveLength(5);

    // All 6 tool categories and 3 copyable starter prompts
    expect(AI_TOOL_CATEGORIES).toHaveLength(6);
    expect(STARTER_PROMPTS).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: /copy prompt/i })).toHaveLength(3);

    // Worked example uses Stock Bloc's exact 10-row pay-per-call catalog (including free SEC Daily Triggers)
    const expectedCatalog: Array<[string, string, string]> = [
      ["Market Quote", "GET /api/v1/market/quote", "$0.01"],
      ["Per-Ticker Change Detector", "GET /api/v1/intelligence/changes", "$0.01"],
      ["SB Score", "GET /api/v1/intelligence/sb-score", "$0.05"],
      ["SEC Analyst", "POST /api/v1/sec/analyst", "$0.05"],
      ["Earnings Prep Pack", "GET /api/v1/intelligence/earnings-pack", "$0.35"],
      ["SEC Form 8-K Event Monitor", "GET /api/v1/signals/8k", "$0.05"],
      ["Smart Money Institutional 13F Holdings", "GET /api/v1/data/sec", "$0.10"],
      ["Smart Money SEC Form 4 Insider Trades", "GET /api/v1/data/insider", "$0.02"],
      ["Smart Money Congressional PTR Trades", "GET /api/v1/data/congress", "$0.02"],
      ["SEC Daily Triggers", "GET /api/v1/signals/daily-triggers", "Free"],
    ];

    for (const [product, route, price] of expectedCatalog) {
      expect(screen.getAllByText(product).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(route).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(price).length).toBeGreaterThanOrEqual(1);
    }

    // Invented names and prices must never appear
    for (const forbidden of [
      "Stock Lookup",
      "Market Overview",
      "SEC Filings",
      "AI Analyst",
      "Options Chain",
      "$0.03",
      "$0.25",
    ]) {
      expect(screen.queryByText(forbidden)).not.toBeInTheDocument();
    }
  });

  it("renders AI Glossary with >= 40 terms including all 20 required beginner terms and working search", () => {
    expect(AI_GLOSSARY_TERMS.length).toBeGreaterThanOrEqual(40);

    const requiredTerms = [
      "model",
      "llm",
      "token",
      "context window",
      "prompt",
      "agent",
      "mcp",
      "api",
      "x402",
      "hallucination",
      "fine-tuning",
      "rag",
      "embedding",
      "inference",
      "open source",
      "weights",
      "benchmark",
      "multimodal",
      "reasoning model",
      "tool calling",
    ];

    const termSet = new Set(AI_GLOSSARY_TERMS.map((t) => t.term.toLowerCase()));
    for (const req of requiredTerms) {
      expect(termSet.has(req), `Missing required glossary term: ${req}`).toBe(true);
    }

    render(<AiGlossaryHub onSelectTab={vi.fn()} />);

    expect(screen.getByRole("heading", { level: 1, name: /ai glossary/i })).toBeInTheDocument();
    expect(screen.getByText(/last updated:/i)).toBeInTheDocument();

    const searchInput = screen.getByRole("searchbox", { name: /search ai glossary/i });
    fireEvent.change(searchInput, { target: { value: "x402" } });

    expect(screen.getByText("x402")).toBeInTheDocument();
    expect(screen.getByText(/showing 1 of/i)).toBeInTheDocument();
  });

  it("renders University Lectures with zero empty filters and honest institution attribution", () => {
    render(<MitCoursesHub onSelectTab={vi.fn()} />);

    expect(screen.getByRole("heading", { level: 1, name: /university lectures/i })).toBeInTheDocument();
    expect(screen.getByText(/last updated:/i)).toBeInTheDocument();

    // Every institution named in the subtitle actually appears in course cards
    expect(screen.getAllByText("MIT OpenCourseWare").length).toBeGreaterThan(0);
    expect(screen.getAllByText("YaleCourses").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Stanford Online").length).toBeGreaterThan(0);

    // Clicking EVERY subject filter button must show at least 1 real lecture link
    const filterGroup = screen.getByRole("group", { name: /filter university lectures by subject/i });
    const filterButtons = Array.from(filterGroup.querySelectorAll("button"));
    expect(filterButtons.length).toBeGreaterThanOrEqual(4); // All + CS & AI + Finance & Econ + Math

    for (const btn of filterButtons) {
      fireEvent.click(btn);
      const externalCourseLinks = screen
        .getAllByRole("link")
        .filter((a) => a.getAttribute("target") === "_blank");
      expect(
        externalCourseLinks.length,
        `Filter "${btn.textContent}" rendered zero courses`
      ).toBeGreaterThan(0);
    }
  });
});
