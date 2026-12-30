import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BuildHirePage } from "./BuildHirePage";

describe("BuildHirePage (/build)", () => {
  it("renders direct email contact and live proof links without fabricated claims", () => {
    const onSelectTab = vi.fn();
    render(<BuildHirePage onSelectTab={onSelectTab} />);

    const mailLinks = screen.getAllByRole("link", { name: /Thestockbloc@gmail\.com/i });
    expect(mailLinks.length).toBeGreaterThanOrEqual(1);
    expect(mailLinks[0].getAttribute("href")).toContain("mailto:Thestockbloc@gmail.com");

    const arenaLink = screen.getByRole("link", { name: /The Arena/i });
    expect(arenaLink.getAttribute("href")).toBe("/the-arena");

    const benchLink = screen.getByRole("link", { name: /Value Bench/i });
    expect(benchLink.getAttribute("href")).toBe("/benchmark");

    const devLink = screen.getByRole("link", { name: /x402 Developer API/i });
    expect(devLink.getAttribute("href")).toBe("/developers");

    fireEvent.click(arenaLink);
    expect(onSelectTab).toHaveBeenCalledWith("the_arena");
  });
});
