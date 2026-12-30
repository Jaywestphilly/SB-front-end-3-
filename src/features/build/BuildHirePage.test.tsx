// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { BuildHirePage } from "./BuildHirePage";

afterEach(() => {
  cleanup();
});

describe("BuildHirePage", () => {
  it("renders the Build with Stock Bloc headline, contact CTA, services, and live work links", () => {
    const onSelectTab = vi.fn();
    render(<BuildHirePage onSelectTab={onSelectTab} />);

    expect(
      screen.getByRole("heading", { name: /I build AI tools for local businesses/i })
    ).toBeTruthy();

    const mailLink = screen.getByRole("link", { name: /Thestockbloc@gmail\.com/i });
    expect(mailLink.getAttribute("href")).toContain("mailto:Thestockbloc@gmail.com");

    expect(screen.getByText(/A modern website/i)).toBeTruthy();
    expect(screen.getByText(/AI assistants for customer workflows/i)).toBeTruthy();
    expect(screen.getByText(/Lead capture & follow-up tools/i)).toBeTruthy();

    const arenaLink = screen.getByRole("link", { name: /The Arena/i });
    fireEvent.click(arenaLink);
    expect(onSelectTab).toHaveBeenCalledWith("the_arena");
  });
});
