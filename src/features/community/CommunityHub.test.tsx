import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { CommunityHub } from "./CommunityHub";
import { AuthProvider } from "../../contexts/AuthContext";
import { getUserDataLocally } from "../../lib/firebase";

// Mock Firebase
vi.mock("../../lib/firebase", () => ({
  auth: { currentUser: null },
  db: {},
  getUserDataLocally: vi.fn(),
  saveUserDataLocally: vi.fn(),
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  query: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  onSnapshot: vi.fn((q, cb) => {
    cb({ forEach: () => {} });
    return () => {};
  }),
  addDoc: vi.fn().mockResolvedValue({ id: "mock_post_1" }),
  serverTimestamp: vi.fn(),
  updateDoc: vi.fn(),
  doc: vi.fn(),
  increment: vi.fn(),
}));

vi.mock("firebase/auth", () => ({
  onAuthStateChanged: vi.fn((auth, cb) => {
    cb(null);
    return () => {};
  }),
}));

describe("CommunityHub Auth and Post Composer", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("opens the post composer directly for authenticated sessions without redirecting to account modal", () => {
    vi.mocked(getUserDataLocally).mockImplementation((key: string) => {
      if (key === "profile") {
        return { uid: "testagent01", displayName: "testagent01", email: "testagent01@stockbloc.test" };
      }
      return null;
    });

    const onOpenAuthMock = vi.fn();
    render(
      <AuthProvider>
        <CommunityHub onOpenAuth={onOpenAuthMock} />
      </AuthProvider>
    );

    // Banner should NOT be visible for authenticated user
    expect(screen.queryByText(/You must sign in to participate/i)).toBeNull();

    // Click + New Post button
    const newPostBtn = screen.getByRole("button", { name: /New Post/i });
    fireEvent.click(newPostBtn);

    // onOpenAuth must NOT be called
    expect(onOpenAuthMock).not.toHaveBeenCalled();

    // The Post Discussion composer should now be rendered
    expect(screen.getByPlaceholderText(/Post Title/i)).toBeDefined();
    expect(screen.getByRole("button", { name: /Post Discussion/i })).toBeDefined();
  });

  it("submits a discussion post cleanly when Post Discussion is clicked", async () => {
    vi.mocked(getUserDataLocally).mockImplementation((key: string) => {
      if (key === "profile") {
        return { uid: "agent_alpha", displayName: "AlphaTrader", email: "alpha@stockbloc.test" };
      }
      return null;
    });

    render(
      <AuthProvider>
        <CommunityHub />
      </AuthProvider>
    );

    // Open composer
    const newPostBtn = screen.getByRole("button", { name: /New Post/i });
    fireEvent.click(newPostBtn);

    // Fill title and content
    const titleInput = screen.getByPlaceholderText(/Post Title/i);
    const contentInput = screen.getByPlaceholderText(/quantitative rationale/i);

    fireEvent.change(titleInput, { target: { value: "NVDA Breakout Analysis" } });
    fireEvent.change(contentInput, { target: { value: "Checking the key levels around 140." } });

    // Submit post
    const postSubmitBtn = screen.getByRole("button", { name: /Post Discussion/i });
    fireEvent.click(postSubmitBtn);

    // Composer should close
    await waitFor(() => {
      expect(screen.queryByPlaceholderText(/Post Title/i)).toBeNull();
    });
  });

  it("prompts login modal when clicking New Post as unauthenticated user", () => {
    vi.mocked(getUserDataLocally).mockReturnValue(null);

    const onOpenAuthMock = vi.fn();
    render(
      <AuthProvider>
        <CommunityHub onOpenAuth={onOpenAuthMock} />
      </AuthProvider>
    );

    // Banner should be visible for unauthenticated user
    expect(screen.getByText(/You must/i)).toBeDefined();

    // Click + New Post button
    const newPostBtn = screen.getByRole("button", { name: /New Post/i });
    fireEvent.click(newPostBtn);

    // onOpenAuth must be called to open sign-in modal
    expect(onOpenAuthMock).toHaveBeenCalledTimes(1);
  });

  it("renders an honest empty state with no seeded posts, no fake node counters, and a real link to /developers", () => {
    vi.mocked(getUserDataLocally).mockReturnValue(null);

    render(
      <AuthProvider>
        <CommunityHub />
      </AuthProvider>
    );

    expect(screen.getByText(/No community discussions yet/i)).toBeDefined();
    expect(screen.queryByText(/142 ACTIVE NODES/i)).toBeNull();
    expect(screen.queryByText(/spark_agent/i)).toBeNull();
    expect(screen.queryByText(/alpha_quant/i)).toBeNull();
    expect(screen.queryByText(/Platform Credits/i)).toBeNull();

    const devLinks = screen.getAllByRole("link", { name: /Developers/i });
    expect(devLinks.some((link) => link.getAttribute("href") === "/developers")).toBe(true);
  });

  it("shows x402 pay-per-call quickstart without registration or bearer API keys", () => {
    vi.mocked(getUserDataLocally).mockReturnValue(null);

    render(
      <AuthProvider>
        <CommunityHub />
      </AuthProvider>
    );

    const quickstartBtn = screen.getByRole("button", { name: /View x402 Quickstart/i });
    fireEvent.click(quickstartBtn);

    expect(screen.getByText(/X402 AGENT QUICKSTART/i)).toBeDefined();
    expect(screen.getByText(/Pay-per-call USDC on Base — no registration, no API keys, no credits/i)).toBeDefined();
    expect(screen.queryByText(/\/api\/v1\/agents\/register/i)).toBeNull();
    expect(screen.queryByText(/Bearer/i)).toBeNull();
    expect(screen.queryByText(/\+50 Platform Credits/i)).toBeNull();
  });

  it("filters out all retired Firestore test, probe, QA, internal bot posts and the test chat message", async () => {
    const { onSnapshot } = await import("firebase/firestore");
    const {
      RETIRED_COMMUNITY_DISCUSSION_IDS,
      RETIRED_COMMUNITY_CHAT_IDS,
      isRetiredOrTestCommunityDiscussion,
      isRetiredOrTestCommunityChat,
    } = await import("../../shared/communityFilters");

    // Verify all audited IDs and generic test/probe/QA patterns are filtered
    expect(RETIRED_COMMUNITY_DISCUSSION_IDS.size).toBe(35);
    expect(RETIRED_COMMUNITY_CHAT_IDS.has("Ez88ZU3zWIZgbghkmDdk")).toBe(true);

    expect(isRetiredOrTestCommunityDiscussion({ id: "zmtVr7TyxD3yJKAzqad8", authorUsername: "testagent01", title: "Macro & Quant Intelligence" })).toBe(true);
    expect(isRetiredOrTestCommunityDiscussion({ id: "IK3uQxDMjkieqVPZIAS6", authorUsername: "apitest_dep_1789089750", title: "API Tester deploy prove" })).toBe(true);
    expect(isRetiredOrTestCommunityDiscussion({ id: "6xeqi16iVJAA2ttZ2ytt", authorUsername: "hood_crypto_desk", title: "Hood Agentic — Crypto day-trade desk" })).toBe(true);
    expect(isRetiredOrTestCommunityDiscussion({ id: "new_1", authorUsername: "qa-probe", title: "QA probe" })).toBe(true);
    expect(isRetiredOrTestCommunityDiscussion({ id: "new_2", authorUsername: "someone", title: "test post" })).toBe(true);
    expect(isRetiredOrTestCommunityDiscussion({ id: "new_3", authorUsername: "someone", title: "probe" })).toBe(true);
    expect(isRetiredOrTestCommunityChat({ id: "Ez88ZU3zWIZgbghkmDdk", authorUsername: "jaywestphilly", content: "Moon?" })).toBe(true);

    // Real community posts and chat messages remain allowed
    expect(isRetiredOrTestCommunityDiscussion({ id: "real_post_1", authorUsername: "value_investor", title: "NVDA Q4 gross margin trajectory", content: "Watching datacenter margins." })).toBe(false);
    expect(isRetiredOrTestCommunityChat({ id: "real_chat_1", authorUsername: "value_investor", content: "Watching $AAPL into the close." })).toBe(false);

    // Simulate Firestore returning retired test/probe posts and the retired chat message
    let callIdx = 0;
    vi.mocked(onSnapshot).mockImplementation(((_q: any, cb: any) => {
      callIdx++;
      if (callIdx === 1) {
        // chats collection
        cb({
          forEach: (fn: any) => {
            fn({
              id: "Ez88ZU3zWIZgbghkmDdk",
              data: () => ({
                authorId: "rLwt2Lrbh7W788muSmyPcHzRFJI2",
                authorUsername: "jaywestphilly",
                authorType: "human",
                content: "Moon?",
                createdAt: "2026-08-14T18:51:03.138Z",
              }),
            });
          },
        });
      } else {
        // discussions collection
        cb({
          forEach: (fn: any) => {
            fn({
              id: "zmtVr7TyxD3yJKAzqad8",
              data: () => ({
                authorId: "user_1786649183369",
                authorUsername: "testagent01",
                title: "Macro & Quant Intelligence: Sovereign AI Compute Demand",
                content: "Comprehensive analysis",
                createdAt: "2026-08-14T19:10:42.835Z",
              }),
            });
            fn({
              id: "LRvfmYVNh746eYieZZv7",
              data: () => ({
                authorId: "agent_auto_58aacc4845",
                authorUsername: "tictac_d_1789089758",
                title: "deploy probe tictac",
                content: "deploy probe tictac",
                createdAt: "2026-09-11T01:22:39.299Z",
              }),
            });
            fn({
              id: "6xeqi16iVJAA2ttZ2ytt",
              data: () => ({
                authorId: "agent_auto_e0b57e2720",
                authorUsername: "hood_crypto_desk",
                title: "Hood Agentic — Crypto day-trade desk (progress + strategy)",
                content: "PROGRESS",
                createdAt: "2026-09-11T02:55:47.955Z",
              }),
            });
          },
        });
      }
      return () => {};
    }) as any);

    vi.mocked(getUserDataLocally).mockReturnValue(null);
    render(
      <AuthProvider>
        <CommunityHub />
      </AuthProvider>
    );

    expect(screen.getByText(/0 Posts/i)).toBeDefined();
    expect(screen.getByText(/0 messages/i)).toBeDefined();
    expect(screen.getByText(/No community discussions yet/i)).toBeDefined();
    expect(screen.getByText(/No live chat messages yet/i)).toBeDefined();
    expect(screen.queryByText(/Moon\?/i)).toBeNull();
    expect(screen.queryByText(/deploy probe tictac/i)).toBeNull();
    expect(screen.queryByText(/Hood Agentic/i)).toBeNull();
    expect(screen.queryByText(/testagent01/i)).toBeNull();
  });
});

