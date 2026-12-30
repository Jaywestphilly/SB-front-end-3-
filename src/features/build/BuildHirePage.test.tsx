import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import fs from "fs";
import path from "path";
import {
  BuildHirePage,
  BUILD_CONTACT_EMAIL,
  BUILD_PAGE_TITLE,
  BOOK_A_CALL_MAILTO,
  buildInquiryMailto,
} from "./BuildHirePage";
import { Footer } from "../../components/Footer";
import { resolveSeoRoute, generateSitemapXml, CANONICAL_ORIGIN } from "../../../server/seoRoutes";

describe("BuildHirePage (/build) — footer-only hire page contract", () => {
  it("renders headline, mailto Book a call button, work links (/developers, /the-arena, /benchmark), and avoids team/client/testimonial/pricing claims", () => {
    const onSelectTab = vi.fn();
    render(<BuildHirePage onSelectTab={onSelectTab} />);

    expect(screen.getByText(BUILD_PAGE_TITLE)).toBeTruthy();
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /I build AI tools for local businesses\./i,
      })
    ).toBeTruthy();

    const bookBtn = screen.getByTestId("build-book-call-btn") as HTMLAnchorElement;
    expect(bookBtn.getAttribute("href")).toBe(BOOK_A_CALL_MAILTO);
    expect(bookBtn.getAttribute("href")).toContain(`mailto:${BUILD_CONTACT_EMAIL}`);

    const verdictCard = screen.getByTestId("build-work-card-ticker-verdict");
    const arenaCard = screen.getByTestId("build-work-card-the-arena");
    const benchCard = screen.getByTestId("build-work-card-value-bench");

    expect(verdictCard.getAttribute("href")).toBe("/developers");
    expect(arenaCard.getAttribute("href")).toBe("/the-arena");
    expect(benchCard.getAttribute("href")).toBe("/benchmark");

    fireEvent.click(arenaCard);
    expect(onSelectTab).toHaveBeenCalledWith("the_arena");
    fireEvent.click(benchCard);
    expect(onSelectTab).toHaveBeenCalledWith("benchmark");

    const textContent = screen.getByTestId("build-hire-page").textContent || "";
    expect(textContent).not.toMatch(/\b(our team|clients|testimonial|testimonials|\$\d+)/i);
  });

  it("prepares a mailto draft to Thestockbloc@gmail.com when submitting the inquiry form", () => {
    const onOpenMailto = vi.fn();
    render(<BuildHirePage onOpenMailto={onOpenMailto} />);

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Alex" } });
    fireEvent.change(screen.getByLabelText("Business"), { target: { value: "Philly Cuts" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "alex@phillycuts.com" } });
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "215-555-0101" } });
    fireEvent.change(screen.getByLabelText("What do you need?"), {
      target: { value: "Website + AI booking assistant" },
    });

    fireEvent.submit(screen.getByTestId("build-inquiry-form"));

    const expectedHref = buildInquiryMailto({
      name: "Alex",
      business: "Philly Cuts",
      email: "alex@phillycuts.com",
      phone: "215-555-0101",
      need: "Website + AI booking assistant",
    });
    expect(expectedHref.startsWith("mailto:Thestockbloc@gmail.com?")).toBe(true);
    expect(onOpenMailto).toHaveBeenCalledWith(expectedHref);
    expect(screen.getByTestId("build-inquiry-mailto-fallback")).toBeTruthy();
  });

  it("keeps /build footer-only, indexable, and listed exactly once in sitemap", () => {
    const onSelectTab = vi.fn();
    render(
      <Footer
        onSelectTab={onSelectTab}
        onOpenLinktree={vi.fn()}
        onOpenDataStatus={vi.fn()}
      />
    );
    const hireLink = screen.getByTestId("footer-hire-us-link");
    expect(hireLink.getAttribute("href")).toBe("/build");
    fireEvent.click(hireLink);
    expect(onSelectTab).toHaveBeenCalledWith("build_hire");

    const headerSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/Header.tsx"),
      "utf-8"
    );
    const topNavSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/TopNavbar.tsx"),
      "utf-8"
    );
    const bottomNavSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/BottomNav.tsx"),
      "utf-8"
    );
    expect(headerSrc).not.toContain('"/build"');
    expect(topNavSrc).not.toContain('"/build"');
    expect(bottomNavSrc).not.toContain('"/build"');

    const resolved = resolveSeoRoute("/build");
    expect(resolved.isNotFound).toBe(false);
    expect(resolved.spec.indexable).toBe(true);
    expect(resolved.spec.inSitemap).toBe(true);

    const sitemapXml = generateSitemapXml();
    const matches = sitemapXml.match(new RegExp(`<loc>${CANONICAL_ORIGIN}/build</loc>`, "g"));
    expect(matches).toHaveLength(1);
  });
});
