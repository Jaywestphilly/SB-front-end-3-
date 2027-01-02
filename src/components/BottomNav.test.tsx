import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BottomNav } from "./BottomNav";

describe("BottomNav mobile navigation", () => {
  it("shows ARENA, WATCHLIST, and SHOP as real anchor links plus DEVS and MORE sheet triggers with hologram projector", () => {
    const onSelectTab = vi.fn();
    render(<BottomNav activeTab="the_arena" onSelectTab={onSelectTab} />);

    expect(screen.getByTestId("crystal-dock-projector")).toBeInTheDocument();

    const arenaLink = screen.getByRole("link", { name: /^arena$/i });
    expect(arenaLink).toBeInTheDocument();
    expect(arenaLink).toHaveAttribute("href", "/the-arena");
    expect(arenaLink).toHaveAttribute("aria-current", "page");
    expect(arenaLink).not.toHaveAttribute("target");
    expect(arenaLink.className).toContain("sb-hologlass-btn--teal");
    expect(arenaLink.className).toContain("sb-glass-tile--active");
    expect(arenaLink.className).toContain("text-white");

    // WATCHLIST sits directly on the 2nd emerald crystal gem; BUILD moves into MORE
    const watchlistLink = screen.getByRole("link", { name: /^watchlist$/i });
    expect(watchlistLink).toBeInTheDocument();
    expect(watchlistLink).toHaveAttribute("href", "/watchlist");
    fireEvent.click(watchlistLink);
    expect(onSelectTab).toHaveBeenCalledWith("watchlist");

    expect(screen.queryByRole("link", { name: /^build$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^markets$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^changed$/i })).not.toBeInTheDocument();

    const shopLink = screen.getByRole("link", { name: /^shop$/i });
    expect(shopLink).toBeInTheDocument();
    expect(shopLink).toHaveAttribute(
      "href",
      "https://thestockbloc.myshopify.com/collections/all"
    );
    expect(shopLink).toHaveAttribute("target", "_blank");
    expect(shopLink).toHaveAttribute("rel", "noopener noreferrer");

    expect(screen.getByRole("button", { name: /^devs$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^more$/i })).toBeInTheDocument();

    // ABOUT should be inside More, not directly in the 5-slot bottom bar
    expect(screen.queryByRole("link", { name: /^about$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^about$/i })).not.toBeInTheDocument();
  });

  it("makes Build with Stock Bloc, Markets Terminal, Markets / Watchlist, What Changed, About, and Labs reachable inside the More sheet without Dyson Swarm", () => {
    const onSelectTab = vi.fn();
    const onOpenTerminal = vi.fn();
    render(
      <BottomNav
        activeTab="the_arena"
        onSelectTab={onSelectTab}
        onOpenTerminal={onOpenTerminal}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /^more$/i }));

    expect(screen.queryByText(/dyson swarm/i)).not.toBeInTheDocument();

    const buildLink = screen.getByRole("link", { name: /^build with stock bloc\b/i });
    expect(buildLink).toBeInTheDocument();
    expect(buildLink).toHaveAttribute("href", "/build");
    fireEvent.click(buildLink);
    expect(onSelectTab).toHaveBeenCalledWith("build_hire");

    // Re-open More to verify Markets Terminal button & Markets / Watchlist direct link
    fireEvent.click(screen.getByRole("button", { name: /^more$/i }));
    const terminalBtn = screen.getByTestId("more-sheet-markets-terminal-btn");
    expect(terminalBtn).toHaveTextContent(/markets terminal/i);
    fireEvent.click(terminalBtn);
    expect(onOpenTerminal).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /^more$/i }));
    const marketsLink = screen.getByRole("link", { name: /^markets \/ watchlist\b/i });
    expect(marketsLink).toBeInTheDocument();
    expect(marketsLink).toHaveAttribute("href", "/watchlist");
    fireEvent.click(marketsLink);
    expect(onSelectTab).toHaveBeenCalledWith("watchlist");

    // Re-open More to verify What Changed, Labs, and About links
    fireEvent.click(screen.getByRole("button", { name: /^more$/i }));

    const whatChangedLink = screen.getByRole("link", { name: /^what changed\b/i });
    expect(whatChangedLink).toBeInTheDocument();
    expect(whatChangedLink).toHaveAttribute("href", "/");
    fireEvent.click(whatChangedLink);
    expect(onSelectTab).toHaveBeenCalledWith("what_changed");

    fireEvent.click(screen.getByRole("button", { name: /^more$/i }));

    const labsLink = screen.getByRole("link", { name: /labs/i });
    expect(labsLink).toHaveAttribute("href", "/labs");
    expect(
      screen.getByText(
        "Experimental tools. The core terminal stays focused on market shifts and SEC intelligence."
      )
    ).toBeInTheDocument();

    const aboutLink = screen.getByRole("link", { name: /^about\b/i });
    expect(aboutLink).toBeInTheDocument();
    expect(aboutLink).toHaveAttribute("href", "/about");
    fireEvent.click(aboutLink);
    expect(onSelectTab).toHaveBeenCalledWith("brand");
  });

  it("renders transparent crystal safe-area dock shield and preserves iOS Safari viewport-fit=cover + 100lvh backdrop guardrails", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");

    render(<BottomNav activeTab="watchlist" onSelectTab={vi.fn()} />);
    const shield = screen.getByTestId("crystal-dock-safe-shield");
    expect(shield).toBeInTheDocument();
    expect(shield.className).toContain("sb-crystal-dock-safe-shield");

    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf8");
    expect(indexHtml).toContain("viewport-fit=cover");
    expect(indexHtml).toMatch(/name="theme-color"\s+content="#030d1b"/i);

    const crystalCss = fs.readFileSync(
      path.resolve(process.cwd(), "src/styles/crystalTheme.css"),
      "utf8"
    );
    expect(crystalCss).toContain(".sb-hud-viewport-frame");
    expect(crystalCss).toContain("min-height: 100lvh");
    expect(crystalCss).toContain(".sb-crystal-dock-safe-shield");
    expect(crystalCss).toMatch(/\.sb-crystal-dock-safe-shield[\s\S]*?background-color:\s*transparent/);
  });
});

