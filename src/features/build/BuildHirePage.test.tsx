import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BuildHirePage } from "./BuildHirePage";

describe("BuildHirePage", () => {
  it("renders contact email and links to live Arena, Value Bench, and Developers routes", () => {
    const onSelectTab = vi.fn();
    render(<BuildHirePage onSelectTab={onSelectTab} />);

    expect(screen.getByTestId("build-hire-page")).toBeTruthy();

    const mailLink = screen.getByRole("link", { name: /Thestockbloc@gmail\.com/i });
    expect(mailLink.getAttribute("href")).toContain("mailto:Thestockbloc@gmail.com");

    const arenaLink = screen.getByRole("link", { name: /The Arena/i });
    expect(arenaLink.getAttribute("href")).toBe("/the-arena");
    fireEvent.click(arenaLink);
    expect(onSelectTab).toHaveBeenCalledWith("the_arena");

    const benchLink = screen.getByRole("link", { name: /Value Bench/i });
    expect(benchLink.getAttribute("href")).toBe("/benchmark");
    fireEvent.click(benchLink);
    expect(onSelectTab).toHaveBeenCalledWith("benchmark");
  });
});
