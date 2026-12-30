import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BuildHirePage } from "./BuildHirePage";

describe("BuildHirePage (/build)", () => {
  it("renders truthful /build headline, deliverables, live Stock Bloc links, and direct mailto CTA", () => {
    const onSelectTab = vi.fn();
    render(<BuildHirePage onSelectTab={onSelectTab} />);

    expect(
      screen.getByRole("heading", { name: /i build ai tools for local businesses\./i })
    ).toBeInTheDocument();

    expect(screen.getByText(/a modern website/i)).toBeInTheDocument();
    expect(
      screen.getByText(/an ai assistant that answers customer questions/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/a lead capture form that emails you new leads/i)
    ).toBeInTheDocument();

    const emailLink = screen.getByRole("link", { name: /thestockbloc@gmail\.com/i });
    expect(emailLink).toHaveAttribute(
      "href",
      expect.stringContaining("mailto:Thestockbloc@gmail.com")
    );

    const arenaLink = screen.getByRole("link", { name: /the arena/i });
    expect(arenaLink).toHaveAttribute("href", "/the-arena");
    fireEvent.click(arenaLink);
    expect(onSelectTab).toHaveBeenCalledWith("the_arena");

    const benchmarkLink = screen.getByRole("link", { name: /value bench/i });
    expect(benchmarkLink).toHaveAttribute("href", "/benchmark");

    const devLink = screen.getByRole("link", { name: /developers/i });
    expect(devLink).toHaveAttribute("href", "/developers");
  });
});
