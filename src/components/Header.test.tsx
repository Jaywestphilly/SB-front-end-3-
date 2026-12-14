import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { Header } from "./Header";

describe("Header cleanup and visible live data status button", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows SEC DELAYED directly in the visible header when sec is stale and opens data status on click", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          market: {
            status: "fresh",
            stale: false,
            data_age_seconds: 10,
            updated_at: "2026-12-14T14:29:50Z",
          },
          sec: {
            status: "stale",
            stale: true,
            data_age_seconds: 90000,
            updated_at: "2026-12-13T10:00:00Z",
          },
          server_time: "2026-12-14T14:30:00Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const onOpenDataStatus = vi.fn();
    render(
      <Header
        onOpenSearch={vi.fn()}
        onOpenAiAssistant={vi.fn()}
        onOpenLinktree={vi.fn()}
        onOpenShare={vi.fn()}
        onOpenAuth={vi.fn()}
        onOpenDataStatus={onOpenDataStatus}
        onSelectTab={vi.fn()}
      />
    );

    expect(screen.queryByText(/agents\s*\(24h\)/i)).not.toBeInTheDocument();

    const statusBtn = await waitFor(() =>
      screen.getByRole("button", { name: /data feed status: sec delayed/i })
    );
    expect(statusBtn).toBeInTheDocument();
    expect(statusBtn.parentElement?.className).not.toContain("hidden");
    expect(screen.queryByText(/just now/i)).not.toBeInTheDocument();

    fireEvent.click(statusBtn);
    expect(onOpenDataStatus).toHaveBeenCalledTimes(1);
  });

  it("does not show JUST NOW when sec timestamp is 9 minutes old even though both sources are fresh", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          market: {
            status: "fresh",
            stale: false,
            data_age_seconds: 3,
            updated_at: "2026-12-14T13:51:43Z",
          },
          sec: {
            status: "fresh",
            stale: false,
            data_age_seconds: 571,
            updated_at: "2026-12-14T13:42:15Z",
          },
          server_time: "2026-12-14T13:51:46Z",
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
      expect(screen.getByText(/LIVE · 9M AGO/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/just now/i)).not.toBeInTheDocument();
  });

  it("shows LIVE · JUST NOW only when both market and sec timestamps are within 60 seconds", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          market: {
            status: "fresh",
            stale: false,
            data_age_seconds: 10,
            updated_at: "2026-12-14T14:29:50Z",
          },
          sec: {
            status: "fresh",
            stale: false,
            data_age_seconds: 25,
            updated_at: "2026-12-14T14:29:35Z",
          },
          server_time: "2026-12-14T14:30:00Z",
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
      expect(screen.getByText(/LIVE · JUST NOW/i)).toBeInTheDocument();
    });
  });
});
