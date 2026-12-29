import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { DysonSwarmHub } from "./DysonSwarmHub";

vi.mock("../../components/Starlink3DGlobe", () => ({
  Starlink3DGlobe: () => <div data-testid="mock-starlink-globe">Mock 3D Starlink Globe</div>,
}));

function mockFetchForDyson(overrides: Record<string, any> = {}) {
  const defaults: Record<string, { ok: boolean; status: number; json: any }> = {
    "/api/data/dyson": {
      ok: true,
      status: 200,
      json: {
        updated_at: "2026-12-28T12:00:00Z",
        source: "CelesTrak SATCAT + LL2",
        stale: false,
        fleet_metrics: {
          active_satellites: 7812,
          total_in_orbit: 8420,
          raising_or_partial: 608,
          decayed_historical: 512,
          latest_starlink_launch_date: "2026-12-24",
          inclination_breakdown: {
            shell53Deg: 5200,
            shell43Deg: 1800,
            polarSso97Deg: 412,
            otherOr33To70Deg: 400,
          },
        },
        next_launch: null,
      },
    },
    "/api/space/launches": {
      ok: true,
      status: 200,
      json: {
        upcoming: [],
        recent: [],
        asOf: "2026-12-28T12:00:00Z",
        source: "Launch Library 2",
        stale: false,
      },
    },
    "/api/space/starlink-status": {
      ok: true,
      status: 200,
      json: {
        totalInOrbit: 8420,
        operationalCount: 7812,
        raisingOrPartialCount: 608,
        decayedHistoricalCount: 512,
        latestLaunchDate: "2026-12-24",
        inclinationBreakdown: {
          shell53Deg: 5200,
          shell43Deg: 1800,
          polarSso97Deg: 412,
          otherOr33To70Deg: 400,
        },
        asOf: "2026-12-28T12:00:00Z",
        source: "CelesTrak SATCAT",
        stale: false,
      },
    },
    "/api/space/quotes": {
      ok: true,
      status: 200,
      json: {
        quotes: [
          {
            symbol: "RKLB",
            name: "Rocket Lab USA",
            role: "Small & Medium Launch / Neutron",
            price: 28.45,
            change: 1.15,
            changePercent: 4.21,
            lastUpdated: "2026-12-28T12:00:00Z",
            priceLabel: "$28.45",
            available: true,
          },
          {
            symbol: "CEG",
            name: "Constellation Energy",
            role: "Nuclear Baseload Power",
            price: 245.1,
            change: -2.0,
            changePercent: -0.81,
            lastUpdated: "2026-12-28T12:00:00Z",
            priceLabel: "$245.10",
            available: true,
          },
        ],
        asOf: "2026-12-28T12:00:00Z",
        unavailableTickers: [],
      },
    },
    "/api/v1/space/telemetry/sample": {
      ok: true,
      status: 200,
      json: {
        sample: true,
        endpoint: "/api/v1/space/telemetry",
        priceUsd: 0.05,
        starlinkConstellation: { operationalCount: 7812 },
      },
    },
    "/api/space/news": {
      ok: true,
      status: 200,
      json: [],
    },
  };

  const merged = { ...defaults, ...overrides };

  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    const key = Object.keys(merged).find((k) => url.startsWith(k));
    const cfg = key ? merged[key] : { ok: false, status: 404, json: {} };
    return {
      ok: cfg.ok,
      status: cfg.status,
      json: async () => cfg.json,
    } as Response;
  });
}

describe("DysonSwarmHub component", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders live CelesTrak SATCAT telemetry, clickable space equities opening the dossier, and agent API sample preview", async () => {
    mockFetchForDyson();
    const onSelectStock = vi.fn();
    const onSelectTab = vi.fn();

    render(<DysonSwarmHub onSelectStock={onSelectStock} onSelectTab={onSelectTab} />);

    expect(screen.getAllByText(/Dyson Swarm/i).length).toBeGreaterThan(0);

    await waitFor(() => {
      expect(screen.getByText("7,812")).toBeInTheDocument();
      expect(screen.getByText("8,420")).toBeInTheDocument();
    });

    const rklbCard = await screen.findByTestId("dyson-equity-card-RKLB");
    expect(rklbCard).toHaveTextContent("Small & Medium Launch / Neutron");
    fireEvent.click(rklbCard);
    expect(onSelectStock).toHaveBeenCalledTimes(1);
    expect(onSelectStock.mock.calls[0][0].symbol).toBe("RKLB");

    const agentToggle = screen.getByTestId("dyson-agent-api-toggle");
    fireEvent.click(agentToggle);
    expect(screen.getByTestId("dyson-agent-api-panel")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("dyson-load-sample-btn"));
    await waitFor(() => {
      const preview = screen.getByTestId("dyson-telemetry-sample-preview");
      expect(preview).toHaveTextContent("/api/v1/space/telemetry");
      expect(preview).toHaveTextContent("7812");
    });
  });

  it("renders honest Unavailable status instead of synthetic counts when space telemetry upstreams fail", async () => {
    mockFetchForDyson({
      "/api/data/dyson": { ok: false, status: 503, json: { error: "Upstream down" } },
      "/api/space/launches": { ok: false, status: 503, json: { error: "Upstream down" } },
      "/api/space/starlink-status": { ok: false, status: 503, json: { error: "Upstream down" } },
      "/api/space/quotes": { ok: false, status: 503, json: { error: "Upstream down" } },
    });

    render(<DysonSwarmHub />);

    await waitFor(() => {
      expect(screen.getAllByText(/Unavailable/i).length).toBeGreaterThan(0);
    });
    expect(document.body.textContent).not.toContain("6,480");
  });
});
