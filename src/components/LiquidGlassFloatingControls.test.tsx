// @vitest-environment jsdom
import React from "react";
import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BottomNav } from "./BottomNav";
import { Header } from "./Header";

const REPO_ROOT = process.cwd();

describe("Liquid Glass material, floating pill controls, accessibility & 390px contract", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders floating glass pill fixed bottom-center on mobile and bottom-right on desktop with safe-area inset and >=44px touch targets", () => {
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 390,
    });

    render(<BottomNav activeTab="what_changed" onSelectTab={vi.fn()} />);

    const nav = screen.getByTestId("floating-glass-pill-nav");
    expect(nav.className).toContain("fixed");
    expect(nav.className).toContain("bottom-[max(0.75rem,env(safe-area-inset-bottom,0.75rem))]");
    expect(nav.className).toContain("left-1/2");
    expect(nav.className).toContain("-translate-x-1/2");
    // Desktop bottom-right positioning (visible on desktop, never hidden with md:hidden)
    expect(nav.className).not.toContain("md:hidden");
    expect(nav.className).toContain("md:left-auto");
    expect(nav.className).toContain("md:translate-x-0");
    expect(nav.className).toContain("md:right-6");
    expect(nav.className).toContain("md:bottom-[max(1.25rem,env(safe-area-inset-bottom,1.25rem))]");

    // 390px fit: calc(100%-24px) gives 366px pill -> 5 equal columns with 4px gap/padding -> >=68px per item
    expect(nav.className).toContain("w-[calc(100%-24px)]");

    const pillContainer = nav.querySelector(".sb-liquid-glass-pill");
    expect(pillContainer).not.toBeNull();
    expect(pillContainer!.className).toContain("grid-cols-5");
    expect(pillContainer!.className).toContain("gap-1");
    expect(pillContainer!.className).toContain("p-1");

    // Primary actions & routes unchanged, all >= 44px touch targets with non-clipping labels
    const items = nav.querySelectorAll(".sb-pill-item");
    expect(items.length).toBe(5);
    items.forEach((el) => {
      expect(el.className).toContain("min-h-[48px]");
      expect(el.className).toContain("md:min-h-[44px]");
      expect(el.className).toContain("min-w-[44px]");
    });

    expect(screen.getByRole("link", { name: /^changed$/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /^shop$/i })).toHaveAttribute(
      "href",
      "https://thestockbloc.myshopify.com/collections/all"
    );
    expect(screen.getByRole("button", { name: /^markets$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^devs$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^more$/i })).toBeInTheDocument();

    // Opening sheet renders Liquid Glass modal with 44px close button
    fireEvent.click(screen.getByRole("button", { name: /^markets$/i }));
    const dialog = screen.getByRole("dialog", { name: /markets/i });
    expect(dialog.querySelector(".sb-liquid-glass-modal")).not.toBeNull();
    const closeBtn = screen.getByRole("button", { name: /close markets/i });
    expect(closeBtn.className).toContain("min-w-[44px]");
    expect(closeBtn.className).toContain("min-h-[44px]");
  });

  it("enforces >=44px mobile header touch targets while preserving sticky liquid-glass-header", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ market: { status: "fresh", stale: false } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(
      <Header
        onOpenSearch={vi.fn()}
        onOpenAiAssistant={vi.fn()}
        onOpenLinktree={vi.fn()}
        onOpenShare={vi.fn()}
        onOpenAuth={vi.fn()}
      />
    );

    const searchBtn = screen.getByRole("button", { name: /^search tickers$/i });
    const menuBtn = screen.getByRole("button", { name: /open navigation menu/i });
    expect(searchBtn.className).toContain("min-w-[44px]");
    expect(searchBtn.className).toContain("min-h-[44px]");
    expect(menuBtn.className).toContain("min-w-[44px]");
    expect(menuBtn.className).toContain("min-h-[44px]");

    fireEvent.click(menuBtn);
    const headerEl = searchBtn.closest("header");
    expect(headerEl?.className).toContain("liquid-glass-header");
    expect(headerEl?.querySelector(".sb-liquid-glass-modal")).not.toBeNull();
  });

  it("defines Liquid Glass material tokens, 4px Fluent spacing, backdrop-filter fallback, reduced-transparency, and reduced-motion while keeping Credit Hub cut-corner cards intact", () => {
    const css = fs.readFileSync(
      path.join(REPO_ROOT, "src", "styles", "design-tokens.css"),
      "utf8"
    );

    // 4px base scale & 44px touch minimum
    expect(css).toContain("--sb-space-1: 4px;");
    expect(css).toContain("--sb-space-2: 8px;");
    expect(css).toContain("--sb-space-3: 12px;");
    expect(css).toContain("--sb-space-4: 16px;");
    expect(css).toContain("--sb-touch-min: 44px;");

    // Liquid Glass material: translucent dark fill, blur+saturate, specular top edge, thin light border, soft inner glow, deep shadow
    expect(css).toContain("--sb-lg-blur: blur(24px) saturate(180%);");
    expect(css).toContain("--sb-lg-specular-top:");
    expect(css).toContain("--sb-lg-inner-glow:");
    expect(css).toContain("--sb-lg-shadow-deep:");
    expect(css).toContain(".sb-liquid-glass-pill");
    expect(css).toContain(".sb-liquid-glass-modal");
    expect(css).toContain(".liquid-glass-header");

    // Solid fallback where backdrop-filter is unsupported
    expect(css).toContain("@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))");

    // Accessibility media queries: prefers-reduced-transparency & prefers-reduced-motion
    expect(css).toContain("@media (prefers-reduced-transparency: reduce)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");

    // Credit Hub cut-corner frames remain preserved for cards
    expect(css).toContain(".sb-terminal-frame,\n.sb-terminal-card");
    expect(css).toContain("clip-path: polygon(");

    // App shell & Footer clearance prevents floating pill overlap on mobile and desktop
    const appSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "app", "App.tsx"), "utf8");
    expect(appSrc).toContain("pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))]");
    expect(appSrc).toContain("md:pb-[calc(6rem+env(safe-area-inset-bottom,0px))]");

    const footerSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "components", "Footer.tsx"), "utf8");
    expect(footerSrc).toContain("pb-10 md:pb-12");

    // Modal surfaces use sb-liquid-glass-modal
    for (const relPath of [
      "src/components/CommandPalette.tsx",
      "src/components/DataStatusPanel.tsx",
      "src/components/DisclaimerModal.tsx",
      "src/components/SocialShareModal.tsx",
      "src/components/BrandLinktreeModal.tsx",
      "src/components/AuthModal.tsx",
      "src/components/MissionHubModal.tsx",
      "src/components/BrokerageAffiliateModal.tsx",
      "src/components/AiCopilotModal.tsx",
      "src/components/BloombergTerminalModal.tsx",
      "src/components/StockDetailModal/index.tsx",
      "src/components/ui/LiquidGlassSurface.tsx",
    ]) {
      const content = fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
      expect(content, `${relPath} should apply sb-liquid-glass-modal`).toContain("sb-liquid-glass-modal");
    }
  });
});
