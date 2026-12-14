import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LabsHub } from "./LabsHub";
import { Footer } from "../../components/Footer";
import { LABS_MODULES, LABS_NOTE } from "./labsCatalog";

describe("LabsHub and Footer Labs navigation", () => {
  it("renders real anchor links for every Labs module and displays the exact experimental note", () => {
    const onSelectTab = vi.fn();
    render(<LabsHub onSelectTab={onSelectTab} />);

    expect(screen.getByText(LABS_NOTE)).toBeInTheDocument();

    for (const mod of LABS_MODULES) {
      const link = screen.getByRole("link", { name: new RegExp(mod.title, "i") });
      expect(link).toHaveAttribute("href", mod.path);
    }

    const dysonLink = screen.getByRole("link", {
      name: /dyson swarm & orbital telemetry/i,
    });
    expect(dysonLink).toHaveAttribute("href", "/labs/dyson-swarm");
    fireEvent.click(dysonLink);
    expect(onSelectTab).toHaveBeenCalledWith("dyson_swarm");
  });

  it("matches live /.well-known/x402 manifest pricing on Labs cards and omits prices for unpriced modules", () => {
    render(<LabsHub onSelectTab={vi.fn()} />);

    const dysonCard = screen.getByRole("link", { name: /dyson swarm & orbital telemetry/i });
    expect(dysonCard.textContent).toContain("/api/v1/space/telemetry");
    expect(dysonCard.textContent).toContain("$0.05");

    const forecastsCard = screen.getByRole("link", { name: /brier forecasts/i });
    expect(forecastsCard.textContent).toContain("/api/v1/intelligence/forecasts");
    expect(forecastsCard.textContent).toContain("$0.05");

    const backtestCard = screen.getByRole("link", { name: /strategy backtest/i });
    expect(backtestCard.textContent).toContain("/api/v1/agent/strategy/evaluate");
    expect(backtestCard.textContent).toContain("$0.10");

    const researchCard = screen.getByRole("link", { name: /research memos/i });
    expect(researchCard.textContent).toContain("/api/v1/intelligence/research");
    expect(researchCard.textContent).toContain("$0.10");

    // Satellite Radar and Agent Arena have no priced x402 endpoint
    const satCard = screen.getByRole("link", { name: /orbital satellite & grid radar/i });
    expect(satCard.textContent).not.toContain("$0.");

    const arenaCard = screen.getByRole("link", { name: /agent arena & leaderboard/i });
    expect(arenaCard.textContent).not.toContain("$0.");

    // Stale $0.02 pricing must never appear on Labs cards
    expect(document.body.textContent).not.toContain("$0.02");
  });

  it("renders real anchor links for About & Manifesto, Labs, Terms, and Privacy in the Footer", () => {
    const onSelectTab = vi.fn();
    render(
      <Footer
        onSelectTab={onSelectTab}
        onOpenLinktree={vi.fn()}
        onOpenDataStatus={vi.fn()}
      />
    );

    const aboutLink = screen.getByRole("link", { name: /about & manifesto/i });
    expect(aboutLink).toHaveAttribute("href", "/about");

    const labsLink = screen.getByRole("link", { name: /^labs$/i });
    expect(labsLink).toHaveAttribute("href", "/labs");
    expect(screen.getByText(new RegExp(LABS_NOTE.replace(/\./g, "\\.")))).toBeInTheDocument();

    fireEvent.click(labsLink);
    expect(onSelectTab).toHaveBeenCalledWith("labs");
  });
});
