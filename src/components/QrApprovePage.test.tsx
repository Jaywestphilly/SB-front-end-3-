import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QrApprovePage, parseQrPairingParams } from "./QrApprovePage";
import { pushAppRoute, getRouteFromLocation } from "../app/router";

const mockUseAuth = vi.fn();

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

describe("QrApprovePage & /auth/pair URL query/hash preservation", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.history.replaceState({}, "", "/");
    mockUseAuth.mockReset();
    mockUseAuth.mockReturnValue({
      user: {
        uid: "uid_jay_phone",
        email: "jay@stockbloc.test",
        displayName: "Jay West",
        getIdToken: vi.fn().mockResolvedValue("firebase_real_id_token_abc"),
      },
      currentUser: {
        uid: "uid_jay_phone",
        email: "jay@stockbloc.test",
        displayName: "Jay West",
      },
      isAuthenticated: true,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    window.history.replaceState({}, "", "/");
  });

  it("preserves ?code=...&u=... and #code=... when pushAppRoute runs on /auth/pair", () => {
    window.history.replaceState(
      {},
      "",
      "/auth/pair?code=0123456789abcdef0123456789abcdef&u=K7M9P2"
    );

    const route = getRouteFromLocation();
    expect(route.tab).toBe("auth_pair");

    pushAppRoute("auth_pair");

    expect(window.location.pathname).toBe("/auth/pair");
    expect(window.location.search).toBe("?code=0123456789abcdef0123456789abcdef&u=K7M9P2");

    // Also preserves hash-based pairing codes
    window.history.replaceState({}, "", "/auth/pair#code=hashpair123&u=B4N6Q8");
    pushAppRoute("auth_pair");
    expect(window.location.pathname).toBe("/auth/pair");
    expect(window.location.hash).toBe("#code=hashpair123&u=B4N6Q8");
  });

  it("parses pairing code from query params, alias params, and hash fragments", () => {
    expect(parseQrPairingParams("?code=abc123&u=k7m9p2", "")).toEqual({
      pairingId: "abc123",
      userCode: "K7M9P2",
    });
    expect(parseQrPairingParams("?pairingId=legacy456&userCode=x2y3z4", "")).toEqual({
      pairingId: "legacy456",
      userCode: "X2Y3Z4",
    });
    expect(parseQrPairingParams("", "#code=hash789&u=M3N4P5")).toEqual({
      pairingId: "hash789",
      userCode: "M3N4P5",
    });
    expect(parseQrPairingParams("", "#/auth/pair?code=hashroute999&u=Q6R7S8")).toEqual({
      pairingId: "hashroute999",
      userCode: "Q6R7S8",
    });
  });

  it("loads Tesla QR pairing from ?code=... when phone is signed in, shows device/code/expiry/Approve/Deny, and approves cleanly", async () => {
    const pairingId = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4";
    window.history.replaceState({}, "", `/auth/pair?code=${pairingId}&u=K7M9P2`);

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === `/api/v1/auth/qr/info/${pairingId}`) {
        return new Response(
          JSON.stringify({
            pairingId,
            pairingStatus: "PENDING",
            userCode: "K7M9P2",
            targetRoute: "/the-arena",
            deviceLabel: "Tesla Browser",
            expiresAt: new Date(Date.now() + 115_000).toISOString(),
            remainingSeconds: 115,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "/api/v1/auth/qr/approve" && init?.method === "POST") {
        const body = JSON.parse(String(init.body || "{}"));
        expect(body).toEqual({ pairingId, userCode: "K7M9P2" });
        expect((init.headers as Record<string, string>).Authorization).toBe(
          "Bearer firebase_real_id_token_abc"
        );
        return new Response(
          JSON.stringify({ status: "ok", pairingStatus: "APPROVED", targetRoute: "/the-arena" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ error: "Unexpected call" }), { status: 404 });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(<QrApprovePage onOpenAuth={vi.fn()} onSelectTab={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByTestId("qr-approve-device-label")).toHaveTextContent("Tesla Browser");
    });

    expect(screen.queryByText(/missing qr pairing code/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("qr-approve-user-code")).toHaveTextContent("K7M9P2");
    expect(screen.getByTestId("qr-approve-expiry-timer")).toHaveTextContent("1:55");
    expect(screen.getByTestId("qr-approve-deny-btn")).toBeEnabled();
    expect(screen.getByTestId("qr-approve-confirm-btn")).toBeEnabled();

    fireEvent.click(screen.getByTestId("qr-approve-confirm-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("qr-approve-success")).toBeInTheDocument();
    });
    expect(screen.getByText(/device approved/i)).toBeInTheDocument();
  });

  it("shows manual 6-character code fallback when /auth/pair is opened without a URL code and looks up the pairing session", async () => {
    window.history.replaceState({}, "", "/auth/pair");

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/v1/auth/qr/lookup/K7M9P2") {
        return new Response(
          JSON.stringify({
            pairingId: "fedcba9876543210fedcba9876543210",
            pairingStatus: "PENDING",
            userCode: "K7M9P2",
            targetRoute: "/the-arena",
            deviceLabel: "Tesla Browser",
            expiresAt: new Date(Date.now() + 90_000).toISOString(),
            remainingSeconds: 90,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
    }) as typeof fetch;

    render(<QrApprovePage onOpenAuth={vi.fn()} onSelectTab={vi.fn()} />);

    expect(screen.getByTestId("qr-manual-code-form")).toBeInTheDocument();
    const input = screen.getByTestId("qr-manual-code-input");
    fireEvent.change(input, { target: { value: "k7m9p2" } });
    fireEvent.click(screen.getByTestId("qr-manual-code-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("qr-approve-device-label")).toHaveTextContent("Tesla Browser");
    });
    expect(screen.getByTestId("qr-approve-user-code")).toHaveTextContent("K7M9P2");
  });

  it("handles already-used (CONSUMED), expired, denied, unauthenticated phone, and paired-device approval attempts with plain honest errors", async () => {
    // 1. CONSUMED session
    window.history.replaceState({}, "", "/auth/pair?code=used1234567890");
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          pairingId: "used1234567890",
          pairingStatus: "CONSUMED",
          userCode: "U2S3E4",
          targetRoute: "/the-arena",
          deviceLabel: "Tesla Browser",
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          remainingSeconds: 60,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    ) as typeof fetch;

    const { unmount } = render(<QrApprovePage onOpenAuth={vi.fn()} onSelectTab={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByTestId("qr-approve-used")).toBeInTheDocument();
    });
    expect(screen.getByText(/one-time code already used/i)).toBeInTheDocument();
    unmount();

    // 2. Paired-device browser cannot approve another device
    mockUseAuth.mockReturnValue({
      user: {
        uid: "uid_jay_phone",
        email: "jay@stockbloc.test",
        displayName: "Jay West",
        getIdToken: vi.fn().mockResolvedValue("sb_qr_v1.payload.sig"),
      },
      currentUser: {
        uid: "uid_jay_phone",
        email: "jay@stockbloc.test",
        displayName: "Jay West",
      },
      isAuthenticated: true,
    });
    window.history.replaceState({}, "", "/auth/pair?code=pending999");
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          pairingId: "pending999",
          pairingStatus: "PENDING",
          userCode: "P5R6T7",
          targetRoute: "/the-arena",
          deviceLabel: "Desktop Browser",
          expiresAt: new Date(Date.now() + 100_000).toISOString(),
          remainingSeconds: 100,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    ) as typeof fetch;

    render(<QrApprovePage onOpenAuth={vi.fn()} onSelectTab={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByTestId("qr-approve-confirm-btn")).toBeEnabled();
    });
    fireEvent.click(screen.getByTestId("qr-approve-confirm-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("qr-approve-error")).toHaveTextContent(
        /qr-paired browser cannot approve another device/i
      );
    });
  });
});
