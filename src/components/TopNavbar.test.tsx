import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TopNavbar } from "./TopNavbar";

describe("TopNavbar main nav menu", () => {
  it("renders exactly the five core navigation items plus More", () => {
    render(<TopNavbar activeTab="what_changed" onSelectTab={vi.fn()} />);

    expect(screen.getByRole("button", { name: /what changed/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^markets/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^developers/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^shop/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^about/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^more/i })).toBeInTheDocument();

    // Secondary domains should be inside More, not top-level nav items
    expect(screen.queryByRole("button", { name: /^real estate$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^credit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^books$/i })).not.toBeInTheDocument();
  });

  it("reveals Real Estate, Credit, Education, Community, Books, AI & Tech, and a quiet Labs link inside More", () => {
    const onSelectTab = vi.fn();
    render(<TopNavbar activeTab="what_changed" onSelectTab={onSelectTab} />);

    fireEvent.click(screen.getByRole("button", { name: /^more/i }));

    expect(screen.getByText(/real estate/i)).toBeInTheDocument();
    expect(screen.getByText(/credit/i)).toBeInTheDocument();
    expect(screen.getByText(/education/i)).toBeInTheDocument();
    expect(screen.getByText(/community/i)).toBeInTheDocument();
    expect(screen.getByText(/books/i)).toBeInTheDocument();
    expect(screen.getByText(/ai & tech/i)).toBeInTheDocument();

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

