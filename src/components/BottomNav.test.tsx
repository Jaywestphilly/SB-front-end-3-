import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BottomNav } from "./BottomNav";

describe("BottomNav mobile navigation", () => {
  it("shows ARENA and SHOP as real anchor links plus MARKETS, DEVS, MORE sheet triggers", () => {
    const onSelectTab = vi.fn();
    render(<BottomNav activeTab="the_arena" onSelectTab={onSelectTab} />);

    const arenaLink = screen.getByRole("link", { name: /^arena$/i });
    expect(arenaLink).toBeInTheDocument();
    expect(arenaLink).toHaveAttribute("href", "/the-arena");
    expect(arenaLink).toHaveAttribute("aria-current", "page");
    expect(arenaLink).not.toHaveAttribute("target");
    expect(arenaLink.className).toContain("sb-hologlass-btn--teal");
    expect(arenaLink.className).toContain("sb-glass-tile--active");
    expect(arenaLink.className).toContain("text-white");

    fireEvent.click(arenaLink);
    expect(onSelectTab).toHaveBeenCalledWith("the_arena");

    // CHANGED is removed from the 5-slot bottom bar (What Changed stays reachable in MORE and Home)
    expect(screen.queryByRole("link", { name: /^changed$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^changed$/i })).not.toBeInTheDocument();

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
    expect(screen.queryByRole("link", { name: /^about$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^about$/i })).not.toBeInTheDocument();
  });

  it("makes What Changed, About, and a quiet Labs link reachable as real anchors inside the More sheet without Dyson Swarm", () => {
    const onSelectTab = vi.fn();
    render(<BottomNav activeTab="the_arena" onSelectTab={onSelectTab} />);

    fireEvent.click(screen.getByRole("button", { name: /^more$/i }));

    expect(screen.queryByText(/dyson swarm/i)).not.toBeInTheDocument();

    const whatChangedLink = screen.getByRole("link", { name: /^what changed\b/i });
    expect(whatChangedLink).toBeInTheDocument();
    expect(whatChangedLink).toHaveAttribute("href", "/");
    fireEvent.click(whatChangedLink);
    expect(onSelectTab).toHaveBeenCalledWith("what_changed");

    // Re-open More to verify Labs and About links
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
});
