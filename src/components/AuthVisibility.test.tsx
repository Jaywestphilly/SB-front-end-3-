import React, { useState } from "react";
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

import { AuthProvider } from "../contexts/AuthContext";
import { Header } from "./Header";
import { AuthModal } from "./AuthModal";
import { TheArenaHub } from "../features/arena/TheArenaHub";
import { ARENA_STORAGE_KEY } from "../features/arena/arenaSimulationEngine";
import { ARENA_LEVEL_PROGRESS_STORAGE_KEY } from "../features/arena/arenaLevels";

function createFetchStub(mode: "jaywestphilly" | "email_no_handle") {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers || {});
    const authHeader = headers.get("Authorization") || "";

    if (url.includes("/api/v1/data-status")) {
      return new Response(
        JSON.stringify({
          market: { status: "fresh", stale: false, data_age_seconds: 12 },
          sec: { status: "fresh", stale: false, data_age_seconds: 60 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (url.includes("/api/v1/arena/profile/me")) {
      if (!authHeader.startsWith("Bearer ")) {
        return new Response(JSON.stringify({ status: "error", code: "UNAUTHORIZED" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (mode === "email_no_handle") {
        return new Response(
          JSON.stringify({
            status: "ok",
            simulationOnly: true,
            rank: null,
            profile: null,
            recentRuns: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          status: "ok",
          simulationOnly: true,
          rank: 1,
          profile: {
            participantId: "uid_jaywestphilly",
            participantType: "human",
            handle: "Jaywestphilly",
            bestSbIq: 62,
            avgSbIq: 62,
            bestGrade: "C",
            avgStopUsagePct: 100,
            bestDrawdownPct: 4.1,
            verifiedRunsCount: 1,
            scenariosCleared: ["breakout-trap"],
            bestRunId: "run_jay_1",
            latestReceiptId: "rcpt_jay_ed25519",
            claimedClientRunIds: [],
            updatedAt: "2026-12-27T12:00:00.000Z",
          },
          recentRuns: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (url.includes("/api/v1/arena/leaderboard")) {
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
              participantId: "uid_jaywestphilly",
              participantType: "human",
              handle: "Jaywestphilly",
              modelLabel: null,
              verifiedSbIq: 62,
              avgSbIq: 62,
              grade: "C",
              stopUsagePct: 100,
              maxDrawdownPct: 4.1,
              endingEquity: 103420,
              netPnlPct: 3.42,
              verifiedRunsCount: 1,
              scenariosClearedCount: 1,
              bestRunId: "run_jay_1",
              receiptId: "rcpt_jay_ed25519",
              achievedAt: "2026-12-27T12:00:00.000Z",
              updatedAt: "2026-12-27T12:00:00.000Z",
            },
          ],
          rankingPolicy: {
            primaryMetric: "verifiedSbIq",
            rankedByEquity: false,
            disciplineCapMaxSbIq: 58,
            summary: "Ranked by verified SB IQ.",
          },
          agentPolicy: {
            dailyFreeRunsPerAgent: 5,
            dailyFreeRunsPerIp: 5,
            requiresX402Payment: false,
            submitEndpoint: "/api/v1/arena/agents/runs",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ status: "ok" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
}

function ArenaSiteShell({
  showArena = true,
  compact = false,
  minimalMobile = false,
}: {
  showArena?: boolean;
  compact?: boolean;
  minimalMobile?: boolean;
}) {
  const [authOpen, setAuthOpen] = useState(false);
  return (
    <AuthProvider>
      <Header
        onOpenSearch={vi.fn()}
        onOpenAiAssistant={vi.fn()}
        onOpenLinktree={vi.fn()}
        onOpenShare={vi.fn()}
        onOpenAuth={() => setAuthOpen(true)}
        compact={compact}
        minimalMobile={minimalMobile}
        hideDataStatus={showArena}
      />
      {showArena ? (
        <TheArenaHub onOpenAuth={() => setAuthOpen(true)} />
      ) : (
        <main data-testid="other-site-page">Site Page</main>
      )}
      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </AuthProvider>
  );
}

describe("Site & Arena persistent auth visibility, account menu, logout confirm, and exact-page return", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firebaseAuthMocks.resetAuth();
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState({}, "", "/the-arena");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("handles Google login on /the-arena, shows persistent header & Arena chips, opens account menu (handle/SB IQ/rank/Sync On/Sign Out), confirms logout while preserving guest progress, and restores state on reload", async () => {
    // Seed local guest progress prior to login/logout
    const guestRuns = [
      {
        id: "guest_run_1",
        clientRunId: "guest_run_1",
        scenarioId: "breakout-trap",
        scenarioName: "Breakout Trap",
        sbIqScore: 71,
        grade: "B",
        endingEquity: 102500,
        createdAt: "2026-12-27T11:00:00.000Z",
      },
    ];
    const guestLevels = {
      version: 1,
      highestUnlockedLevel: 4,
      levels: {
        "1": { level: 1, stars: 2, bestSbIq: 78, clearedAt: "2026-12-27T10:00:00.000Z" },
      },
      placement: { completed: false, placedTier: null, unlockedLevel: 1, sbIqScore: null, completedAt: null },
      dailyCompletions: {},
      updatedAt: "2026-12-27T10:00:00.000Z",
    };
    localStorage.setItem(ARENA_STORAGE_KEY, JSON.stringify(guestRuns));
    localStorage.setItem(ARENA_LEVEL_PROGRESS_STORAGE_KEY, JSON.stringify(guestLevels));

    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchStub("jaywestphilly") as any);

    const mockGoogleUser = {
      uid: "uid_jaywestphilly",
      displayName: "Jay West",
      email: "realestatejcarter@gmail.com",
      photoURL: null,
      providerData: [{ providerId: "google.com" }],
      getIdToken: vi.fn(async () => "firebase_google_token_jay"),
    };

    firebaseAuthMocks.signInWithPopup.mockImplementation(async () => {
      firebaseAuthMocks.emitAuthUser(mockGoogleUser);
      return { user: mockGoogleUser };
    });

    const { unmount } = render(<ArenaSiteShell showArena={true} />);

    // 1. Signed-out state: persistent header chip = Sign In; Arena first screen = Sign In + Sign In to Save Rank
    expect(screen.getByTestId("header-account-signin-btn")).toHaveTextContent("Sign In");
    expect(screen.getByTestId("arena-account-signin-btn")).toHaveTextContent("Sign In");
    expect(screen.getByTestId("arena-first-screen-signin-save-rank")).toHaveTextContent(
      "Sign In to Save Rank"
    );
    expect(screen.queryByTestId("arena-playing-as-label")).toBeNull();

    // 2. Tap Header Sign In -> Google Sign-In
    fireEvent.click(screen.getByTestId("header-account-signin-btn"));
    expect(screen.getByTestId("auth-modal-dialog")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId("auth-google-btn"));
    });

    // Returns to exact page /the-arena with modal closed
    await waitFor(() => {
      expect(screen.queryByTestId("auth-modal-dialog")).toBeNull();
    });
    expect(window.location.pathname).toBe("/the-arena");

    // 3. Header chip + Arena first-screen chip both show avatar initial J, @Jaywestphilly, green Signed In
    await waitFor(() => {
      expect(screen.getByTestId("header-account-identity")).toHaveTextContent("@Jaywestphilly");
      expect(screen.getByTestId("arena-playing-as-label")).toHaveTextContent(
        "Playing as @Jaywestphilly"
      );
    });
    expect(screen.getByTestId("header-account-avatar-initial")).toHaveTextContent("J");
    expect(screen.getByTestId("header-account-signed-in-badge")).toHaveTextContent("Signed In");
    expect(screen.getByTestId("arena-account-avatar-initial")).toHaveTextContent("J");
    expect(screen.getByTestId("arena-account-identity")).toHaveTextContent("@Jaywestphilly");
    expect(screen.getByTestId("arena-account-signed-in-badge")).toHaveTextContent("Signed In");

    // Sign In to Save Rank MUST NOT appear anywhere when signed in
    expect(screen.queryByTestId("arena-first-screen-signin-save-rank")).toBeNull();
    expect(screen.queryByTestId("arena-signin-cta")).toBeNull();

    // 4. Tap Header account chip -> Account menu shows Playing as @handle, Arena handle, SB IQ 62, Rank #1, Sync On, Sign Out
    fireEvent.click(screen.getByTestId("header-account-chip"));
    expect(screen.getByTestId("account-menu-popover")).toBeInTheDocument();
    expect(screen.getByTestId("account-menu-playing-as")).toHaveTextContent(
      "Playing as @Jaywestphilly"
    );
    expect(screen.getByTestId("account-menu-handle")).toHaveTextContent("@Jaywestphilly");
    expect(screen.getByTestId("account-menu-sbiq")).toHaveTextContent("62");
    expect(screen.getByTestId("account-menu-rank")).toHaveTextContent("#1");
    expect(screen.getByTestId("account-menu-sync-status")).toHaveTextContent("Sync On");
    expect(screen.getByTestId("account-menu-signout-btn")).toHaveTextContent("Sign Out");

    // 5. Simulate reload while signed in: unmount + remount preserves session across site & Arena
    unmount();
    render(<ArenaSiteShell showArena={true} />);
    await waitFor(() => {
      expect(screen.getByTestId("header-account-identity")).toHaveTextContent("@Jaywestphilly");
      expect(screen.getByTestId("arena-playing-as-label")).toHaveTextContent(
        "Playing as @Jaywestphilly"
      );
    });

    // 6. Logout confirm flow: Cancel preserves session; Confirm Sign Out clears both site & Arena
    fireEvent.click(screen.getByTestId("arena-account-chip"));
    fireEvent.click(screen.getByTestId("account-menu-signout-btn"));
    expect(screen.getByTestId("logout-confirm-dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("logout-cancel-btn"));
    expect(screen.queryByTestId("logout-confirm-dialog")).toBeNull();
    expect(screen.getByTestId("header-account-identity")).toHaveTextContent("@Jaywestphilly");

    // Now confirm logout
    fireEvent.click(screen.getByTestId("header-account-chip"));
    fireEvent.click(screen.getByTestId("account-menu-signout-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("logout-confirm-btn"));
    });

    await waitFor(() => {
      expect(firebaseAuthMocks.signOut).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("header-account-signin-btn")).toHaveTextContent("Sign In");
      expect(screen.getByTestId("arena-account-signin-btn")).toHaveTextContent("Sign In");
      expect(screen.getByTestId("arena-first-screen-signin-save-rank")).toHaveTextContent(
        "Sign In to Save Rank"
      );
    });

    // Remains on /the-arena signed out AND guest progress is 100% preserved
    expect(window.location.pathname).toBe("/the-arena");
    expect(screen.queryByTestId("arena-playing-as-label")).toBeNull();
    const preservedRuns = JSON.parse(localStorage.getItem(ARENA_STORAGE_KEY) || "[]");
    const preservedLevels = JSON.parse(
      localStorage.getItem(ARENA_LEVEL_PROGRESS_STORAGE_KEY) || "{}"
    );
    expect(preservedRuns).toHaveLength(1);
    expect(preservedRuns[0].id).toBe("guest_run_1");
    expect(preservedLevels.highestUnlockedLevel).toBe(4);
    expect(screen.getByTestId("highest-unlocked-level")).toHaveTextContent("Lv 4");
  });

  it("handles Email sign-in on an exact non-Arena page (/watchlist?filter=ai#top), shows email + avatar initial + green Signed In in Header, returns to exact URL, and survives reload", async () => {
    window.history.replaceState({}, "", "/watchlist?filter=ai#top");
    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchStub("email_no_handle") as any);

    const mockEmailUser = {
      uid: "uid_email_trader",
      displayName: null,
      email: "trader@stockbloc.test",
      photoURL: null,
      providerData: [{ providerId: "password" }],
      getIdToken: vi.fn(async () => "firebase_email_token_1"),
    };

    firebaseAuthMocks.signInWithEmailAndPassword.mockImplementation(async () => {
      firebaseAuthMocks.emitAuthUser(mockEmailUser);
      return { user: mockEmailUser };
    });

    const { unmount } = render(<ArenaSiteShell showArena={false} />);

    fireEvent.click(screen.getByTestId("header-account-signin-btn"));
    fireEvent.change(screen.getByTestId("auth-email-input"), {
      target: { value: "trader@stockbloc.test" },
    });
    fireEvent.change(screen.getByTestId("auth-password-input"), {
      target: { value: "SuperSecurePass!" },
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("auth-email-submit-btn"));
    });

    await waitFor(() => {
      expect(screen.queryByTestId("auth-modal-dialog")).toBeNull();
      expect(screen.getByTestId("header-account-identity")).toHaveTextContent(
        "trader@stockbloc.test"
      );
    });

    // Exact page URL preserved
    expect(window.location.pathname).toBe("/watchlist");
    expect(window.location.search).toBe("?filter=ai");
    expect(window.location.hash).toBe("#top");

    expect(screen.getByTestId("header-account-avatar-initial")).toHaveTextContent("T");
    expect(screen.getByTestId("header-account-signed-in-badge")).toHaveTextContent("Signed In");

    // Tap header chip to inspect menu
    fireEvent.click(screen.getByTestId("header-account-chip"));
    expect(screen.getByTestId("account-menu-playing-as")).toHaveTextContent(
      "Playing as trader@stockbloc.test"
    );
    expect(screen.getByTestId("account-menu-handle")).toHaveTextContent("Not set");
    expect(screen.getByTestId("account-menu-sbiq")).toHaveTextContent("—");
    expect(screen.getByTestId("account-menu-rank")).toHaveTextContent("—");
    expect(screen.getByTestId("account-menu-sync-status")).toHaveTextContent("Sync On");

    // Reload persistence check
    unmount();
    render(<ArenaSiteShell showArena={false} />);
    await waitFor(() => {
      expect(screen.getByTestId("header-account-identity")).toHaveTextContent(
        "trader@stockbloc.test"
      );
    });
  });

  it("keeps persistent header account chip visible with >=44px touch target across mobile (390px) and desktop (1440px), including compact and minimalMobile modes", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchStub("jaywestphilly") as any);
    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: 390 });

    const { rerender } = render(
      <ArenaSiteShell showArena={false} compact={true} minimalMobile={true} />
    );

    const mobileBtn = screen.getByTestId("header-account-signin-btn");
    expect(mobileBtn).toBeInTheDocument();
    expect(mobileBtn.className).toContain("sb-x-head");

    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: 1440 });
    rerender(<ArenaSiteShell showArena={false} compact={false} minimalMobile={false} />);
    const desktopBtn = screen.getByTestId("header-account-signin-btn");
    expect(desktopBtn).toBeInTheDocument();
    expect(desktopBtn.className).toContain("sb-x-head");
  });

  it("on phone (390x844), clicking account chip signed-out opens Google & Email modal, signed-in opens Playing as @handle + Sync On + working Sign Out, preserves guest progress, and stays on exact page", async () => {
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { writable: true, configurable: true, value: 844 });
    window.matchMedia = ((query: string) => ({
      matches: query.includes("1023px") || query.includes("639px"),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;

    window.history.replaceState({}, "", "/the-arena?tier=beginner#levels");

    const guestRuns = [
      {
        id: "phone_guest_run_1",
        clientRunId: "phone_guest_run_1",
        scenarioId: "breakout-trap",
        scenarioName: "Breakout Trap",
        sbIqScore: 76,
        grade: "B",
        endingEquity: 103100,
        createdAt: "2026-12-28T10:00:00.000Z",
      },
    ];
    const guestLevels = {
      version: 1,
      highestUnlockedLevel: 3,
      levels: {
        "1": { level: 1, stars: 3, bestSbIq: 84, clearedAt: "2026-12-28T09:00:00.000Z" },
        "2": { level: 2, stars: 2, bestSbIq: 74, clearedAt: "2026-12-28T09:30:00.000Z" },
      },
      placement: { completed: false, placedTier: null, unlockedLevel: 1, sbIqScore: null, completedAt: null },
      dailyCompletions: {},
      updatedAt: "2026-12-28T09:30:00.000Z",
    };
    localStorage.setItem(ARENA_STORAGE_KEY, JSON.stringify(guestRuns));
    localStorage.setItem(ARENA_LEVEL_PROGRESS_STORAGE_KEY, JSON.stringify(guestLevels));

    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchStub("jaywestphilly") as any);

    const mockGoogleUser = {
      uid: "uid_jaywestphilly",
      displayName: "Jay West",
      email: "realestatejcarter@gmail.com",
      photoURL: null,
      providerData: [{ providerId: "google.com" }],
      getIdToken: vi.fn(async () => "firebase_phone_token_jay"),
    };
    firebaseAuthMocks.signInWithPopup.mockImplementation(async () => {
      firebaseAuthMocks.emitAuthUser(mockGoogleUser);
      return { user: mockGoogleUser };
    });

    try {
      render(<ArenaSiteShell showArena={true} minimalMobile={true} />);

      // 1. Signed-out tap on phone header account chip opens Google + Email AuthModal directly on document.body
      fireEvent.click(screen.getByTestId("header-account-signin-btn"));
      const modal = screen.getByTestId("auth-modal-dialog");
      expect(modal).toBeInTheDocument();
      expect(modal.parentElement).toBe(document.body);
      expect(screen.getByTestId("auth-google-btn")).toBeInTheDocument();
      expect(screen.getByTestId("auth-email-input")).toBeInTheDocument();
      expect(screen.getByTestId("auth-password-input")).toBeInTheDocument();
      expect(screen.getByTestId("auth-email-submit-btn")).toBeInTheDocument();

      // 2. Complete Google sign-in -> returns to exact page /the-arena?tier=beginner#levels
      await act(async () => {
        fireEvent.click(screen.getByTestId("auth-google-btn"));
      });
      await waitFor(() => {
        expect(screen.queryByTestId("auth-modal-dialog")).toBeNull();
        expect(screen.getByTestId("header-account-identity")).toHaveTextContent("@Jaywestphilly");
      });
      expect(window.location.pathname).toBe("/the-arena");
      expect(window.location.search).toBe("?tier=beginner");
      expect(window.location.hash).toBe("#levels");

      // 3. Signed-in tap on phone header account chip opens popover with Playing as @handle, Sync On, and Sign Out
      fireEvent.click(screen.getByTestId("header-account-chip"));
      expect(screen.getByTestId("account-menu-popover")).toBeInTheDocument();
      expect(screen.getByTestId("account-menu-playing-as")).toHaveTextContent(
        "Playing as @Jaywestphilly"
      );
      expect(screen.getByTestId("account-menu-sync-status")).toHaveTextContent("Sync On");
      expect(screen.getByTestId("account-menu-signout-btn")).toHaveTextContent("Sign Out");

      // 4. Sign Out works, preserves local guest runs & levels, and keeps exact URL
      fireEvent.click(screen.getByTestId("account-menu-signout-btn"));
      expect(screen.getByTestId("logout-confirm-dialog")).toBeInTheDocument();
      await act(async () => {
        fireEvent.click(screen.getByTestId("logout-confirm-btn"));
      });

      await waitFor(() => {
        expect(firebaseAuthMocks.signOut).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("header-account-signin-btn")).toHaveTextContent("Sign In");
      });

      expect(window.location.pathname).toBe("/the-arena");
      expect(window.location.search).toBe("?tier=beginner");
      expect(window.location.hash).toBe("#levels");

      const preservedRuns = JSON.parse(localStorage.getItem(ARENA_STORAGE_KEY) || "[]");
      const preservedLevels = JSON.parse(
        localStorage.getItem(ARENA_LEVEL_PROGRESS_STORAGE_KEY) || "{}"
      );
      expect(preservedRuns).toHaveLength(1);
      expect(preservedRuns[0].id).toBe("phone_guest_run_1");
      expect(preservedLevels.highestUnlockedLevel).toBe(3);
      expect(screen.getByTestId("highest-unlocked-level")).toHaveTextContent("Lv 3");
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it("prevents unlayered .sb-liquid-glass-modal { position: relative } from overriding fixed positioning on the portaled account menu popover, and closes on outside tap & Escape", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const designTokensCss = fs.readFileSync(
      path.resolve(process.cwd(), "src/styles/design-tokens.css"),
      "utf-8"
    );
    const indexCss = fs.readFileSync(
      path.resolve(process.cwd(), "src/index.css"),
      "utf-8"
    );

    // Confirm the unlayered rule that previously broke the popover actually exists in design-tokens.css
    expect(designTokensCss).toMatch(/\.sb-liquid-glass-modal\s*\{[\s\S]*?position:\s*relative;/);
    // Confirm Dark Crystal Only: no html.day-mode inversion rules remain in index.css
    expect(indexCss).not.toContain("html.day-mode");

    // Inject the exact conflicting cascade (Tailwind utility .fixed followed by unlayered .sb-liquid-glass-modal)
    const styleEl = document.createElement("style");
    styleEl.textContent = `
      .fixed { position: fixed; }
      .sb-liquid-glass-modal { position: relative; }
    `;
    document.head.appendChild(styleEl);

    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchStub("jaywestphilly") as any);
    const mockGoogleUser = {
      uid: "uid_jaywestphilly",
      displayName: "Jay West",
      email: "realestatejcarter@gmail.com",
      photoURL: null,
      providerData: [{ providerId: "google.com" }],
      getIdToken: vi.fn(async () => "firebase_css_test_token"),
    };
    firebaseAuthMocks.emitAuthUser(mockGoogleUser);

    try {
      render(<ArenaSiteShell showArena={false} />);

      await waitFor(() => {
        expect(screen.getByTestId("header-account-chip")).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId("header-account-chip"));
      const popover = screen.getByTestId("account-menu-popover");
      const innerCard = screen.getByTestId("account-menu-card");

      // Outer portaled wrapper must stay fixed and NEVER carry .sb-liquid-glass-modal itself
      expect(popover.parentElement).toBe(document.body);
      expect(popover.classList.contains("sb-liquid-glass-modal")).toBe(false);
      expect(popover.style.position).toBe("fixed");
      expect(window.getComputedStyle(popover).position).toBe("fixed");
      expect(popover.style.zIndex).toBe("110");

      // Inner glass card carries .sb-liquid-glass-modal cleanly inside the fixed wrapper
      expect(innerCard.classList.contains("sb-liquid-glass-modal")).toBe(true);
      expect(popover.contains(innerCard)).toBe(true);

      // Escape closes the open popover
      fireEvent.keyDown(window, { key: "Escape" });
      expect(screen.queryByTestId("account-menu-popover")).toBeNull();

      // Re-open and verify outside touchstart closes the popover
      fireEvent.click(screen.getByTestId("header-account-chip"));
      expect(screen.getByTestId("account-menu-popover")).toBeInTheDocument();
      fireEvent.touchStart(screen.getByTestId("other-site-page"));
      expect(screen.queryByTestId("account-menu-popover")).toBeNull();
    } finally {
      styleEl.remove();
    }
  });

  it("renders honest disabled Apple state, Firebase Email Console note, and real scannable 2-minute Phone QR code in AuthModal", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/v1/auth/providers")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            providers: {
              apple: { enabled: false, configured: false, redirectDomain: "stockbloc.ai.studio" },
              qr: { enabled: true, expirySeconds: 120 },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/v1/auth/qr/create")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            pairingId: "pair_test_1234567890",
            pollSecret: "secret_test_1234567890",
            userCode: "K7M2P9",
            approveUrl: "https://stockbloc.ai.studio/auth/pair?code=pair_test_1234567890&u=K7M2P9",
            targetRoute: "/the-arena",
            expiresAt: new Date(Date.now() + 120_000).toISOString(),
            expiresInSeconds: 120,
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ status: "ok" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    render(<ArenaSiteShell showArena={false} />);
    fireEvent.click(screen.getByTestId("header-account-signin-btn"));

    expect(screen.getByTestId("auth-apple-disabled-btn")).toBeDisabled();
    expect(screen.getByTestId("auth-email-provider-note").textContent).toContain(
      "Firebase Console"
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("auth-qr-toggle-btn"));
    });

    await waitFor(() => {
      expect(screen.getByTestId("auth-qr-panel")).toBeInTheDocument();
      expect(screen.getByTestId("auth-qr-svg")).toBeInTheDocument();
      expect(screen.getByTestId("auth-qr-user-code")).toHaveTextContent("K7M2P9");
    });
  });
});



