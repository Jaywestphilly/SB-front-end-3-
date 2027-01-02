import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { Header } from "./Header";
import { DataStatusPanel } from "./DataStatusPanel";

describe("Header reliability status indicator and DataStatusPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows 'SEC data delayed' plainly without green styling when SEC is stale and opens data status on click", async () => {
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
            status: "delayed",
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
      screen.getByRole("button", { name: /data feed status: sec data delayed/i })
    );
    expect(statusBtn).toBeInTheDocument();
    expect(statusBtn.getAttribute("data-status-severity")).toBe("delayed");
    expect(statusBtn.className).not.toContain("#00ff9d");
    expect(statusBtn.className).not.toContain("emerald");
    expect(statusBtn.parentElement?.className).not.toContain("hidden");
    expect(screen.queryByText(/just now/i)).not.toBeInTheDocument();

    fireEvent.click(statusBtn);
    expect(onOpenDataStatus).toHaveBeenCalledTimes(1);
  });

  it("does not put a delayed Senate disclosure in the header when market and SEC are fresh", async () => {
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
            data_age_seconds: 600,
            updated_at: "2026-12-14T14:20:00Z",
          },
          sources: {
            sec_13f: {
              status: "fresh",
              stale: false,
              last_successful_fetch: "2026-12-14T14:20:00Z",
            },
            form4_insider: {
              status: "fresh",
              stale: false,
              last_successful_fetch: "2026-12-14T14:25:00Z",
            },
            house_disclosures: {
              status: "fresh",
              stale: false,
              chamberStatus: "available",
              last_successful_fetch: "2026-12-14T14:25:00Z",
            },
            senate_disclosures: {
              status: "delayed",
              stale: true,
              chamberStatus: "unavailable",
              last_successful_fetch: "2026-12-14T01:00:00Z",
            },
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

    const statusBtn = await waitFor(() =>
      screen.getByRole("button", {
        name: /data feed status: sec data updated/i,
      })
    );
    expect(statusBtn.getAttribute("data-status-severity")).toBe("fresh");
    expect(statusBtn.textContent).not.toMatch(/Senate|unavailable/i);
    expect(statusBtn.className).not.toContain("#00ff9d");
  });

  it("shows one quiet line 'SEC data updated 9 min ago' and never 'just now' when sec timestamp is 9 minutes old", async () => {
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
      expect(screen.getByText(/SEC data updated 9 min ago/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/just now/i)).not.toBeInTheDocument();
  });

  it("shows 'SEC data updated just now' only when timestamps are genuinely within 60 seconds", async () => {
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
      expect(screen.getByText(/SEC data updated just now/i)).toBeInTheDocument();
    });
  });

  it("renders DataStatusPanel with per-source statuses and never shows green badges for delayed or unavailable sources", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          market: {
            status: "fresh",
            stale: false,
            source: "Yahoo Finance",
            updated_at: "2026-12-14T14:29:50Z",
          },
          sec: {
            status: "fresh",
            stale: false,
            source: "SEC EDGAR",
            updated_at: "2026-12-14T14:15:00Z",
          },
          news: {
            status: "delayed",
            stale: true,
            source: "Financial News RSS",
            updated_at: "2026-12-14T09:00:00Z",
          },
          dyson: {
            status: "fresh",
            stale: false,
            source: "CelesTrak SATCAT",
            updated_at: "2026-12-14T14:00:00Z",
          },
          sources: {
            sec_13f: {
              status: "fresh",
              stale: false,
              source: "SEC EDGAR Form 13F-HR",
              last_successful_fetch: "2026-12-14T14:15:00Z",
            },
            form4_insider: {
              status: "unavailable",
              stale: true,
              source: "SEC EDGAR Form 4",
              last_successful_fetch: null,
            },
            house_disclosures: {
              status: "fresh",
              stale: false,
              source: "U.S. House Clerk PTR",
              chamberStatus: "available",
              last_successful_fetch: "2026-12-14T14:10:00Z",
            },
            senate_disclosures: {
              status: "unavailable",
              stale: true,
              source: "U.S. Senate eFD PTR",
              chamberStatus: "unavailable",
              last_successful_fetch: null,
            },
          },
          server_time: "2026-12-14T14:30:00Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(<DataStatusPanel isOpen={true} onClose={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText("13F Institutional Holdings")).toBeInTheDocument();
      expect(screen.getByText("Form 4 Insider Trades")).toBeInTheDocument();
      expect(screen.getByText("House Disclosures")).toBeInTheDocument();
      expect(screen.getByText("Senate Disclosures")).toBeInTheDocument();
    });

    const delayedBadges = document.querySelectorAll('[data-feed-status="delayed"]');
    const unavailableBadges = document.querySelectorAll('[data-feed-status="unavailable"]');
    expect(delayedBadges.length).toBeGreaterThanOrEqual(1);
    expect(unavailableBadges.length).toBeGreaterThanOrEqual(2);

    for (const badge of [...Array.from(delayedBadges), ...Array.from(unavailableBadges)]) {
      expect(badge.className).not.toContain("emerald");
      expect(badge.className).not.toContain("green");
    }

    expect(screen.getAllByText(/Not fetched in this process/i).length).toBeGreaterThanOrEqual(2);
  });

  it("does not flag un-fetched on-demand Senate disclosures or Form 4 insider feeds in the homepage header pill while keeping exact UNAVAILABLE status visible in DataStatusPanel", async () => {
    const payload = {
      market: {
        status: "fresh",
        stale: false,
        source: "Yahoo Finance",
        data_age_seconds: 12,
        updated_at: "2026-12-29T06:00:00Z",
      },
      sec: {
        status: "fresh",
        stale: false,
        source: "SEC EDGAR",
        data_age_seconds: 120,
        updated_at: "2026-12-29T05:58:12Z",
      },
      sources: {
        sec_13f: {
          status: "fresh",
          stale: false,
          source: "SEC EDGAR Form 13F-HR",
          attempted: true,
          last_successful_fetch: "2026-12-29T05:50:00Z",
        },
        form4_insider: {
          status: "unavailable",
          stale: true,
          source: "SEC EDGAR Form 4",
          attempted: false,
          last_attempt_at: null,
          last_successful_fetch: null,
        },
        house_disclosures: {
          status: "fresh",
          stale: false,
          source: "U.S. House Clerk PTR",
          chamberStatus: "available",
          attempted: true,
          last_successful_fetch: "2026-12-29T05:50:00Z",
        },
        senate_disclosures: {
          status: "unavailable",
          stale: true,
          source: "U.S. Senate eFD PTR",
          chamberStatus: "unavailable",
          attempted: false,
          last_attempt_at: null,
          last_successful_fetch: null,
        },
      },
      server_time: "2026-12-29T06:00:12Z",
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
    );

    render(
      <>
        <Header
          onOpenSearch={vi.fn()}
          onOpenAiAssistant={vi.fn()}
          onOpenLinktree={vi.fn()}
          onOpenShare={vi.fn()}
          onOpenAuth={vi.fn()}
          onOpenDataStatus={vi.fn()}
          onSelectTab={vi.fn()}
        />
        <DataStatusPanel isOpen={true} onClose={vi.fn()} />
      </>
    );

    // Header pill must NOT falsely alarm with "Senate & Form 4 unavailable"
    const statusBtn = await waitFor(() =>
      screen.getByRole("button", {
        name: /data feed status: sec data updated 2 min ago/i,
      })
    );
    expect(statusBtn.getAttribute("data-status-severity")).toBe("fresh");
    expect(statusBtn.textContent).not.toMatch(/Senate|Form 4|unavailable/i);

    // Exact per-source status MUST remain honestly UNAVAILABLE in DataStatusPanel (never faked fresh)
    await waitFor(() => {
      expect(screen.getByText("Form 4 Insider Trades")).toBeInTheDocument();
      expect(screen.getByText("Senate Disclosures")).toBeInTheDocument();
    });
    const unavailableBadges = document.querySelectorAll('[data-feed-status="unavailable"]');
    expect(unavailableBadges.length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Not fetched in this process/i).length).toBeGreaterThanOrEqual(2);
  });

  it("keeps requested Senate and Form 4 failures out of the header when market and SEC are fresh", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          market: {
            status: "fresh",
            stale: false,
            data_age_seconds: 12,
            updated_at: "2026-12-29T06:00:00Z",
          },
          sec: {
            status: "fresh",
            stale: false,
            data_age_seconds: 120,
            updated_at: "2026-12-29T05:58:12Z",
          },
          sources: {
            form4_insider: {
              status: "unavailable",
              stale: true,
              attempted: true,
              last_attempt_at: "2026-12-29T05:59:00Z",
              last_error: "SEC Form 4 upstream 503",
              last_successful_fetch: null,
            },
            senate_disclosures: {
              status: "unavailable",
              stale: true,
              chamberStatus: "unavailable",
              attempted: true,
              last_attempt_at: "2026-12-29T05:59:00Z",
              last_error: "Senate eFD timeout",
              last_successful_fetch: null,
            },
          },
          server_time: "2026-12-29T06:00:12Z",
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

    const statusBtn = await waitFor(() =>
      screen.getByRole("button", {
        name: /data feed status: sec data updated 2 min ago/i,
      })
    );
    expect(statusBtn.getAttribute("data-status-severity")).toBe("fresh");
    expect(statusBtn.textContent).not.toMatch(/Senate|Form 4|unavailable/i);
  });

  it("does not contradict fresh SEC and Market timestamps with 'News feed delayed' in the header while keeping News honestly delayed in DataStatusPanel", async () => {
    const payload = {
      market: {
        status: "fresh",
        stale: false,
        source: "Yahoo Finance",
        data_age_seconds: 8,
        updated_at: "2026-12-29T06:00:04Z",
      },
      sec: {
        status: "fresh",
        stale: false,
        source: "SEC EDGAR",
        data_age_seconds: 180,
        updated_at: "2026-12-29T05:57:12Z",
      },
      news: {
        status: "delayed",
        stale: true,
        source: "Financial News RSS",
        data_age_seconds: 14400,
        updated_at: "2026-12-29T02:00:12Z",
      },
      server_time: "2026-12-29T06:00:12Z",
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
    );

    render(
      <>
        <Header
          onOpenSearch={vi.fn()}
          onOpenAiAssistant={vi.fn()}
          onOpenLinktree={vi.fn()}
          onOpenShare={vi.fn()}
          onOpenAuth={vi.fn()}
          onOpenDataStatus={vi.fn()}
          onSelectTab={vi.fn()}
        />
        <DataStatusPanel isOpen={true} onClose={vi.fn()} />
      </>
    );

    const statusBtn = await waitFor(() =>
      screen.getByRole("button", {
        name: /data feed status: sec data updated 3 min ago/i,
      })
    );
    expect(statusBtn.getAttribute("data-status-severity")).toBe("fresh");
    expect(statusBtn.textContent).not.toMatch(/News feed delayed|unavailable/i);

    await waitFor(() => {
      const delayedBadges = document.querySelectorAll('[data-feed-status="delayed"]');
      expect(delayedBadges.length).toBeGreaterThanOrEqual(1);
    });
  });
});

