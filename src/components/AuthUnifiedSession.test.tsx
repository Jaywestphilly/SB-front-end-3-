import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";

type AuthListener = (user: any) => void;

const firebaseAuthMocks = vi.hoisted(() => {
  let currentUser: any = null;
  const listeners = new Set<AuthListener>();

  const emitAuthUser = (user: any) => {
    currentUser = user;
    firebaseAuthMocks.authObj.currentUser = user;
    for (const cb of Array.from(listeners)) {
      cb(user);
    }
  };

  return {
    authObj: { currentUser: null as any },
    emitAuthUser,
    resetAuth: () => {
      currentUser = null;
      firebaseAuthMocks.authObj.currentUser = null;
      listeners.clear();
    },
    onAuthStateChanged: vi.fn((_auth: any, cb: AuthListener) => {
      listeners.add(cb);
      cb(currentUser);
      return () => {
        listeners.delete(cb);
      };
    }),
    getRedirectResult: vi.fn(async () => null as any),
    signInWithPopup: vi.fn(),
    signInWithRedirect: vi.fn(),
    signInWithEmailAndPassword: vi.fn(),
    createUserWithEmailAndPassword: vi.fn(),
    getAdditionalUserInfo: vi.fn(() => ({ isNewUser: false })),
    signOut: vi.fn(async () => {
      emitAuthUser(null);
    }),
  };
});

vi.mock("firebase/auth", () => ({
  getAuth: vi.fn(() => firebaseAuthMocks.authObj),
  GoogleAuthProvider: vi.fn(function GoogleAuthProviderMock() {}),
  OAuthProvider: vi.fn(function OAuthProviderMock() {
    return { addScope: vi.fn() };
  }),
  browserLocalPersistence: {},
  setPersistence: vi.fn(async () => {}),
  onAuthStateChanged: firebaseAuthMocks.onAuthStateChanged,
  getRedirectResult: firebaseAuthMocks.getRedirectResult,
  signInWithPopup: firebaseAuthMocks.signInWithPopup,
  signInWithRedirect: firebaseAuthMocks.signInWithRedirect,
  signInWithEmailAndPassword: firebaseAuthMocks.signInWithEmailAndPassword,
  createUserWithEmailAndPassword: firebaseAuthMocks.createUserWithEmailAndPassword,
  getAdditionalUserInfo: firebaseAuthMocks.getAdditionalUserInfo,
  signOut: firebaseAuthMocks.signOut,
}));

vi.mock("firebase/firestore", () => ({
  getFirestore: vi.fn(() => ({})),
  doc: vi.fn((_db: any, col: string, id: string) => ({ col, id })),
  getDoc: vi.fn(async () => ({ exists: () => false, data: () => ({}) })),
  setDoc: vi.fn(async () => {}),
  collection: vi.fn(),
  getDocs: vi.fn(async () => ({ docs: [] })),
}));

vi.mock("../lib/firebase", async () => {
  const actual = await vi.importActual<typeof import("../lib/firebase")>("../lib/firebase");
  return {
    ...actual,
    auth: firebaseAuthMocks.authObj,
  };
});

import { AuthProvider, useAuth } from "../contexts/AuthContext";
import { AuthModal } from "./AuthModal";
import { TheArenaHub } from "../features/arena/TheArenaHub";

function SiteAuthBadge() {
  const { isAuthenticated, currentUser } = useAuth();
  return (
    <div data-testid="site-auth-badge">
      {isAuthenticated ? `SITE:${currentUser?.email}:${currentUser?.providerId}` : "SITE:GUEST"}
    </div>
  );
}

function createMockArenaFetch(options: { failFirst401?: boolean } = {}) {
  let profileCalls = 0;
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers || {});
    const authHeader = headers.get("Authorization") || "";

    if (url.includes("/api/v1/arena/profile/me")) {
      profileCalls += 1;
      if (options.failFirst401 && profileCalls === 1) {
        return new Response(
          JSON.stringify({ status: "error", code: "INVALID_TOKEN", error: "Expired token" }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        );
      }
      if (!authHeader.startsWith("Bearer ")) {
        return new Response(JSON.stringify({ status: "error", code: "UNAUTHORIZED" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          status: "ok",
          simulationOnly: true,
          rank: 1,
          profile: {
            participantId: "human__uid_jay",
            participantType: "human",
            handle: "Jaywestphilly",
            bestSbIq: 62,
            avgSbIq: 62,
            bestGrade: "B",
            avgStopUsagePct: 100,
            bestDrawdownPct: 1.4,
            verifiedRunsCount: 3,
            scenariosCleared: ["breakout-trap"],
            bestRunId: "arun_jay_1",
            latestReceiptId: "rcpt_jay_ed25519_001",
            claimedClientRunIds: [],
            updatedAt: new Date().toISOString(),
          },
          recentRuns: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (url.includes("/api/v1/arena/daily")) {
      return new Response(
        JSON.stringify({
          status: "ok",
          simulationOnly: true,
          dateUtc: "2026-12-27",
          resetAtUtc: "2026-12-28T00:00:00.000Z",
          challenge: {
            scenarioId: "daily-2026-12-27",
            mode: "daily",
            tierId: "easy",
            levelNumber: null,
            title: "Daily Tape Check",
            subtitle: "Simulated session",
            seed: 424242,
            dailyDateUtc: "2026-12-27",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        status: "ok",
        simulationOnly: true,
        board: "human",
        scenarioId: "all",
        totalParticipants: 1,
        entries: [
          {
            rank: 1,
            participantId: "human__uid_jay",
            participantType: "human",
            handle: "Jaywestphilly",
            modelLabel: null,
            verifiedSbIq: 62,
            avgSbIq: 62,
            grade: "B",
            stopUsagePct: 100,
            maxDrawdownPct: 1.4,
            endingEquity: 10420,
            netPnlPct: 4.2,
            verifiedRunsCount: 3,
            scenariosClearedCount: 1,
            bestRunId: "arun_jay_1",
            receiptId: "rcpt_jay_ed25519_001",
            achievedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
        rankingPolicy: {
          primaryMetric: "verified_sb_iq",
          rankedByEquity: false,
          disciplineCapMaxSbIq: 62,
          summary: "Ranked by verified SB IQ, not equity.",
        },
        agentPolicy: {
          dailyFreeRunsPerAgent: 5,
          dailyFreeRunsPerIp: 10,
          requiresX402Payment: false,
          submitEndpoint: "/api/v1/arena/agent/runs",
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  });
}

describe("Unified Firebase Auth State (Site + The Arena)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    firebaseAuthMocks.resetAuth();
    vi.clearAllMocks();
    window.history.replaceState({}, "", "/the-arena");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shares one Firebase Auth state for Google sign-in on /the-arena, closes modal without leaving /the-arena, and loads @Jaywestphilly Rank #1 SB IQ 62", async () => {
    const fetchMock = createMockArenaFetch({ failFirst401: true });
    vi.stubGlobal("fetch", fetchMock);

    const getIdTokenMock = vi.fn(async (forceRefresh?: boolean) =>
      forceRefresh ? "fresh-google-token" : "stale-google-token"
    );
    const googleUser = {
      uid: "uid_jay",
      displayName: "Jay West",
      email: "jay@stockbloc.app",
      photoURL: null,
      providerData: [{ providerId: "google.com" }],
      getIdToken: getIdTokenMock,
    };

    firebaseAuthMocks.signInWithPopup.mockImplementationOnce(async () => {
      firebaseAuthMocks.emitAuthUser(googleUser);
      return { user: googleUser };
    });

    const onClose = vi.fn();
    const onboardingSpy = vi.fn();
    window.addEventListener("stockbloc_trigger_onboarding", onboardingSpy);

    try {
      render(
        <AuthProvider>
          <SiteAuthBadge />
          <AuthModal isOpen={true} onClose={onClose} />
          <TheArenaHub />
        </AuthProvider>
      );

      expect(screen.getByTestId("site-auth-badge").textContent).toBe("SITE:GUEST");

      // Apple Sign-In is honestly disabled until Apple Developer credentials are configured in Firebase Console
      const appleDisabledBtn = screen.getByTestId("auth-apple-disabled-btn");
      expect(appleDisabledBtn).toBeDisabled();
      expect(screen.getByTestId("auth-apple-disabled-note").textContent).toContain(
        "Apple Developer credentials"
      );

      fireEvent.click(screen.getByTestId("auth-google-btn"));

      await waitFor(() => {
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("site-auth-badge").textContent).toBe(
          "SITE:jay@stockbloc.app:google.com"
        );
      });

      // Stayed on /the-arena with zero onboarding hijack
      expect(window.location.pathname).toBe("/the-arena");
      expect(onboardingSpy).not.toHaveBeenCalled();

      // Arena immediately recognized the unified Firebase session, retried on 401 with getIdToken(true),
      // and preserved @Jaywestphilly Rank #1 SB IQ 62 + Ed25519 receipt
      await waitFor(() => {
        expect(getIdTokenMock).toHaveBeenCalledWith(true);
        expect(screen.getByTestId("arena-identity-bar").textContent).toContain("@Jaywestphilly");
        expect(screen.getByTestId("arena-identity-bar").textContent).toContain("#1");
        expect(screen.getByTestId("arena-identity-bar").textContent).toContain("62");
      });
    } finally {
      window.removeEventListener("stockbloc_trigger_onboarding", onboardingSpy);
    }
  });

  it("recognizes a real Firebase Email/Password session in both site and Arena, and NEVER fakes a local session when PASSWORD_LOGIN_DISABLED occurs", async () => {
    const fetchMock = createMockArenaFetch();
    vi.stubGlobal("fetch", fetchMock);

    // 1. First test PASSWORD_LOGIN_DISABLED -> must fail honestly with ZERO fake user_* localStorage profile
    firebaseAuthMocks.signInWithEmailAndPassword.mockRejectedValueOnce({
      code: "auth/operation-not-allowed",
      message: "PASSWORD_LOGIN_DISABLED",
    });

    const onClose = vi.fn();
    render(
      <AuthProvider>
        <SiteAuthBadge />
        <AuthModal isOpen={true} onClose={onClose} />
        <TheArenaHub />
      </AuthProvider>
    );

    fireEvent.change(screen.getByTestId("auth-email-input"), {
      target: { value: "jay@stockbloc.app" },
    });
    fireEvent.change(screen.getByTestId("auth-password-input"), {
      target: { value: "StrongPass123!" },
    });
    fireEvent.click(screen.getByTestId("auth-email-submit-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("auth-error-banner").textContent).toContain(
        "Email/password sign-in is disabled in Firebase Console"
      );
    });
    expect(localStorage.getItem("stockbloc_user_profile")).toBeNull();
    expect(localStorage.getItem("user_session")).toBeNull();
    expect(screen.getByTestId("site-auth-badge").textContent).toBe("SITE:GUEST");
    expect(onClose).not.toHaveBeenCalled();

    // 2. When Email/Password IS enabled in Firebase and succeeds -> both site & Arena immediately recognize it
    const emailUser = {
      uid: "uid_jay",
      displayName: "Jay Email",
      email: "jay@stockbloc.app",
      photoURL: null,
      providerData: [{ providerId: "password" }],
      getIdToken: vi.fn(async () => "real-email-firebase-token"),
    };
    firebaseAuthMocks.signInWithEmailAndPassword.mockImplementationOnce(async () => {
      firebaseAuthMocks.emitAuthUser(emailUser);
      return { user: emailUser };
    });

    fireEvent.click(screen.getByTestId("auth-email-submit-btn"));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("site-auth-badge").textContent).toBe(
        "SITE:jay@stockbloc.app:password"
      );
      expect(screen.getByTestId("arena-identity-bar").textContent).toContain("@Jaywestphilly");
    });
    expect(window.location.pathname).toBe("/the-arena");
  });

  it("falls back cleanly to Google redirect on popup-blocked top-level browsers, restores /the-arena on return, and purges stale fake user_*/guest_* profiles", async () => {
    const fetchMock = createMockArenaFetch();
    vi.stubGlobal("fetch", fetchMock);

    // Seed a legacy broken fake fallback profile in localStorage before mount
    localStorage.setItem(
      "stockbloc_user_profile",
      JSON.stringify({ uid: "user_1760000000000", email: "fake@stockbloc.app" })
    );
    localStorage.setItem(
      "user_session",
      JSON.stringify({ uid: "guest_1760000000001", email: "member@stockbloc.app" })
    );

    firebaseAuthMocks.signInWithPopup.mockRejectedValueOnce({
      code: "auth/popup-blocked",
    });
    firebaseAuthMocks.signInWithRedirect.mockResolvedValueOnce(undefined);

    const onClose = vi.fn();
    const { unmount } = render(
      <AuthProvider>
        <SiteAuthBadge />
        <AuthModal isOpen={true} onClose={onClose} />
      </AuthProvider>
    );

    // Legacy synthetic profiles must be purged immediately -> no auth split
    await waitFor(() => {
      expect(localStorage.getItem("stockbloc_user_profile")).toBeNull();
      expect(localStorage.getItem("user_session")).toBeNull();
      expect(screen.getByTestId("site-auth-badge").textContent).toBe("SITE:GUEST");
    });

    // Clicking Google when popup is blocked falls back to signInWithRedirect and saves /the-arena
    fireEvent.click(screen.getByTestId("auth-google-btn"));
    await waitFor(() => {
      expect(firebaseAuthMocks.signInWithRedirect).toHaveBeenCalledTimes(1);
    });
    expect(sessionStorage.getItem("stockbloc_auth_return_path")).toBe("/the-arena");
    expect(localStorage.getItem("stockbloc_user_profile")).toBeNull();

    unmount();

    // Simulate Google redirect returning to "/" -> AuthProvider restores /the-arena in the same session!
    window.history.replaceState({}, "", "/");
    const redirectedUser = {
      uid: "uid_jay",
      displayName: "Jay West",
      email: "jay@stockbloc.app",
      photoURL: null,
      providerData: [{ providerId: "google.com" }],
      getIdToken: vi.fn(async () => "redirect-google-token"),
    };
    firebaseAuthMocks.getRedirectResult.mockResolvedValueOnce({ user: redirectedUser });

    const popstateSpy = vi.fn();
    window.addEventListener("popstate", popstateSpy);

    try {
      await act(async () => {
        render(
          <AuthProvider>
            <SiteAuthBadge />
          </AuthProvider>
        );
      });

      await waitFor(() => {
        expect(screen.getByTestId("site-auth-badge").textContent).toBe(
          "SITE:jay@stockbloc.app:google.com"
        );
        expect(window.location.pathname).toBe("/the-arena");
        expect(popstateSpy).toHaveBeenCalled();
      });
    } finally {
      window.removeEventListener("popstate", popstateSpy);
    }
  });
});
