import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BuildHirePage } from "./BuildHirePage";

describe("BuildHirePage (/build)", () => {
  it("renders the Build with Stock Bloc headline, contact CTA, services, and live work links", () => {
    const onSelectTab = vi.fn();
    render(<BuildHirePage onSelectTab={onSelectTab} />);

    expect(
      screen.getByRole("heading", { name: /Build with Stock Bloc/i })
    ).toBeTruthy();

    const directCta = screen.getByTestId("build-direct-mailto-cta");
    expect(directCta.getAttribute("href")).toContain(
      "mailto:thestockbloc@gmail.com"
    );

    // Service crystal slabs
    expect(screen.getByTestId("build-service-web-apps")).toBeTruthy();
    expect(screen.getByTestId("build-service-data-pipelines")).toBeTruthy();
    expect(screen.getByTestId("build-service-simulations")).toBeTruthy();
    expect(screen.getByTestId("build-service-api-agents")).toBeTruthy();

    // Live work links trigger onSelectTab cleanly
    const watchlistLink = screen.getByTestId("build-live-work-watchlist");
    fireEvent.click(watchlistLink);
    expect(onSelectTab).toHaveBeenCalledWith("watchlist");

    // Inquiry mailto updates with user inputs
    fireEvent.change(screen.getByPlaceholderText("Jane Doe"), {
      target: { value: "Alex Rivera" },
    });
    const mailtoLink = screen.getByTestId("build-inquiry-mailto-link");
    expect(mailtoLink.getAttribute("href")).toContain("mailto:thestockbloc@gmail.com");
    expect(mailtoLink.getAttribute("href")).toContain("Alex%20Rivera");
  });
});
