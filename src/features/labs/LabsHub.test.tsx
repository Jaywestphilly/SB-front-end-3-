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

  it("renders a quiet Labs anchor link with the experimental note in the Footer", () => {
    const onSelectTab = vi.fn();
    render(
      <Footer
        onSelectTab={onSelectTab}
        onOpenLinktree={vi.fn()}
        onOpenDataStatus={vi.fn()}
      />
    );

    const labsLink = screen.getByRole("link", { name: /^labs$/i });
    expect(labsLink).toHaveAttribute("href", "/labs");
    expect(screen.getByText(new RegExp(LABS_NOTE.replace(/\./g, "\\.")))).toBeInTheDocument();

    fireEvent.click(labsLink);
    expect(onSelectTab).toHaveBeenCalledWith("labs");
  });
});
