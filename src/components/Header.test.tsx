import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { Header } from "./Header";

describe("Header cleanup and live data status wiring", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not render the 5 AGENTS (24H) counter and surfaces stale core data plainly", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          market: {
            status: "stale",
            stale: true,
            data_age_seconds: 1800,
            updated_at: "2026-12-14T10:00:00Z",
          },
          sec: {
            status: "live",
            stale: false,
            data_age_seconds: 25,
            updated_at: "2026-12-14T10:29:35Z",
          },
          server_time: "2026-12-14T10:30:00Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(
      <Header
        onOpenSearch={vi.fn()}
        onOpenAiAssistant={vi.fn()}
        onOpenLinktree={vi.fn()}
        onOpenShare={vi.fn()}
        onOpenAuth={vi.fn()}
        onOpenDataStatus={vi.fn()}
        onSelectTab={vi.fn()}
      />
    );

    expect(screen.queryByText(/agents\s*\(24h\)/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/market data stale/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/live\s*·\s*just now/i)).not.toBeInTheDocument();
  });

  it("shows LIVE · JUST NOW when market and sec core sources are fresh", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          market: {
            status: "live",
            stale: false,
            data_age_seconds: 12,
            updated_at: new Date().toISOString(),
          },
          sec: {
            status: "live",
            stale: false,
            data_age_seconds: 20,
            updated_at: new Date().toISOString(),
          },
          server_time: new Date().toISOString(),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(
      <Header
        onOpenSearch={vi.fn()}
        onOpenAiAssistant={vi.fn()}
        onOpenLinktree={vi.fn()}
        onOpenShare={vi.fn()}
        onOpenAuth={vi.fn()}
        onOpenDataStatus={vi.fn()}
        onSelectTab={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/live\s*·\s*just now/i)).toBeInTheDocument();
    });
  });
});
