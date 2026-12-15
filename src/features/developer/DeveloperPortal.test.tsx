import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import DeveloperPortal from "./DeveloperPortal";

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({
    user: null,
    loading: false,
  }),
}));

vi.mock("../../lib/firebase", () => ({
  db: {},
}));

describe("DeveloperPortal public access (no auth wall)", () => {
  it("renders canonical catalog, prices, and x402 walkthrough for logged-out visitors without Developer Authentication Required", () => {
    render(<DeveloperPortal onNavigateTab={vi.fn()} />);

    expect(screen.queryByText(/Developer Authentication Required/i)).toBeNull();
    expect(screen.getByText(/How x402 Pay-Per-Call Works/i)).toBeInTheDocument();

    // Canonical featured routes in catalog
    expect(screen.getByText("/api/v1/market/quote")).toBeInTheDocument();
    expect(screen.getByText("/api/v1/intelligence/changes")).toBeInTheDocument();
    expect(screen.getByText("/api/v1/intelligence/sb-score")).toBeInTheDocument();
    expect(screen.getByText("/api/v1/sec/analyst")).toBeInTheDocument();
    expect(screen.getByText("/api/v1/intelligence/earnings-pack")).toBeInTheDocument();
    expect(screen.getByText("/api/v1/signals/8k")).toBeInTheDocument();

    // Smart Money family
    expect(screen.getByText("/api/v1/data/sec")).toBeInTheDocument();
    expect(screen.getByText("/api/v1/data/insider")).toBeInTheDocument();
    expect(screen.getByText("/api/v1/data/congress")).toBeInTheDocument();

    // Free routes
    expect(screen.getByText("/api/v1/signals/daily-triggers")).toBeInTheDocument();
    expect(screen.getByText("/api/v1/receipts/verify")).toBeInTheDocument();
    expect(screen.getByText("/.well-known/receipts-pubkey.json")).toBeInTheDocument();
    expect(screen.getByText("/api/v1/marketplace/listings")).toBeInTheDocument();

    // Labs / experimental clearly labeled at bottom
    expect(screen.getByText(/Labs \/ experimental/i)).toBeInTheDocument();
    expect(screen.getByText("/api/v1/space/telemetry")).toBeInTheDocument();

    // Legacy account tools moved behind secondary link
    expect(screen.getByText(/Legacy Account Tools/i)).toBeInTheDocument();
  });
});
