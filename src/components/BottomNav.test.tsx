import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BottomNav } from "./BottomNav";

describe("BottomNav mobile navigation", () => {
  it("shows exactly CHANGED, MARKETS, SHOP, DEVS, MORE in the mobile bottom bar", () => {
    render(<BottomNav activeTab="what_changed" onSelectTab={vi.fn()} />);

    expect(screen.getByRole("button", { name: /^changed$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^markets$/i })).toBeInTheDocument();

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
    expect(screen.queryByRole("button", { name: /^about$/i })).not.toBeInTheDocument();
  });

  it("makes About reachable inside the More sheet", () => {
    const onSelectTab = vi.fn();
    render(<BottomNav activeTab="what_changed" onSelectTab={onSelectTab} />);

    fireEvent.click(screen.getByRole("button", { name: /^more$/i }));

    const aboutBtn = screen.getByRole("button", { name: /about/i });
    expect(aboutBtn).toBeInTheDocument();
    fireEvent.click(aboutBtn);
    expect(onSelectTab).toHaveBeenCalledWith("brand");
  });
});
