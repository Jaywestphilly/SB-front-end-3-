import React from "react";
import fs from "fs";
import path from "path";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { CrystalSlab, CrystalTone } from "./ui/CrystalSlab";
import { OpticalHudBackdrop } from "./ui/OpticalHudBackdrop";
import { LaserSparkline } from "./ui/LaserSparkline";
import { Header } from "./Header";
import { BottomNav } from "./BottomNav";
import { AccountMenuChip } from "./AccountMenuChip";
import { TAB_TO_ROUTE } from "../app/router";

const FORBIDDEN_PALETTE_REGEX = /\b(?:bg|text|border|from|via|to|ring|shadow|fill|stroke)-(?:pink|orange|amber)-|\b(?:pink|orange|amber)-\d{2,3}\b|sb-hologlass-btn--amber/i;

function assertNoForbiddenPalette(root: HTMLElement | DocumentFragment, label: string) {
  const all = Array.from(root.querySelectorAll("*"));
  for (const el of all) {
    const cls = typeof el.className === "string" ? el.className : el.getAttribute("class") || "";
    expect(
      FORBIDDEN_PALETTE_REGEX.test(cls),
      `Forbidden pink/orange/amber class "${cls}" found in ${label}`
    ).toBe(false);
  }
}

describe("Phase 1 Crystal Design System, Menu, 3D Dock, HUD, Account Chip & Laser Sparkline", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("CrystalSlab renders all 6 locked gemstone tones with non-blocking SVG facets and zero pink/orange/amber classes", () => {
    const tones: CrystalTone[] = [
      "diamond",
      "cyan",
      "teal",
      "emerald",
      "sapphire",
      "amethyst-edge",
    ];

    const { container } = render(
      <div>
        {tones.map((tone) => (
          <CrystalSlab key={tone} tone={tone} interactive>
            <span>{tone}</span>
          </CrystalSlab>
        ))}
      </div>
    );

    for (const tone of tones) {
      const slab = container.querySelector(`[data-crystal-tone="${tone}"]`);
      expect(slab).not.toBeNull();
      expect(slab!.className).toContain(`sb-crystal-slab--${tone}`);
      const facetSvg = slab!.querySelector("svg[aria-hidden='true']") as SVGElement | null;
      expect(facetSvg).not.toBeNull();
      expect(facetSvg!.getAttribute("class") || "").toContain("pointer-events-none");
      expect(facetSvg!.getAttribute("class") || "").toContain("sb-crystal-facets");
      expect(facetSvg!.style.position).toBe("absolute");
    }

    assertNoForbiddenPalette(container, "CrystalSlab");
  });

  it("Header & Navigation Menu Drawer match the crystal mockup grid, label Arena as simulation, omit fake head tracking, and enforce locked palette", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          market: { status: "fresh", stale: false, data_age_seconds: 15, updated_at: "2026-12-29T12:00:00Z" },
          sec: { status: "fresh", stale: false, data_age_seconds: 60, updated_at: "2026-12-29T11:59:00Z" },
          server_time: "2026-12-29T12:00:15Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const onSelectTab = vi.fn();
    const { container } = render(
      <Header
        onOpenSearch={vi.fn()}
        onOpenAiAssistant={vi.fn()}
        onOpenLinktree={vi.fn()}
        onOpenShare={vi.fn()}
        onOpenAuth={vi.fn()}
        onOpenBloombergTerminal={vi.fn()}
        onToggleDayMode={vi.fn()}
        onSelectTab={onSelectTab}
      />
    );

    expect(screen.getByTestId("crystal-brand-emblem")).toBeInTheDocument();

    // Open mobile navigation menu drawer
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const menu = screen.getByTestId("crystal-mobile-menu");
    expect(menu).toBeInTheDocument();

    // Exact mockup grid items & canonical routes
    const expectedLinks: Array<{ name: RegExp; href: string; tone?: string }> = [
      { name: /what changed/i, href: TAB_TO_ROUTE.what_changed, tone: "cyan" },
      { name: /^markets$/i, href: TAB_TO_ROUTE.watchlist, tone: "emerald" },
      { name: /^developers$/i, href: TAB_TO_ROUTE.developers, tone: "sapphire" },
      { name: /^shop$/i, href: "https://thestockbloc.myshopify.com/collections/all", tone: "amethyst-edge" },
      { name: /books & store/i, href: TAB_TO_ROUTE.pricing, tone: "cyan" },
      { name: /^about$/i, href: TAB_TO_ROUTE.brand, tone: "diamond" },
      { name: /the arena.*90s sim.*simulation/i, href: TAB_TO_ROUTE.the_arena, tone: "cyan" },
      { name: /^education$/i, href: TAB_TO_ROUTE.education, tone: "diamond" },
      { name: /^real estate$/i, href: TAB_TO_ROUTE.real_estate, tone: "teal" },
      { name: /^credit$/i, href: TAB_TO_ROUTE.credit, tone: "emerald" },
      { name: /^community$/i, href: TAB_TO_ROUTE.community, tone: "sapphire" },
      { name: /^labs$/i, href: TAB_TO_ROUTE.labs, tone: "cyan" },
      { name: /^benchmark$/i, href: TAB_TO_ROUTE.benchmark, tone: "diamond" },
    ];

    for (const item of expectedLinks) {
      const link = screen.getByRole("link", { name: item.name });
      expect(link).toHaveAttribute("href", item.href);
      if (item.tone) {
        expect(link).toHaveAttribute("data-crystal-tone", item.tone);
      }
    }

    // Zero fake head-tracking or parallax coherence text
    expect(container.textContent).not.toMatch(/head tracking|parallax coherence|99\.4%/i);
    assertNoForbiddenPalette(container, "Header and Crystal Menu Drawer");
  });

  it("BottomNav renders curved 3D Crystal Dock tray with 5 beveled keycaps (>=44px, readable white labels, locked palette)", () => {
    const { container } = render(
      <BottomNav activeTab="watchlist" onSelectTab={vi.fn()} />
    );

    const tray = screen.getByTestId("crystal-dock-tray");
    expect(tray.className).toContain("sb-crystal-dock-tray");

    const arena = screen.getByRole("link", { name: /^arena$/i });
    const markets = screen.getByRole("button", { name: /^markets$/i });
    const shop = screen.getByRole("link", { name: /^shop$/i });
    const devs = screen.getByRole("button", { name: /^devs$/i });
    const more = screen.getByRole("button", { name: /^more$/i });

    expect(arena).toHaveAttribute("data-crystal-tone", "cyan");
    expect(markets).toHaveAttribute("data-crystal-tone", "emerald");
    expect(shop).toHaveAttribute("data-crystal-tone", "amethyst-edge");
    expect(devs).toHaveAttribute("data-crystal-tone", "sapphire");
    expect(more).toHaveAttribute("data-crystal-tone", "diamond");

    for (const el of [arena, markets, shop, devs, more]) {
      expect(el.className).toContain("sb-crystal-dock-keycap");
      expect(el.className).toContain("min-w-[44px]");
      expect(el.className).toContain("min-h-[52px]");
      expect(el.className).toContain("text-white");
    }

    assertNoForbiddenPalette(container, "BottomNav 3D Crystal Dock");
  });

  it("AccountMenuChip preserves fixed on-screen popover positioning with Playing as, Sync On, Sign Out and zero forbidden palette classes", () => {
    render(
      <AccountMenuChip
        onOpenAuth={vi.fn()}
        overrideSignedIn={true}
        overrideHandle="jay_pilot"
        overrideEmail="jay@stockbloc.ai"
        overrideSbIq={84}
        overrideRank={7}
        overrideOnSignOut={vi.fn()}
      />
    );

    const chip = screen.getByTestId("header-account-chip");
    expect(chip.className).toContain("sb-crystal-slab--emerald");
    fireEvent.click(chip);

    const popover = screen.getByTestId("account-menu-popover");
    expect(popover.style.position).toBe("fixed");
    expect(popover.className).toContain("fixed");
    expect(popover.className).toContain("z-[110]");
    expect(popover.className).not.toContain("sb-liquid-glass-modal");

    expect(screen.getByTestId("account-menu-playing-as")).toHaveTextContent("Playing as @jay_pilot");
    expect(screen.getByTestId("account-menu-sync-status")).toHaveTextContent("Sync On");
    expect(screen.getByTestId("account-menu-signout-btn")).toHaveTextContent("Sign Out");

    assertNoForbiddenPalette(popover, "AccountMenuChip popover");
  });

  it("LaserSparkline separates brightest exact real price core from faint decorative refraction filaments and preserves honest pending state", () => {
    const prices = [180, 182.5, 181.2, 184.0, 183.4, 186.1];
    const { container } = render(
      <div>
        <LaserSparkline
          symbol="LRCX"
          prices={prices}
          previousClose={182.0}
          isPositive={true}
          isQuotePending={false}
          variant="inline"
        />
        <LaserSparkline
          symbol="LRCX"
          prices={prices}
          previousClose={182.0}
          isPositive={true}
          isQuotePending={false}
          variant="portrait"
        />
      </div>
    );

    const realCores = screen.getAllByTestId("laser-sparkline-real-core");
    const realBeams = screen.getAllByTestId("laser-sparkline-real-beam");
    const f1s = screen.getAllByTestId("laser-sparkline-filament-1");
    const f2s = screen.getAllByTestId("laser-sparkline-filament-2");
    const veils = screen.getAllByTestId("laser-sparkline-ribbon-veil");
    const rails = screen.getAllByTestId("laser-sparkline-reference-rail");
    const orbs = screen.getAllByTestId("laser-sparkline-end-orb");

    expect(realCores).toHaveLength(2);
    expect(realBeams).toHaveLength(2);
    expect(f1s).toHaveLength(2);
    expect(f2s).toHaveLength(2);
    expect(veils).toHaveLength(2);
    expect(rails).toHaveLength(2);
    expect(orbs).toHaveLength(2);

    // Decorative filaments are explicitly decorative, aria-hidden, and strictly dimmer/thinner than real beam
    for (let i = 0; i < 2; i++) {
      expect(f1s[i]).toHaveAttribute("data-decorative", "true");
      expect(f1s[i]).toHaveAttribute("aria-hidden", "true");
      expect(f2s[i]).toHaveAttribute("data-decorative", "true");
      expect(f2s[i]).toHaveAttribute("aria-hidden", "true");

      const realBeamOpacity = Number(realBeams[i].getAttribute("stroke-opacity"));
      const f1Opacity = Number(f1s[i].getAttribute("stroke-opacity"));
      const f2Opacity = Number(f2s[i].getAttribute("stroke-opacity"));
      expect(realBeamOpacity).toBeGreaterThan(f1Opacity);
      expect(realBeamOpacity).toBeGreaterThan(f2Opacity);

      const realBeamWidth = Number(realBeams[i].getAttribute("stroke-width"));
      const f1Width = Number(f1s[i].getAttribute("stroke-width"));
      expect(realBeamWidth).toBeGreaterThan(f1Width);

      // Real core never shares decorative marker
      expect(realCores[i]).not.toHaveAttribute("data-decorative");
    }

    // All SVG defs IDs strictly unique across inline + portrait
    const defIds = Array.from(container.querySelectorAll("svg defs [id]")).map((el) =>
      el.getAttribute("id")
    );
    expect(defIds.length).toBeGreaterThanOrEqual(8);
    expect(new Set(defIds).size).toBe(defIds.length);

    // Negative trend renders red/rose gradient stop
    const { container: negContainer } = render(
      <LaserSparkline
        symbol="QUBT"
        prices={[12.5, 12.1, 11.8, 11.4]}
        isPositive={false}
        isQuotePending={false}
        variant="portrait"
      />
    );
    expect(negContainer.innerHTML).toContain("#f43f5e");

    // Honest pending state
    render(
      <LaserSparkline
        symbol="ANT"
        prices={[]}
        isPositive={true}
        isQuotePending={true}
        variant="portrait"
      />
    );
    expect(screen.getByText(/Quote delayed/i)).toBeInTheDocument();
  });

  it("OpticalHudBackdrop respects prefers-reduced-motion, never blocks taps, omits fake telemetry, and crystalTheme.css includes reduced-motion rules", () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      const { container } = render(<OpticalHudBackdrop />);
      const hud = screen.getByTestId("optical-hud-backdrop");
      expect(hud).toHaveAttribute("aria-hidden", "true");
      expect(hud).toHaveAttribute("data-reduced-motion", "true");
      expect(hud.className).toContain("pointer-events-none");
      expect(hud.textContent || "").toBe("");
      expect(hud.innerHTML).not.toMatch(/head tracking|parallax coherence|99\.4%/i);
      const svg = hud.querySelector("svg");
      expect(svg?.style.transform || "").toBe("");
      assertNoForbiddenPalette(container, "OpticalHudBackdrop");
    } finally {
      window.matchMedia = originalMatchMedia;
    }

    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/styles/crystalTheme.css"),
      "utf-8"
    );
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).not.toMatch(/#f59e0b|#fb923c|#f97316|#ec4899|#f472b6/i);
  });
});
