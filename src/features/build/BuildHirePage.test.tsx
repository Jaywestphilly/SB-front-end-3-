import fs from "fs";
import path from "path";
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  BuildHirePage,
  BOOK_A_CALL_MAILTO,
  BUILD_CONTACT_EMAIL,
  BUILD_PAGE_TITLE,
  buildInquiryMailto,
} from "./BuildHirePage";
import { Footer } from "../../components/Footer";
import { Header } from "../../components/Header";
import { TopNavbar } from "../../components/TopNavbar";
import { BottomNav } from "../../components/BottomNav";
import {
  ROUTE_MAP,
  TAB_TITLES,
  TAB_TO_ROUTE,
  pushAppRoute,
} from "../../app/router";
import {
  CANONICAL_ORIGIN,
  renderPublicPageHtml,
  resolveSeoRoute,
} from "../../../server/seoRoutes";

function parseMailto(url: string): {
  recipient: string;
  rawQuery: string;
  subject: string;
  body: string;
} {
  expect(url.startsWith("mailto:")).toBe(true);
  const withoutScheme = url.slice("mailto:".length);
  const qIndex = withoutScheme.indexOf("?");
  expect(qIndex).toBeGreaterThan(0);
  const recipient = withoutScheme.slice(0, qIndex);
  const rawQuery = withoutScheme.slice(qIndex + 1);
  const pairs = Object.fromEntries(
    rawQuery.split("&").map((part) => {
      const eq = part.indexOf("=");
      return [part.slice(0, eq), decodeURIComponent(part.slice(eq + 1))];
    })
  );
  return {
    recipient,
    rawQuery,
    subject: pairs.subject ?? "",
    body: pairs.body ?? "",
  };
}

describe("/build — Hire Stock Bloc to build it.", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState({}, "", "/build");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("wires /build in client router, cold-load SSR HTML as indexable with exact title, and once in sitemap.xml", () => {
    expect(ROUTE_MAP["/build"]).toBe("build_hire");
    expect(TAB_TO_ROUTE.build_hire).toBe("/build");
    expect(TAB_TITLES.build_hire).toBe(BUILD_PAGE_TITLE);

    pushAppRoute("build_hire");
    expect(document.title).toBe("Hire Stock Bloc to build it.");
    expect(window.location.pathname).toBe("/build");

    const resolved = resolveSeoRoute("/build");
    expect(resolved.isNotFound).toBe(false);
    expect(resolved.spec.inSitemap).toBe(true);
    expect(resolved.spec.indexable).toBe(true);

    const template =
      '<!doctype html><html><head><title>x</title></head><body><div id="root"></div></body></html>';
    const rendered = renderPublicPageHtml(template, "/build");
    expect(rendered.notFound).toBe(false);
    expect(rendered.noindex).toBe(false);
    expect(rendered.canonicalUrl).toBe(`${CANONICAL_ORIGIN}/build`);
    expect(rendered.html).toContain("<title>Hire Stock Bloc to build it.</title>");
    expect(rendered.html).toContain(`<link rel="canonical" href="${CANONICAL_ORIGIN}/build" />`);
    expect(rendered.html).not.toContain("noindex");
    expect(rendered.html).toContain("I build AI tools for local businesses.");

    const sitemapXml = fs.readFileSync(
      path.resolve(process.cwd(), "public/sitemap.xml"),
      "utf-8"
    );
    const buildLocMatches = sitemapXml.match(
      /<loc>https:\/\/stockbloc\.ai\.studio\/build<\/loc>/g
    );
    expect(buildLocMatches).toHaveLength(1);
  });

  it("renders exact headline, subline, 3 What I have built cards (existing live routes, simulation/benchmark wording), and 3 What I can build items without forbidden claims", () => {
    const onSelectTab = vi.fn();
    render(<BuildHirePage onSelectTab={onSelectTab} />);

    const page = screen.getByTestId("build-hire-page");
    expect(page.textContent).toContain("Hire Stock Bloc to build it.");
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "I build AI tools for local businesses.",
      })
    ).toBeInTheDocument();
    expect(page.textContent).toContain(
      "Websites, AI assistants, and lead tools, built fast by Jay, the builder behind Stock Bloc."
    );

    // 3 "What I have built" cards linking to existing live pages
    const verdictCard = screen.getByTestId("build-work-card-ticker-verdict");
    const arenaCard = screen.getByTestId("build-work-card-the-arena");
    const benchCard = screen.getByTestId("build-work-card-value-bench");

    expect(verdictCard).toHaveAttribute("href", "/developers");
    expect(arenaCard).toHaveAttribute("href", "/the-arena");
    expect(benchCard).toHaveAttribute("href", "/benchmark");

    // Plain descriptions noting simulation / benchmark (not real money)
    expect(arenaCard.textContent?.toLowerCase()).toContain("simulation");
    expect(arenaCard.textContent?.toLowerCase()).toContain("not real money");
    expect(benchCard.textContent?.toLowerCase()).toContain("benchmark");
    expect(benchCard.textContent?.toLowerCase()).toContain("not real-money");

    // Clicking cards invokes existing tab navigation
    fireEvent.click(verdictCard);
    fireEvent.click(arenaCard);
    fireEvent.click(benchCard);
    expect(onSelectTab).toHaveBeenNthCalledWith(1, "developers");
    expect(onSelectTab).toHaveBeenNthCalledWith(2, "the_arena");
    expect(onSelectTab).toHaveBeenNthCalledWith(3, "benchmark");

    // Exact 3 "What I can build for you" items
    const offerings = screen.getByTestId("build-offerings-list");
    const items = offerings.querySelectorAll("li");
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toBe("A modern website");
    expect(items[1].textContent).toBe(
      "An AI assistant that answers customer questions"
    );
    expect(items[2].textContent).toBe(
      "A lead capture form that emails you new leads"
    );

    // Honesty guardrails: no claims of team, clients, testimonials, pricing, turnaround, or SMS/texting
    const fullText = page.textContent || "";
    expect(fullText).not.toMatch(/our team|testimonial|turnaround|\$\d|texting|\bsms\b|calendly/i);
  });

  it("renders 'Hire us' link in Footer ONLY (not in Header, TopNavbar, or BottomNav)", () => {
    const onSelectTab = vi.fn();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          market: { status: "fresh", stale: false, data_age_seconds: 10 },
          sec: { status: "fresh", stale: false, data_age_seconds: 30 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(
      <>
        <Header
          onOpenSearch={vi.fn()}
          onOpenAiAssistant={vi.fn()}
          onOpenLinktree={vi.fn()}
          onOpenShare={vi.fn()}
          onOpenAuth={vi.fn()}
          onSelectTab={onSelectTab}
        />
        <TopNavbar activeTab="what_changed" onSelectTab={onSelectTab} />
        <BottomNav activeTab="what_changed" onSelectTab={onSelectTab} />
        <Footer
          onSelectTab={onSelectTab}
          onOpenLinktree={vi.fn()}
          onOpenDataStatus={vi.fn()}
        />
      </>
    );

    // Footer contains "Hire us" linking to /build
    const hireLinks = screen.getAllByRole("link", { name: /^Hire us$/i });
    expect(hireLinks).toHaveLength(1);
    const footerLink = screen.getByTestId("footer-hire-us-link");
    expect(footerLink).toHaveAttribute("href", "/build");
    expect(footerLink.closest("footer")).not.toBeNull();
    expect(footerLink.closest("header")).toBeNull();
    expect(footerLink.closest("nav")).toBeNull();

    // Clicking Footer "Hire us" selects build_hire tab
    fireEvent.click(footerLink);
    expect(onSelectTab).toHaveBeenCalledWith("build_hire");

    // Verify Header, TopNavbar, and BottomNav do not contain any /build links
    const buildLinks = document.querySelectorAll('a[href="/build"]');
    expect(buildLinks).toHaveLength(1);
    expect(buildLinks[0]).toBe(footerLink);
  });

  it("encodes form submission into mailto:Thestockbloc@gmail.com with business-or-name subject, all fields in body, and zero backend/storage calls", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const onOpenMailto = vi.fn();

    render(<BuildHirePage onOpenMailto={onOpenMailto} />);

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Sam Rivera" },
    });
    fireEvent.change(screen.getByLabelText("Business"), {
      target: { value: "Rivera Plumbing & Heating" },
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "sam+leads@riveraplumbing.example" },
    });
    fireEvent.change(screen.getByLabelText("Phone"), {
      target: { value: "(215) 555-0199" },
    });
    fireEvent.change(screen.getByLabelText("What do you need?"), {
      target: {
        value: "Need a modern site + FAQ assistant? Also a lead form & quote intake (100% mobile).",
      },
    });

    fireEvent.click(screen.getByTestId("build-inquiry-submit-btn"));

    expect(onOpenMailto).toHaveBeenCalledTimes(1);
    const launchedUrl = onOpenMailto.mock.calls[0][0] as string;
    const parsed = parseMailto(launchedUrl);

    expect(parsed.recipient).toBe(BUILD_CONTACT_EMAIL);
    expect(parsed.subject).toBe("Build inquiry from Rivera Plumbing & Heating");
    // Ensure spaces are percent-encoded (%20) rather than "+" and "&" is encoded
    expect(parsed.rawQuery).toContain("Build%20inquiry%20from%20Rivera%20Plumbing%20%26%20Heating");
    expect(parsed.rawQuery).not.toContain("Build+inquiry");
    expect(parsed.body).toContain("Name: Sam Rivera");
    expect(parsed.body).toContain("Business: Rivera Plumbing & Heating");
    expect(parsed.body).toContain("Email: sam+leads@riveraplumbing.example");
    expect(parsed.body).toContain("Phone: (215) 555-0199");
    expect(parsed.body).toContain("What do you need?");
    expect(parsed.body).toContain(
      "Need a modern site + FAQ assistant? Also a lead form & quote intake (100% mobile)."
    );

    // Fallback link appears with identical encoded URL
    const fallback = screen.getByTestId("build-inquiry-mailto-fallback");
    expect(fallback.querySelector("a")).toHaveAttribute("href", launchedUrl);

    // No backend, no database, no tracking, no localStorage/sessionStorage writes
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);

    // When business is empty, subject falls back to visitor name
    const nameOnlyMailto = parseMailto(
      buildInquiryMailto({
        name: "Alex Chen",
        business: "   ",
        email: "alex@example.com",
        phone: "555-0100",
        need: "Lead form",
      })
    );
    expect(nameOnlyMailto.subject).toBe("Build inquiry from Alex Chen");
  });

  it("renders a single Book a call mailto button addressed to Thestockbloc@gmail.com with expected subject and body", () => {
    render(<BuildHirePage />);

    const bookCallLinks = screen.getAllByRole("link", { name: /Book a call/i });
    expect(bookCallLinks).toHaveLength(1);

    const href = screen.getByTestId("build-book-call-btn").getAttribute("href") || "";
    expect(href).toBe(BOOK_A_CALL_MAILTO);

    const parsed = parseMailto(href);
    expect(parsed.recipient).toBe("Thestockbloc@gmail.com");
    expect(parsed.subject).toBe("Book a call about building for my business");
    expect(parsed.rawQuery).toContain(
      "subject=Book%20a%20call%20about%20building%20for%20my%20business"
    );
    expect(parsed.body.toLowerCase()).toContain("name");
    expect(parsed.body.toLowerCase()).toContain("business");
    expect(parsed.body.toLowerCase()).toContain("phone");
    expect(parsed.body.toLowerCase()).toContain("best time");
  });
});
