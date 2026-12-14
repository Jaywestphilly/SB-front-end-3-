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

  it("reveals Real Estate, Credit, Education, Community, Books, AI & Tech, and Labs as real anchor links inside More", () => {
    const onSelectTab = vi.fn();
    render(<TopNavbar activeTab="what_changed" onSelectTab={onSelectTab} />);

    fireEvent.click(screen.getByRole("button", { name: /^more/i }));

    const expectedMoreLinks: Array<[RegExp, string]> = [
      [/real estate/i, "/real-estate"],
      [/credit/i, "/credit-hub"],
      [/education/i, "/education/mit-courses"],
      [/community/i, "/community"],
      [/books/i, "/pricing"],
      [/ai & tech/i, "/ai-revolution"],
    ];

    for (const [pattern, expectedHref] of expectedMoreLinks) {
      const item = screen.getByRole("menuitem", { name: pattern });
      expect(item.tagName).toBe("A");
      expect(item).toHaveAttribute("href", expectedHref);
    }

    // Dyson Swarm and experimental tools must not appear directly in More
    expect(screen.queryByText(/dyson swarm/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/brier forecasts/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/leaderboard/i)).not.toBeInTheDocument();

    const labsLink = screen.getByRole("menuitem", { name: /labs/i });
    expect(labsLink.tagName).toBe("A");
    expect(labsLink).toHaveAttribute("href", "/labs");
    expect(
      screen.getByText(
        "Experimental tools. The core terminal stays focused on market shifts and SEC intelligence."
      )
    ).toBeInTheDocument();

    fireEvent.click(labsLink);
    expect(onSelectTab).toHaveBeenCalledWith("labs");
  });

  it("includes a Shop link that opens the Shopify collection in a new tab", () => {
    render(<TopNavbar activeTab="brand" onSelectTab={vi.fn()} />);

    const shopLink = screen.getByRole("link", { name: /shop/i });
    expect(shopLink).toBeInTheDocument();
    expect(shopLink).toHaveAttribute(
      "href",
      "https://thestockbloc.myshopify.com/collections/all"
    );
    expect(shopLink).toHaveAttribute("target", "_blank");
    expect(shopLink).toHaveAttribute("rel", "noopener noreferrer");
  });
});
