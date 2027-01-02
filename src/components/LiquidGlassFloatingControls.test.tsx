// @vitest-environment jsdom
import React from "react";
import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BottomNav } from "./BottomNav";
import { Header } from "./Header";
import { TopNavbar } from "./TopNavbar";
import { DisclaimerModal } from "./DisclaimerModal";
import { Footer } from "./Footer";
import {
  initHoloGlassController,
  HOLOGLASS_HOLD_MS,
  HOLOGLASS_ACTIVATE_MS,
  HOLOGLASS_MAX_TILT_DEG,
} from "../utils/holoGlassController";

const REPO_ROOT = process.cwd();

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)" ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("Bloc HoloGlass v5 Crystal Clarity + Alien Glitch design system, controller & accessibility contract", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders 5 separate floating HoloGlass nav tiles with 8px gaps, per-action blooms, white text, >=44px targets, and HoloGlass sheet menu items", () => {
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 390,
    });

    render(<BottomNav activeTab="the_arena" onSelectTab={vi.fn()} />);

    const nav = screen.getByTestId("floating-glass-pill-nav");
    expect(nav.className).toContain("fixed");
    expect(nav.className).toContain("bottom-[calc(env(safe-area-inset-bottom,0px)+22px)]");
    expect(nav.className).toContain("left-1/2");
    expect(nav.className).toContain("-translate-x-1/2");
    expect(nav.className).not.toContain("md:hidden");
    expect(nav.className).not.toContain("md:left-auto");
    expect(nav.className).not.toContain("md:right-6");
    expect(nav.className).toContain("md:max-w-[540px]");
    expect(nav.className).toContain("md:bottom-[calc(env(safe-area-inset-bottom,0px)+20px)]");

    // 390px fit: calc(100%-24px) = 366px minus 4*8px gaps = 334px -> 66.8px per tile
    expect(nav.className).toContain("w-[calc(100%-24px)]");

    const tray = nav.querySelector(".sb-glass-tile-tray");
    expect(tray).not.toBeNull();
    expect(tray!.className).toContain("grid-cols-5");
    expect(tray!.className).toContain("gap-2");
    expect(tray!.className).toContain("overflow-visible");
    expect(nav.querySelector(".sb-liquid-glass-pill")).toBeNull();

    // All 5 tiles share .sb-hologlass-btn + .sb-glass-tile with >=44px touch targets & white labels
    const tiles = nav.querySelectorAll(".sb-glass-tile");
    expect(tiles.length).toBe(5);
    tiles.forEach((el) => {
      expect(el.className).toContain("sb-hologlass-btn");
      expect(el.className).toContain("min-h-[52px]");
      expect(el.className).toContain("md:min-h-[48px]");
      expect(el.className).toContain("min-w-[44px]");
      expect(el.className).toContain("text-white");
    });

    // Exact 5 routes, labels, and per-action colors (ARENA + WATCHLIST primary; BUILD moved inside MORE)
    const arena = screen.getByRole("link", { name: /^arena$/i });
    const watchlist = screen.getByRole("link", { name: /^watchlist$/i });
    const shop = screen.getByRole("link", { name: /^shop$/i });
    const devs = screen.getByRole("button", { name: /^devs$/i });
    const more = screen.getByRole("button", { name: /^more$/i });

    expect(arena).toHaveAttribute("href", "/the-arena");
    expect(arena).toHaveAttribute("aria-current", "page");
    expect(arena).toHaveAttribute("data-tile-glow", "teal");
    expect(arena.className).toContain("sb-hologlass-btn--teal");
    expect(arena.className).toContain("sb-glass-tile--active");

    expect(watchlist).toHaveAttribute("href", "/watchlist");
    expect(watchlist).toHaveAttribute("data-tile-glow", "green");
    expect(watchlist.className).toContain("sb-hologlass-btn--green");
    expect(watchlist.className).not.toContain("sb-glass-tile--active");

    expect(shop).toHaveAttribute("href", "https://thestockbloc.myshopify.com/collections/all");
    expect(shop).toHaveAttribute("data-tile-glow", "ice");
    expect(shop.className).toContain("sb-crystal-slab--sapphire");
    expect(shop.className).not.toContain("sb-hologlass-btn--purple");

    expect(devs).toHaveAttribute("data-tile-glow", "blue");
    expect(devs.className).toContain("sb-hologlass-btn--blue");

    expect(more).toHaveAttribute("data-tile-glow", "ice");
    expect(more.className).toContain("sb-crystal-slab--diamond");
    expect(more.className).not.toContain("sb-hologlass-btn--amber");

    // Opening MORE activates the golden topaz tile and renders teal HoloGlass sheet menu items
    fireEvent.click(more);
    expect(more.className).toContain("sb-glass-tile--active");
    const dialog = screen.getByRole("dialog", { name: /more/i });
    expect(dialog.querySelector(".sb-liquid-glass-modal")).not.toBeNull();
    const closeBtn = screen.getByRole("button", { name: /close more/i });
    expect(closeBtn.className).toContain("sb-hologlass-btn");
    expect(closeBtn.className).toContain("min-w-[44px]");
    expect(closeBtn.className).toContain("min-h-[44px]");

    const sheetLinks = dialog.querySelectorAll("a.sb-crystal-slab");
    expect(sheetLinks.length).toBeGreaterThanOrEqual(8);
    sheetLinks.forEach((link) => {
      expect(link.className).toContain("sb-x-sheet-row");
      expect(link.className).toContain("text-white");
      expect(link.querySelector("img.sb-crystal-frame-img")).not.toBeNull();
    });
  });

  it("applies shared HoloGlass classes across Header, TopNavbar, Modal, and Footer buttons with >=44px targets", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ market: { status: "fresh", stale: false } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(
      <>
        <Header
          onOpenSearch={vi.fn()}
          onOpenAiAssistant={vi.fn()}
          onOpenLinktree={vi.fn()}
          onOpenShare={vi.fn()}
          onOpenAuth={vi.fn()}
          onOpenBloombergTerminal={vi.fn()}
        />
        <TopNavbar activeTab="what_changed" onSelectTab={vi.fn()} />
        <DisclaimerModal isOpen={true} onClose={vi.fn()} />
        <Footer onSelectTab={vi.fn()} onOpenLinktree={vi.fn()} onOpenDataStatus={vi.fn()} />
      </>
    );

    // Header buttons
    const searchBtn = screen.getByRole("button", { name: /^search tickers$/i });
    const menuBtn = screen.getByRole("button", { name: /open navigation menu/i });
    expect(searchBtn.className).toContain("sb-hologlass-btn");
    expect(searchBtn.className).toContain("sb-x-gem");
    expect(searchBtn.className).toContain("sb-x-head");
    expect(menuBtn.className).toContain("sb-hologlass-btn");
    expect(menuBtn.className).toContain("sb-x-gem");
    expect(menuBtn.className).toContain("sb-x-head");

    const headerEl = searchBtn.closest("header");
    expect(headerEl?.className).toContain("liquid-glass-header");

    // TopNavbar buttons
    const whatChangedLink = screen.getByRole("link", { name: /what changed/i });
    expect(whatChangedLink.className).toContain("sb-hologlass-btn");
    expect(whatChangedLink.className).toContain("text-white");

    // Modal primary button
    const agreeBtn = screen.getByRole("button", { name: /i understand & agree/i });
    expect(agreeBtn.className).toContain("sb-hologlass-btn");
    expect(agreeBtn.className).toContain("min-h-[44px]");
    expect(agreeBtn.className).toContain("text-white");

    // Footer status button
    const statusBtn = screen.getByRole("button", { name: /inspect data feed status/i });
    expect(statusBtn.className).toContain("sb-hologlass-btn");
    expect(statusBtn.className).toContain("min-h-[44px]");
  });

  it("drives moving specular light, bounded <=8deg 3D tilt, opposite bloom/shadow, press-and-hold magnifier bubble, quick-tap zero-delay activation, and pointerout reset", () => {
    vi.useFakeTimers();
    mockReducedMotion(false);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });

    const cleanupController = initHoloGlassController(document);
    const onClick = vi.fn();

    render(
      <button type="button" onClick={onClick} className="sb-hologlass-btn sb-hologlass-btn--teal">
        <span>Test HoloGlass</span>
      </button>
    );

    const btn = screen.getByRole("button", { name: /test hologlass/i });
    vi.spyOn(btn, "getBoundingClientRect").mockReturnValue({
      left: 100,
      top: 100,
      right: 200,
      bottom: 150,
      width: 100,
      height: 50,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    });

    // 1. Pointer move to top-right corner -> tilts toward pointer (clamped <= 8deg), opposite bloom/shadow
    fireEvent.pointerMove(btn, { clientX: 200, clientY: 100, pointerType: "mouse" });
    expect(btn.style.getPropertyValue("--hg-px")).toBe("100.0%");
    expect(btn.style.getPropertyValue("--hg-py")).toBe("0.0%");
    expect(btn.style.getPropertyValue("--hg-angle")).toMatch(/deg$/);

    const rx = parseFloat(btn.style.getPropertyValue("--hg-rx"));
    const ry = parseFloat(btn.style.getPropertyValue("--hg-ry"));
    expect(Math.abs(rx)).toBeLessThanOrEqual(HOLOGLASS_MAX_TILT_DEG);
    expect(Math.abs(ry)).toBeLessThanOrEqual(HOLOGLASS_MAX_TILT_DEG);
    expect(rx).toBe(HOLOGLASS_MAX_TILT_DEG);
    expect(ry).toBe(HOLOGLASS_MAX_TILT_DEG);

    // Bloom, caustic pool & shadow shift opposite pointer (+dx -> negative bloomX, causticX & shadowX)
    expect(parseFloat(btn.style.getPropertyValue("--hg-bloom-x"))).toBeLessThan(0);
    expect(parseFloat(btn.style.getPropertyValue("--hg-caustic-x"))).toBeLessThan(0);
    expect(parseFloat(btn.style.getPropertyValue("--hg-shadow-x"))).toBeLessThan(0);

    // Crystal v4: iridescent edge angle, 3 diagonal diamond facets, and 2 edge sparkle points update dynamically
    expect(btn.style.getPropertyValue("--hg-edge-angle")).toMatch(/deg$/);
    const facetA = parseFloat(btn.style.getPropertyValue("--hg-facet-a"));
    const facetB = parseFloat(btn.style.getPropertyValue("--hg-facet-b"));
    const facetC = parseFloat(btn.style.getPropertyValue("--hg-facet-c"));
    expect(facetA).toBeGreaterThan(0);
    expect(facetB).toBeGreaterThan(facetA); // top-right pointer lights facet B brighter than top-left facet A
    expect(facetC).toBeGreaterThan(0);

    const spark1TopRight = parseFloat(btn.style.getPropertyValue("--hg-spark-1"));
    const spark2TopRight = parseFloat(btn.style.getPropertyValue("--hg-spark-2"));
    fireEvent.pointerMove(btn, { clientX: 112, clientY: 102, pointerType: "mouse" });
    expect(parseFloat(btn.style.getPropertyValue("--hg-spark-1"))).toBeGreaterThan(spark1TopRight);
    fireEvent.pointerMove(btn, { clientX: 188, clientY: 148, pointerType: "mouse" });
    expect(parseFloat(btn.style.getPropertyValue("--hg-spark-2"))).toBeGreaterThan(spark2TopRight);

    // 2. Pointer out resets all inline CSS variables cleanly (including v4 crystal vars)
    fireEvent.pointerOut(btn, { relatedTarget: document.body });
    expect(btn.style.getPropertyValue("--hg-rx")).toBe("");
    expect(btn.style.getPropertyValue("--hg-ry")).toBe("");
    expect(btn.style.getPropertyValue("--hg-px")).toBe("");
    expect(btn.style.getPropertyValue("--hg-edge-angle")).toBe("");
    expect(btn.style.getPropertyValue("--hg-facet-a")).toBe("");
    expect(btn.style.getPropertyValue("--hg-facet-b")).toBe("");
    expect(btn.style.getPropertyValue("--hg-facet-c")).toBe("");
    expect(btn.style.getPropertyValue("--hg-spark-1")).toBe("");
    expect(btn.style.getPropertyValue("--hg-spark-2")).toBe("");
    expect(btn.style.getPropertyValue("--hg-caustic-x")).toBe("");

    // 3. Press & hold >= 160ms activates magnifier bubble, release springs back cleanly
    fireEvent.pointerDown(btn, { button: 0, pointerType: "mouse" });
    expect(btn.classList.contains("sb-hg-pressed")).toBe(true);
    expect(btn.classList.contains("sb-hg-magnify")).toBe(false);

    vi.advanceTimersByTime(HOLOGLASS_HOLD_MS);
    expect(btn.classList.contains("sb-hg-magnify")).toBe(true);
    expect(btn.classList.contains("sb-hg-pressed")).toBe(false);

    fireEvent.pointerUp(window);
    expect(btn.classList.contains("sb-hg-magnify")).toBe(false);
    expect(btn.classList.contains("sb-hg-pressed")).toBe(false);

    // 4. Quick tap fires click immediately (zero added delay), never magnifies, runs one-shot activation sweep/glitch and clears
    fireEvent.pointerDown(btn, { button: 0, pointerType: "mouse" });
    vi.advanceTimersByTime(40);
    fireEvent.pointerUp(window);
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(btn.classList.contains("sb-hg-magnify")).toBe(false);
    expect(btn.classList.contains("sb-hg-activating")).toBe(true);

    vi.advanceTimersByTime(HOLOGLASS_ACTIVATE_MS);
    expect(btn.classList.contains("sb-hg-activating")).toBe(false);

    cleanupController();
  });

  it("bypasses 3D tilt, magnifier bubble, laser sweep, and glitch activation under prefers-reduced-motion", () => {
    vi.useFakeTimers();
    mockReducedMotion(true);

    const cleanupController = initHoloGlassController(document);
    render(
      <button type="button" className="sb-hologlass-btn sb-hologlass-btn--teal">
        <span>Reduced Motion Button</span>
      </button>
    );

    const btn = screen.getByRole("button", { name: /reduced motion button/i });
    fireEvent.pointerMove(btn, { clientX: 50, clientY: 10, pointerType: "mouse" });
    expect(btn.style.getPropertyValue("--hg-rx")).toBe("");
    expect(btn.style.getPropertyValue("--hg-ry")).toBe("");
    expect(btn.style.getPropertyValue("--hg-edge-angle")).toBe("");
    expect(btn.style.getPropertyValue("--hg-facet-a")).toBe("");
    expect(btn.style.getPropertyValue("--hg-spark-1")).toBe("");

    // Simple press state still works, but hold NEVER activates magnifier bubble
    fireEvent.pointerDown(btn, { button: 0, pointerType: "mouse" });
    expect(btn.classList.contains("sb-hg-pressed")).toBe(true);
    vi.advanceTimersByTime(HOLOGLASS_HOLD_MS + 100);
    expect(btn.classList.contains("sb-hg-magnify")).toBe(false);
    fireEvent.pointerUp(window);

    // Click NEVER adds activation sweep/glitch class
    fireEvent.click(btn);
    expect(btn.classList.contains("sb-hg-activating")).toBe(false);

    cleanupController();
  });

  it("defines Bloc HoloGlass + Alien Glitch tokens, depth layers, sheen, 120ms glitch, one-shot sweep, fallbacks, reduced motion press-only, and keeps Credit Hub cards intact", () => {
    const css = fs.readFileSync(
      path.join(REPO_ROOT, "src", "styles", "design-tokens.css"),
      "utf8"
    );

    // 4px base scale, 44px touch minimum, max 8deg tilt, alien glitch tokens
    expect(css).toContain("--sb-space-1: 4px;");
    expect(css).toContain("--sb-space-2: 8px;");
    expect(css).toContain("--sb-touch-min: 44px;");
    expect(css).toContain("--sb-hg-max-tilt: 8deg;");
    expect(css).toContain("--sb-hg-rgb-cyan:");
    expect(css).toContain("--sb-hg-rgb-magenta:");
    expect(css).toContain("--sb-hg-scanlines:");

    // Shared Bloc HoloGlass button class + raised translateZ + holographic sheen + per-action colors
    expect(css).toContain(".sb-hologlass-btn");
    expect(css).toContain("translateZ(var(--hg-content-z))");
    expect(css).toContain("perspective(640px)");
    expect(css).toContain("rotateX(var(--hg-rx))");
    expect(css).toContain("rotateY(var(--hg-ry))");
    expect(css).toContain(".sb-hologlass-btn--teal");
    expect(css).toContain(".sb-hologlass-btn--green");
    expect(css).toContain(".sb-hologlass-btn--purple");
    expect(css).toContain(".sb-hologlass-btn--blue");
    expect(css).toContain(".sb-hologlass-btn--amber");

    // Active nav tile keeps v2 -6px lift & 1.08 scale + occasional calm edge pulse
    expect(css).toContain("--hg-lift: -6px;");
    expect(css).toContain("--hg-scale: 1.08;");
    expect(css).toContain("--hg-scale: 0.97;");
    expect(css).toContain("@keyframes sb-hg-active-edge-pulse");
    expect(css).toContain("@keyframes sb-hg-laser-sweep");
    expect(css).toContain("@keyframes sb-hg-edge-glitch");
    expect(css).toContain("animation: sb-hg-edge-glitch 120ms steps(2, end) 1;");
    expect(css).toContain("animation: sb-hg-laser-sweep 360ms cubic-bezier(0.22, 1, 0.36, 1) 1 forwards;");

    // Press & hold magnifier bubble
    expect(css).toContain(".sb-hologlass-btn.sb-hg-magnify");
    expect(css).toContain("--hg-scale: 1.12;");

    // Bloc HoloGlass v5 Crystal Clarity tokens: dark transparent fill (no milky white wash), low blur + high saturate, sharp top edge light, thin diagonal facet lines, tiny bright edge sparkles, bottom-only saturated bloom, thin bright laser edge
    expect(css).toContain("--sb-hg-crystal-fill:");
    expect(css).toContain("--sb-hg-crystal-blur: blur(7px) saturate(210%);");
    expect(css).toContain("--sb-hg-edge-ring: inset 0 0 0 1px rgba(255, 255, 255, 0.24);");
    expect(css).toContain("rgba(2, 8, 18, 0.1) 0%");
    expect(css).toContain("transparent 8px"); // narrow sharp top-edge glaze, not broad wash
    expect(css).toContain("calc(26% + 1px)"); // thin crisp diagonal facet line
    expect(css).toContain("3px 3px at 14% 1.5px"); // tiny bright edge sparkle
    expect(css).toContain("56% 24% at calc(50% + var(--hg-caustic-x)) 98%"); // bottom-only caustic light pool
    expect(css).toContain("92% 48% at calc(50% + var(--hg-bloom-x))"); // bottom-only bloom fading clear at top
    expect(css).toContain("--hg-edge-angle:");
    expect(css).toContain("--hg-facet-a:");
    expect(css).toContain("--hg-facet-b:");
    expect(css).toContain("--hg-facet-c:");
    expect(css).toContain("--hg-spark-1:");
    expect(css).toContain("--hg-spark-2:");
    expect(css).toContain("--hg-caustic-x:");
    expect(css).toContain("--hg-content-z: 18px;");
    expect(css).toContain("--hg-content-z: 26px;");
    expect(css).toContain("mask-composite: exclude;");
    expect(css).toContain("text-shadow: 0 1px 2px rgba(0, 0, 0, 0.72);");
    expect(css).not.toContain("inset 0 0 34px rgba(255, 255, 255, 0.18)"); // no milky interior fog on magnify

    // Solid fallback where backdrop-filter is unsupported
    expect(css).toContain("@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))");

    // Accessibility: reduced transparency solid fallback + reduced motion simple press scale & frozen crystal vars
    expect(css).toContain("@media (prefers-reduced-transparency: reduce)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("--hg-facet-a: 0.04 !important;");
    expect(css).toContain("--hg-edge-angle: 122deg !important;");
    expect(css).toContain("transform: scale(0.97) !important;");

    // Credit Hub cut-corner frames remain preserved for cards
    expect(css).toContain(".sb-terminal-frame,\n.sb-terminal-card");
    expect(css).toContain("clip-path: polygon(");

    // App mounts shared HoloGlass controller & keeps safe-area clearance
    const appSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "app", "App.tsx"), "utf8");
    expect(appSrc).toContain("initHoloGlassController");
    expect(appSrc).toContain("pb-[calc(9.5rem+env(safe-area-inset-bottom,24px))]");
    expect(appSrc).toContain("md:pb-[calc(8.5rem+env(safe-area-inset-bottom,20px))]");

    const footerSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "components", "Footer.tsx"), "utf8");
    expect(footerSrc).toContain("pb-[calc(var(--sb-x-dock-total)+env(safe-area-inset-bottom,34px)+104px)]");
  });
});
