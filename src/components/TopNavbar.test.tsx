import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TopNavbar } from "./TopNavbar";

describe("TopNavbar main nav menu", () => {
  it("renders the five core navigation items as real anchor links plus a More menu button", () => {
    const onSelectTab = vi.fn();
    render(<TopNavbar activeTab="what_changed" onSelectTab={onSelectTab} />);

    const whatChanged = screen.getByRole("link", { name: /what changed/i });
    expect(whatChanged).toHaveAttribute("href", "/");

    const markets = screen.getByRole("link", { name: /^markets/i });
    expect(markets).toHaveAttribute("href", "/watchlist");

    const developers = screen.getByRole("link", { name: /^developers/i });
    expect(developers).toHaveAttribute("href", "/developers");

    const shop = screen.getByRole("link", { name: /^shop/i });
    expect(shop).toHaveAttribute(
      "href",
      "https://thestockbloc.myshopify.com/collections/all"
    );

    const about = screen.getByRole("link", { name: /^about/i });
    expect(about).toHaveAttribute("href", "/about");

    expect(screen.getByRole("button", { name: /^more/i })).toBeInTheDocument();

    // Secondary domains should be inside More, not top-level nav items
    expect(screen.queryByRole("link", { name: /^real estate$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^credit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^books$/i })).not.toBeInTheDocument();

    fireEvent.click(about);
    expect(onSelectTab).toHaveBeenCalledWith("brand");
  });

  it("reveals The Arena plus the 6 pruned links inside More: Education, Real Estate, Credit, Community, Labs, Benchmark", () => {
    const onSelectTab = vi.fn();
    render(<TopNavbar activeTab="what_changed" onSelectTab={onSelectTab} />);

    fireEvent.click(screen.getByRole("button", { name: /^more/i }));

    const expectedMoreLinks: Array<[RegExp, string]> = [
      [/the arena/i, "/the-arena"],
      [/education/i, "/education"],
      [/real estate/i, "/real-estate"],
      [/credit/i, "/credit-hub"],
      [/community/i, "/community"],
      [/labs/i, "/labs"],
      [/benchmark/i, "/benchmark"],
    ];

    const menuItems = screen.getAllByRole("menuitem");
    expect(menuItems).toHaveLength(7);

    for (const [pattern, expectedHref] of expectedMoreLinks) {
      const item = screen.getByRole("menuitem", { name: pattern });
      expect(item.tagName).toBe("A");
      expect(item).toHaveAttribute("href", expectedHref);
    }

    // Pruned items must NOT appear inside More
    expect(screen.queryByRole("menuitem", { name: /books/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /ai & tech/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /defense/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /the bloc/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /about/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/dyson swarm/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/brier forecasts/i)).not.toBeInTheDocument();

    const labsLink = screen.getByRole("menuitem", { name: /labs/i });
    fireEvent.click(labsLink);
    expect(onSelectTab).toHaveBeenCalledWith("labs");
  });

  it("includes a Shop link to Shopify and exposes Books & Store under the Shop menu", () => {
    const onSelectTab = vi.fn();
    render(<TopNavbar activeTab="brand" onSelectTab={onSelectTab} />);

    const shopLink = screen.getByRole("link", { name: /shop/i });
    expect(shopLink).toBeInTheDocument();
    expect(shopLink).toHaveAttribute(
      "href",
      "https://thestockbloc.myshopify.com/collections/all"
    );
    expect(shopLink).toHaveAttribute("target", "_blank");
    expect(shopLink).toHaveAttribute("rel", "noopener noreferrer");

    fireEvent.mouseEnter(shopLink.closest(".group")!);
    const booksLink = screen.getByRole("menuitem", { name: /books & store/i });
    expect(booksLink).toHaveAttribute("href", "/pricing");
    fireEvent.click(booksLink);
    expect(onSelectTab).toHaveBeenCalledWith("pricing");
  });
});
