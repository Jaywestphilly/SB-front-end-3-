import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import BuildHirePage from "./BuildHirePage";

describe("BuildHirePage (/build)", () => {
  it("renders contact email and links to live Arena, Value Bench, and Developers routes", () => {
    const onSelectTab = vi.fn();
    render(<BuildHirePage onSelectTab={onSelectTab} />);

    const mailLink = screen.getByRole("link", {
      name: /thestockbloc@gmail\.com/i,
    });
    expect(mailLink).toHaveAttribute("href", "mailto:Thestockbloc@gmail.com");

    const arenaLink = screen.getByRole("link", { name: /the arena/i });
    expect(arenaLink).toHaveAttribute("href", "/the-arena");
    fireEvent.click(arenaLink);
    expect(onSelectTab).toHaveBeenCalledWith("the_arena");

    const benchLink = screen.getByRole("link", { name: /value bench/i });
    expect(benchLink).toHaveAttribute("href", "/benchmark");
    fireEvent.click(benchLink);
    expect(onSelectTab).toHaveBeenCalledWith("benchmark");

    const devsLink = screen.getByRole("link", { name: /developers/i });
    expect(devsLink).toHaveAttribute("href", "/developers");
    fireEvent.click(devsLink);
    expect(onSelectTab).toHaveBeenCalledWith("developers");
  });
});
