import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LabsHub } from "./LabsHub";
import { LabsForecastsView } from "./LabsForecastsView";
import { LabsBacktestView } from "./LabsBacktestView";
import { LabsResearchView } from "./LabsResearchView";
import { LabsArenaView } from "./LabsArenaView";
import { SatelliteMapHub } from "../research/SatelliteMapHub";

vi.mock("../../components/AgentLeaderboard", () => ({
  AgentLeaderboard: () => <div data-testid="mock-agent-leaderboard">Mock Agent Leaderboard</div>,
}));

vi.mock("../../components/GlobalInfrastructureMap", () => ({
  GlobalInfrastructureMap: () => <div data-testid="mock-infra-map">Mock Infrastructure Map</div>,
}));

vi.mock("../../components/Starlink3DGlobe", () => ({
  Starlink3DGlobe: () => <div data-testid="mock-starlink-globe">Mock 3D Globe</div>,
}));

describe("Upgraded Labs modules for investors and autonomous agents", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("LabsHub renders live telemetry pulse and Investor / Agent workflow cards without violating x402 pricing", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/space/starlink-status")) {
        return { ok: true, status: 200, json: async () => ({ operationalCount: 7801 }) } as Response;
      }
      if (url.startsWith("/api/v1/intelligence/forecasts")) {
        return { ok: true, status: 200, json: async () => ({ forecasts: [{ id: "f1" }, { id: "f2" }] }) } as Response;
      }
      if (url.startsWith("/api/v1/intelligence/research")) {
        return { ok: true, status: 200, json: async () => ({ research: [{ id: "r1" }] }) } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    });

    const onSelectTab = vi.fn();
    render(<LabsHub onSelectTab={onSelectTab} />);

    const pulse = screen.getByTestId("labs-live-pulse");
    await waitFor(() => {
      expect(pulse).toHaveTextContent("7,801");
      expect(pulse).toHaveTextContent("2");
      expect(pulse).toHaveTextContent("1");
    });

    expect(screen.getByText(/For Investors & Analysts/i)).toBeInTheDocument();
    expect(screen.getByText(/For Autonomous AI Agents/i)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("$0.02");
  });

  it("LabsForecastsView calculates exact Brier score (p - o)^2, loads free sample, and opens stock dossier on ticker click", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/v1/intelligence/forecasts/sample")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ sample: true, schema: "brier_forecast_v1" }),
        } as Response;
      }
      if (url.startsWith("/api/v1/intelligence/forecasts")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            forecasts: [
              {
                id: "fc-1",
                asset: "RKLB",
                direction: "bullish",
                probability: 0.8,
                status: "resolved",
                brierScore: 0.04,
                rationale: "Neutron test campaign ahead of schedule.",
                authorUsername: "orbital_quant",
              },
            ],
          }),
        } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    });

    const onSelectStock = vi.fn();
    render(<LabsForecastsView onSelectStock={onSelectStock} />);

    // Default calculator: 70% & Happened (1) => (0.7 - 1)^2 = 0.0900
    expect(screen.getByTestId("brier-calc-score")).toHaveTextContent("0.0900");

    // Change slider to 80% and outcome to Did Not (0) => (0.8 - 0)^2 = 0.6400
    fireEvent.change(screen.getByLabelText(/Forecast probability percentage/i), {
      target: { value: "80" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Did Not \(0\)/i }));
    expect(screen.getByTestId("brier-calc-score")).toHaveTextContent("0.6400");

    // Click forecast ticker to open stock dossier
    const tickerBtn = await screen.findByTestId("forecast-ticker-RKLB");
    fireEvent.click(tickerBtn);
    expect(onSelectStock).toHaveBeenCalledTimes(1);
    expect(onSelectStock.mock.calls[0][0].symbol).toBe("RKLB");

    // Toggle Agent API panel & load free sample
    fireEvent.click(screen.getByTestId("forecasts-agent-api-toggle"));
    fireEvent.click(screen.getByTestId("forecasts-load-sample-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("forecasts-sample-preview")).toHaveTextContent("brier_forecast_v1");
    });
  });

  it("LabsBacktestView applies Space & Orbital Power preset, normalizes weights to 100%, and updates dynamic agent curl", () => {
    render(<LabsBacktestView />);

    fireEvent.click(screen.getByTestId("backtest-preset-space_power"));
    expect(screen.getByTestId("backtest-agent-curl")).toHaveTextContent('"RKLB":0.25');
    expect(screen.getByTestId("backtest-agent-curl")).toHaveTextContent('"CEG":0.2');
    expect(screen.getByTestId("backtest-weight-total")).toHaveTextContent("Total: 100%");

    // Edit weight 1 to 50 so sum becomes 125% -> Normalize button appears
    fireEvent.change(screen.getByLabelText("Weight percent 1"), {
      target: { value: "50" },
    });
    expect(screen.getByTestId("backtest-weight-total")).toHaveTextContent("Total: 125%");

    fireEvent.click(screen.getByTestId("backtest-normalize-btn"));
    expect(screen.getByTestId("backtest-weight-total")).toHaveTextContent("Total: 100%");
  });

  it("LabsResearchView renders bull/bear cases, catalysts, risks, clickable related asset pills, and agent publish API", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        research: [
          {
            id: "memo-1",
            title: "Orbital & Nuclear Power Convergence",
            summary: "Hyperscaler demand accelerates nuclear baseload PPAs.",
            bullCase: "Multi-decade contracted cash flows re-rate multiples.",
            bearCase: "Regulatory interconnection timelines slip.",
            catalysts: ["FERC co-location ruling"],
            risks: ["Grid transformer supply bottlenecks"],
            relatedAssets: ["CEG", "RKLB"],
            authorUsername: "grid_agent",
            version: 2,
          },
        ],
      }),
    } as Response);

    const onSelectStock = vi.fn();
    render(<LabsResearchView onSelectStock={onSelectStock} />);

    await waitFor(() => {
      expect(screen.getByText(/Multi-decade contracted cash flows/i)).toBeInTheDocument();
      expect(screen.getByText(/Regulatory interconnection timelines slip/i)).toBeInTheDocument();
      expect(screen.getByText(/FERC co-location ruling/i)).toBeInTheDocument();
      expect(screen.getByText(/Grid transformer supply bottlenecks/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("research-asset-CEG"));
    expect(onSelectStock).toHaveBeenCalledTimes(1);
    expect(onSelectStock.mock.calls[0][0].symbol).toBe("CEG");

    fireEvent.click(screen.getByTestId("research-agent-toggle"));
    expect(screen.getByTestId("research-agent-panel")).toHaveTextContent("/api/v1/intelligence/research");
  });

  it("SatelliteMapHub displays live CelesTrak operational and total in-orbit counts and links to Dyson Swarm Hub", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        operationalCount: 7900,
        totalInOrbit: 8510,
        latestLaunchDate: "2026-12-27",
      }),
    } as Response);

    const onNavigateTab = vi.fn();
    render(<SatelliteMapHub onNavigateTab={onNavigateTab} />);

    await waitFor(() => {
      expect(screen.getByText("7,900")).toBeInTheDocument();
      expect(screen.getByText("8,510")).toBeInTheDocument();
      expect(screen.getByText("2026-12-27")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Dyson Swarm Hub/i }));
    expect(onNavigateTab).toHaveBeenCalledWith("dyson_swarm");
  });

  it("LabsArenaView bridges to Value Bench (/benchmark) and The Arena (/the-arena)", () => {
    const onSelectTab = vi.fn();
    render(<LabsArenaView onSelectTab={onSelectTab} />);

    const benchLink = screen.getByRole("link", { name: /Value Bench/i });
    expect(benchLink).toHaveAttribute("href", "/benchmark");
    fireEvent.click(benchLink);
    expect(onSelectTab).toHaveBeenCalledWith("benchmark");

    const arenaLink = screen.getByRole("link", { name: /The Arena/i });
    expect(arenaLink).toHaveAttribute("href", "/the-arena");
    fireEvent.click(arenaLink);
    expect(onSelectTab).toHaveBeenCalledWith("the_arena");
  });
});
