import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BuildHirePage } from "./BuildHirePage";

describe("BuildHirePage", () => {
  it("renders the Build with Stock Bloc headline, contact CTA, services, and live work links", () => {
    const onSelectTab = vi.fn();
    render(<BuildHirePage onSelectTab={onSelectTab} />);

    expect(
      screen.getByRole("heading", { name: /Hire Stock Bloc to build it\./i })
    ).toBeInTheDocument();

    const directMailto = screen.getByTestId("build-direct-mailto");
    expect(directMailto.getAttribute("href")).toContain(
      "mailto:thestockbloc@gmail.com"
    );

    expect(screen.getByText(/Business Websites & Web Apps/i)).toBeInTheDocument();
    expect(screen.getByText(/AI Assistants & Workflows/i)).toBeInTheDocument();
    expect(screen.getByText(/Lead Capture & Local Tools/i)).toBeInTheDocument();
    expect(screen.getByText(/Data Dashboards & Agent APIs/i)).toBeInTheDocument();

    const watchlistLink = screen.getByRole("link", {
      name: /Live Market Watchlist/i,
    });
    expect(watchlistLink.getAttribute("href")).toBe("/watchlist");
    fireEvent.click(watchlistLink);
    expect(onSelectTab).toHaveBeenCalledWith("watchlist");
  });
});
