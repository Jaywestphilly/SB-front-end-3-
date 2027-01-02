import React from "react";
import fs from "fs";
import path from "path";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { CrystalSlab, CrystalTone, CRYSTAL_FRAME_ASSETS } from "./ui/CrystalSlab";
import { OpticalHudBackdrop } from "./ui/OpticalHudBackdrop";
import { LaserSparkline } from "./ui/LaserSparkline";
import { Header } from "./Header";
import { BottomNav } from "./BottomNav";
import { AccountMenuChip } from "./AccountMenuChip";
import { TAB_TO_ROUTE } from "../app/router";

describe("Photorealistic Crystal Frame System v5, Full-Screen Menu, Floating Gem Dock, HUD, Account Chip & Laser Sparkline", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("CrystalSlab renders all 7 unlocked mockup gemstone tones backed by shared transparent WebP crystal frames", () => {
    const tones: CrystalTone[] = [
      "diamond",
      "cyan",
      "teal",
      "emerald",
      "sapphire",
      "amethyst",
      "topaz",
    ];

    const { container } = render(
      <div>
        {tones.map((tone) => (
          <CrystalSlab key={tone} tone={tone} interactive>
            <span>{tone}</span>
          </CrystalSlab>
        ))}
        <CrystalSlab tone="diamond" variant="card">
          <span>card</span>
        </CrystalSlab>
        <CrystalSlab tone="cyan" variant="keycap">
          <span>keycap</span>
        </CrystalSlab>
      </div>
    );

    for (const tone of tones) {
      const slab = container.querySelector(`[data-crystal-tone="${tone}"]`);
      expect(slab).not.toBeNull();
      expect(slab!.className).toContain(`sb-crystal-slab--${tone}`);
      const facetLayer = slab!.querySelector(".sb-crystal-facets") as HTMLElement | null;
      expect(facetLayer).not.toBeNull();
      expect(facetLayer!.className).toContain("pointer-events-none");
      expect(facetLayer!.style.position).toBe("absolute");
      const frameImg = facetLayer!.querySelector("img.sb-crystal-frame-img") as HTMLImageElement | null;
      expect(frameImg).not.toBeNull();
      expect(frameImg!.getAttribute("src")).toBe(CRYSTAL_FRAME_ASSETS.barBase);
    }

    // Card variant renders authentic photorealistic WebP crystal frames (gap-closed card-single.webp + desktop card-wide.webp) with zero thin SVG fracture lines
    const singleFrame = container.querySelector('[data-testid="crystal-card-single-frame"]') as HTMLImageElement | null;
    expect(singleFrame).not.toBeNull();
    expect(singleFrame!.getAttribute("src")).toBe(CRYSTAL_FRAME_ASSETS.cardSingle);
    const wideFrame = container.querySelector('[data-testid="crystal-card-wide-frame"]') as HTMLImageElement | null;
    expect(wideFrame).not.toBeNull();
    expect(wideFrame!.getAttribute("src")).toBe(CRYSTAL_FRAME_ASSETS.cardWide);
    expect(container.querySelector('[data-testid="crystal-card-fracture-mobile"]')).toBeNull();
    expect(container.querySelector('[data-testid="crystal-card-fracture-wide"]')).toBeNull();
    expect(container.querySelector('[data-testid="crystal-card-mobile-seams"]')).toBeNull();
    expect(container.querySelector('[data-testid="crystal-card-desktop-seams"]')).toBeNull();

    // Keycap variant uses the shared brilliant-cut 3D gemstone frame
    const keycapImg = container.querySelector('[data-crystal-frame-variant="keycap"] img.sb-crystal-frame-img') as HTMLImageElement | null;
    expect(keycapImg).not.toBeNull();
    expect(keycapImg!.getAttribute("src")).toBe(CRYSTAL_FRAME_ASSETS.gemBase);

    // All 4 shared lightweight WebP crystal frames exist on disk under public/assets/crystal/
    for (const assetPath of Object.values(CRYSTAL_FRAME_ASSETS)) {
      const diskPath = path.resolve(process.cwd(), "public", assetPath.replace(/^\//, ""));
      expect(fs.existsSync(diskPath)).toBe(true);
      expect(fs.statSync(diskPath).size).toBeGreaterThan(5_000);
    }
  });

  it("Header & Full-Screen Crystal Menu match Jay's mockup grid, show Arena as 90s SIM (simulation accessible label), own viewport, and omit fake head tracking", () => {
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
        onSelectTab={onSelectTab}
      />
    );

    expect(screen.getByTestId("crystal-brand-emblem")).toBeInTheDocument();

    // TERMINAL front-door gem and Day Mode toggle are permanently removed
    expect(screen.queryByRole("button", { name: /terminal/i })).not.toBeInTheDocument();
    expect(screen.queryByTitle(/day mode/i)).not.toBeInTheDocument();

    // Desktop COPILOT (sapphire) & MY BLOC (teal)
    const copilotBtn = screen.getByRole("button", { name: /copilot/i });
    expect(copilotBtn).toHaveAttribute("data-crystal-tone", "sapphire");
    const myBlocLink = screen.getByRole("link", { name: /my bloc/i });
    expect(myBlocLink).toHaveAttribute("data-crystal-tone", "teal");

    // Open full-screen mobile navigation menu
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const menu = screen.getByTestId("crystal-mobile-menu");
    expect(menu).toBeInTheDocument();
    expect(menu.style.position).toBe("fixed");
    expect(menu.className).toContain("bottom-0");
    expect(menu.className).not.toContain("bg-[#020810]");
    expect(menu.className).toContain("sb-command-space-menu");
    expect(menu.className).toContain("pb-[calc(var(--sb-x-dock-clear)+16px)]");
    const menuHud = screen.getByTestId("optical-hud-menu-backdrop");
    expect(menuHud).toHaveAttribute("aria-hidden", "true");
    expect(menuHud.className).toContain("pointer-events-none");
    expect(menuHud.textContent || "").toBe("");

    // Exact photo-2 mockup grid items, canonical routes & unlocked gemstone tones
    const expectedLinks: Array<{ name: RegExp; href: string; tone: string }> = [
      { name: /what changed/i, href: TAB_TO_ROUTE.what_changed, tone: "cyan" },
      { name: /^markets$/i, href: TAB_TO_ROUTE.watchlist, tone: "emerald" },
      { name: /^developers$/i, href: TAB_TO_ROUTE.developers, tone: "sapphire" },
      { name: /^shop$/i, href: "https://thestockbloc.myshopify.com/collections/all", tone: "sapphire" },
      { name: /books & store/i, href: TAB_TO_ROUTE.pricing, tone: "cyan" },
      { name: /^about$/i, href: TAB_TO_ROUTE.brand, tone: "diamond" },
      { name: /the arena.*90s sim.*simulation/i, href: TAB_TO_ROUTE.the_arena, tone: "cyan" },
      { name: /^education$/i, href: TAB_TO_ROUTE.education, tone: "diamond" },
      { name: /^real estate$/i, href: TAB_TO_ROUTE.real_estate, tone: "diamond" },
      { name: /^credit$/i, href: TAB_TO_ROUTE.credit, tone: "diamond" },
      { name: /^community$/i, href: TAB_TO_ROUTE.community, tone: "diamond" },
      { name: /^labs$/i, href: TAB_TO_ROUTE.labs, tone: "diamond" },
      { name: /^benchmark$/i, href: TAB_TO_ROUTE.benchmark, tone: "diamond" },
    ];

    for (const item of expectedLinks) {
      const link = screen.getByRole("link", { name: item.name });
      expect(link).toHaveAttribute("href", item.href);
      expect(link).toHaveAttribute("data-crystal-tone", item.tone);
      // Every menu bar carries the shared photorealistic WebP crystal frame
      expect(link.querySelector(".sb-crystal-facets img.sb-crystal-frame-img")).not.toBeNull();
    }

    // Visual badge on Arena bar is concise "90s SIM" (not "90S SIM · SIMULATION")
    const arenaLink = screen.getByRole("link", { name: /the arena.*90s sim.*simulation/i });
    expect(arenaLink.textContent).toContain("90s SIM");
    expect(arenaLink.textContent).not.toContain("90S SIM · SIMULATION");

    // Zero fake head-tracking or parallax coherence text
    expect(container.textContent).not.toMatch(/head tracking|parallax coherence|99\.4%/i);
  });

  it("BottomNav renders transparent floating 5-gem dock with brilliant-cut WebP gemstones (>=44px, readable white labels)", () => {
    render(<BottomNav activeTab="watchlist" onSelectTab={vi.fn()} />);

    const tray = screen.getByTestId("crystal-dock-tray");
    expect(tray.className).toContain("sb-crystal-dock-tray");

    const arena = screen.getByRole("link", { name: /^arena$/i });
    const watchlist = screen.getByRole("link", { name: /^watchlist$/i });
    const shop = screen.getByRole("link", { name: /^shop$/i });
    const devs = screen.getByRole("button", { name: /^devs$/i });
    const more = screen.getByRole("button", { name: /^more$/i });

    expect(arena).toHaveAttribute("data-crystal-tone", "cyan");
    expect(watchlist).toHaveAttribute("data-crystal-tone", "emerald");
    expect(watchlist).toHaveAttribute("aria-current", "page");
    expect(shop).toHaveAttribute("data-crystal-tone", "sapphire");
    expect(devs).toHaveAttribute("data-crystal-tone", "sapphire");
    expect(more).toHaveAttribute("data-crystal-tone", "diamond");

    for (const el of [arena, watchlist, shop, devs, more]) {
      expect(el.className).toContain("sb-crystal-dock-keycap");
      expect(el.className).toContain("min-w-[44px]");
      expect(el.className).toContain("min-h-[52px]");
      expect(el.className).toContain("text-white");
      const gemImg = el.querySelector(".sb-crystal-facets img.sb-crystal-frame-img") as HTMLImageElement | null;
      expect(gemImg).not.toBeNull();
      expect(gemImg!.getAttribute("src")).toBe(CRYSTAL_FRAME_ASSETS.gemBase);
    }
  });

  it("AccountMenuChip preserves fixed on-screen popover positioning with Playing as, Sync On, Sign Out and crystal frame trigger", () => {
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
    expect(chip.querySelector(".sb-crystal-facets img.sb-crystal-frame-img")).not.toBeNull();
    fireEvent.click(chip);

    const popover = screen.getByTestId("account-menu-popover");
    expect(popover.style.position).toBe("fixed");
    expect(popover.className).toContain("fixed");
    expect(popover.className).toContain("z-[110]");
    expect(popover.className).not.toContain("sb-liquid-glass-modal");

    expect(screen.getByTestId("account-menu-playing-as")).toHaveTextContent("Playing as @jay_pilot");
    expect(screen.getByTestId("account-menu-sync-status")).toHaveTextContent("Sync On");
    expect(screen.getByTestId("account-menu-signout-btn")).toHaveTextContent("Sign Out");
  });

  it("LaserSparkline separates brightest exact real price core from decorative refraction filaments and preserves honest pending state", () => {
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
    expect(defIds.length).toBeGreaterThanOrEqual(12);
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

  it("OpticalHudBackdrop renders command-space calibration rings, depth tick rails, diagonal laser tendrils, caustics & vignette with reduced-motion and coarse-pointer guardrails", () => {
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
      const { unmount } = render(<OpticalHudBackdrop />);
      const hud = screen.getByTestId("optical-hud-backdrop");
      expect(hud).toHaveAttribute("aria-hidden", "true");
      expect(hud).toHaveAttribute("data-reduced-motion", "true");
      expect(hud.className).toContain("pointer-events-none");
      expect(hud.textContent || "").toBe("");
      expect(hud.innerHTML).not.toMatch(/head tracking|parallax coherence|99\.4%|sensor|Z1|Z2/i);
      // Pure SVG gradients + vectors only — zero expensive feGaussianBlur filters
      expect(hud.innerHTML).not.toContain("feGaussianBlur");
      // Required geometric command-space layers (clearly visible recessed optical depth)
      expect(hud.querySelector(".sb-hud-viewport-frame")).not.toBeNull();
      expect(hud.querySelector('[data-hud-layer="caustics"]')).not.toBeNull();
      expect(hud.querySelector('[data-hud-layer="calibration-rings"]')).not.toBeNull();
      expect(hud.querySelector('[data-hud-layer="depth-tick-rails"]')).not.toBeNull();
      expect(hud.querySelector('[data-hud-layer="laser-tendrils"]')).not.toBeNull();
      expect(hud.querySelector('[data-hud-layer="floor-projector"]')).not.toBeNull();
      expect(hud.querySelector('[data-hud-layer="vignette"]')).not.toBeNull();
      // Soft cyan / teal / emerald caustic stops
      expect(hud.innerHTML).toContain("#00f5d4");
      expect(hud.innerHTML).toContain("#14b8a6");
      expect(hud.innerHTML).toContain("#10b981");
      const svg = hud.querySelector("svg");
      expect(svg?.style.transform || "").toBe("");
      unmount();

      // Mobile coarse-pointer & narrow phone width checks: phone parallax must stay strictly OFF
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("pointer: coarse") || query.includes("max-width: 767px"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }));

      render(<OpticalHudBackdrop />);
      const mobileHud = screen.getByTestId("optical-hud-backdrop");
      expect(mobileHud).toHaveAttribute("data-coarse-pointer", "true");
      expect(mobileHud).toHaveAttribute("data-phone-parallax", "off");
      expect(mobileHud).toHaveAttribute("data-scroll-parallax", "off");
      expect(mobileHud).toHaveAttribute("data-reduced-motion", "false");
      fireEvent.pointerMove(window, { clientX: 250, clientY: 320 });
      const mobileSvg = mobileHud.querySelector("svg");
      expect(mobileSvg?.style.transform || "").toBe("");
    } finally {
      window.matchMedia = originalMatchMedia;
    }

    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/styles/crystalTheme.css"),
      "utf-8"
    );
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(".sb-command-space-bg");
    expect(css).toContain(".sb-command-space-menu");
    expect(css).toContain(".sb-hero-caustic-aura");
    // Optical depth backdrop must not be crushed to near-invisible opacity
    expect(css).toMatch(/\.sb-optical-hud-backdrop\s*\{\s*opacity:\s*1;/);
    // Dark Crystal Only: zero html.day-mode rules remain
    expect(css).not.toContain("html.day-mode");
    expect(css).toContain(".sb-crystal-slab--amethyst");
    expect(css).toContain(".sb-crystal-slab--topaz");
    expect(css).toContain(".sb-crystal-card");
    expect(css).toContain(".sb-crystal-frame-img");
    // Mobile (<420px) broken-stone frame is ON by default (not hidden under 420px)
    expect(css).toMatch(/\.sb-crystal-card-stone-single\s*\{\s*display:\s*block;/);
    // Dock tray has NO rounded capsule rectangle (border-radius: 0, background: transparent)
    expect(css).toMatch(/\.sb-crystal-dock-tray\s*\{[^}]*border-radius:\s*0;[^}]*background:\s*transparent;/s);
    // Card shell uses transparent background so shared WebP broken-stone silhouette defines the shape (no rectangular box)
    expect(css).toMatch(/\.sb-crystal-card\s*\{[^}]*background:\s*transparent\s*!important;/s);

    // App shell uses deep command-space background and open watchlist stage with generous dock clearance
    const appSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/App.tsx"),
      "utf-8"
    );
    expect(appSource).toContain("sb-command-space-bg");
    expect(appSource).toContain('data-testid="watchlist-crystal-stage"');
    expect(appSource).toContain("pb-[calc(15rem+env(safe-area-inset-bottom,34px))]");
    expect(appSource).not.toContain("bg-[#020608]/95");

    // StockCard depth wrapper enforces full width (w-full min-w-0) so cards never half-crop on phone
    const stockCardSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/features/market/StockCard.tsx"),
      "utf-8"
    );
    expect(stockCardSource).toContain("sb-crystal-card-depth w-full min-w-0");

    // YouTubeHub has scroll-end dock clearance
    const youtubeSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/features/intelligence/YouTubeHub.tsx"),
      "utf-8"
    );
    expect(youtubeSource).toContain("pb-[calc(15rem+env(safe-area-inset-bottom,34px))]");

    // Home hero CTAs reuse the exact shared sb-crystal-slab crystal-bar class (zero fourth style) and have dock clearance
    const homeSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/StockBlocHome.tsx"),
      "utf-8"
    );
    expect(homeSource).toContain('data-testid="home-hero-arena-cta"');
    expect(homeSource).toContain('data-testid="home-hero-subscribe-cta"');
    expect(homeSource).toContain('data-testid="home-hero-shop-cta"');
    expect(homeSource).toContain("pb-[calc(15rem+env(safe-area-inset-bottom,34px))]");
    expect(homeSource).toContain("sb-hero-caustic-aura");
    expect(homeSource).toContain("sb-crystal-slab sb-crystal-slab--cyan");
    expect(homeSource).toContain("sb-crystal-slab sb-crystal-slab--emerald");
    expect(homeSource).toContain("sb-crystal-slab sb-crystal-slab--sapphire");
  });
});
