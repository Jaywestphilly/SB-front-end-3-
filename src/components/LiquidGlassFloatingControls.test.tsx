// @vitest-environment jsdom
import React from "react";
import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BottomNav } from "./BottomNav";
import { Header } from "./Header";

const REPO_ROOT = process.cwd();

describe("Liquid Glass floating tile nav v2, material visibility, accessibility & 390px contract", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders 5 separate floating glass tiles with 8px gaps, per-tile color blooms, white text, >=44px targets, and active lift", () => {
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
    // Desktop bottom-right positioning
    expect(nav.className).not.toContain("md:hidden");
    expect(nav.className).toContain("md:left-auto");
    expect(nav.className).toContain("md:translate-x-0");
    expect(nav.className).toContain("md:right-6");
    expect(nav.className).toContain("md:bottom-[max(1.25rem,env(safe-area-inset-bottom,1.25rem))]");

    // 390px fit: calc(100%-24px) = 366px minus 4*8px gaps = 334px -> 66.8px per tile
    expect(nav.className).toContain("w-[calc(100%-24px)]");

    // Container behind tiles is transparent so tiles float on their own with 8px gap
    const tray = nav.querySelector(".sb-glass-tile-tray");
    expect(tray).not.toBeNull();
    expect(tray!.className).toContain("grid-cols-5");
    expect(tray!.className).toContain("gap-2");
    expect(tray!.className).toContain("overflow-visible");
    expect(nav.querySelector(".sb-liquid-glass-pill")).toBeNull();

    // 5 independent glass tiles with >=44px touch targets & readable white labels
    const tiles = nav.querySelectorAll(".sb-glass-tile");
    expect(tiles.length).toBe(5);
    tiles.forEach((el) => {
      expect(el.className).toContain("min-h-[52px]");
      expect(el.className).toContain("md:min-h-[48px]");
      expect(el.className).toContain("min-w-[44px]");
      expect(el.className).toContain("text-white");
    });

    // Exact 5 routes, labels, and color blooms
    const changed = screen.getByRole("link", { name: /^changed$/i });
    const markets = screen.getByRole("button", { name: /^markets$/i });
    const shop = screen.getByRole("link", { name: /^shop$/i });
    const devs = screen.getByRole("button", { name: /^devs$/i });
    const more = screen.getByRole("button", { name: /^more$/i });

    expect(changed).toHaveAttribute("href", "/");
    expect(changed).toHaveAttribute("data-tile-glow", "teal");
    expect(changed.className).toContain("sb-glass-tile--teal");
    expect(changed.className).toContain("sb-glass-tile--active");

    expect(markets).toHaveAttribute("data-tile-glow", "green");
    expect(markets.className).toContain("sb-glass-tile--green");
    expect(markets.className).not.toContain("sb-glass-tile--active");

    expect(shop).toHaveAttribute("href", "https://thestockbloc.myshopify.com/collections/all");
    expect(shop).toHaveAttribute("data-tile-glow", "purple");
    expect(shop.className).toContain("sb-glass-tile--purple");

    expect(devs).toHaveAttribute("data-tile-glow", "blue");
    expect(devs.className).toContain("sb-glass-tile--blue");

    expect(more).toHaveAttribute("data-tile-glow", "amber");
    expect(more.className).toContain("sb-glass-tile--amber");

    // Opening MARKETS activates the green tile and opens Liquid Glass modal sheet with 44px close button
    fireEvent.click(markets);
    expect(markets.className).toContain("sb-glass-tile--active");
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

  it("defines visible Liquid Glass tokens, 5 color blooms, lift/scale/press physics, fallback, reduced-transparency, reduced-motion, and keeps Credit Hub cut-corner cards intact", () => {
    const css = fs.readFileSync(
      path.join(REPO_ROOT, "src", "styles", "design-tokens.css"),
      "utf8"
    );

    // 4px base scale & 44px touch minimum
    expect(css).toContain("--sb-space-1: 4px;");
    expect(css).toContain("--sb-space-2: 8px;");
    expect(css).toContain("--sb-touch-min: 44px;");

    // Raised Liquid Glass visibility on black background
    expect(css).toContain("--sb-lg-blur: blur(24px) saturate(190%);");
    expect(css).toContain("--sb-lg-specular-top: rgba(255, 255, 255, 0.48);");
    expect(css).toContain("--sb-lg-specular-bright: rgba(255, 255, 255, 0.76);");

    // Transparent tray + floating rounded glass tiles + 5 internal bottom blooms
    expect(css).toContain(".sb-glass-tile-tray");
    expect(css).toContain("background: transparent;");
    expect(css).toContain(".sb-glass-tile {");
    expect(css).toContain(".sb-glass-tile--teal");
    expect(css).toContain(".sb-glass-tile--green");
    expect(css).toContain(".sb-glass-tile--purple");
    expect(css).toContain(".sb-glass-tile--blue");
    expect(css).toContain(".sb-glass-tile--amber");

    // Active & hover lift +6px / scale 1.08, press scale 0.97, 200ms ease
    expect(css).toContain("transform: translateY(-6px) scale(1.08);");
    expect(css).toContain("transform: scale(0.97);");
    expect(css).toContain("transform 200ms ease");

    // Solid fallback where backdrop-filter is unsupported
    expect(css).toContain("@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))");

    // Accessibility media queries
    expect(css).toContain("@media (prefers-reduced-transparency: reduce)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");

    // Credit Hub cut-corner frames remain preserved for cards
    expect(css).toContain(".sb-terminal-frame,\n.sb-terminal-card");
    expect(css).toContain("clip-path: polygon(");

    // Safe-area and footer clearance preserved
    const appSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "app", "App.tsx"), "utf8");
    expect(appSrc).toContain("pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))]");
    expect(appSrc).toContain("md:pb-[calc(6rem+env(safe-area-inset-bottom,0px))]");

    const footerSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "components", "Footer.tsx"), "utf8");
    expect(footerSrc).toContain("pb-10 md:pb-12");
  });
});
