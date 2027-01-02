import { createContext, useContext, useEffect, useState, useMemo, useCallback, type ReactNode } from "react";
import { auth, db, getUserDataLocally, saveUserDataLocally } from "../lib/firebase";
import * as firebaseAuth from "firebase/auth";
import type { User } from "firebase/auth";
import * as firebaseFirestore from "firebase/firestore";
import {
  fetchMyArenaProfile,
  type ArenaProfileSummary,
} from "../features/arena/arenaLeaderboardApi";
import type { ArenaLevelProgressState } from "../features/arena/arenaLevels";

const AUTH_RETURN_PATH_KEY = "stockbloc_auth_return_path";
const AUTH_RETURN_SCROLL_KEY = "stockbloc_auth_return_scroll_y";

function hasModuleFn<T extends (...args: never[]) => unknown>(
  mod: Record<string, unknown>,
  key: string
): T | null {
  try {
    if (Object.prototype.hasOwnProperty.call(mod, key) && typeof mod[key] === "function") {
      return mod[key] as T;
    }
  } catch {
    // ignore partial test mock proxies
  }
  return null;
}

function isSyntheticFallbackUid(uid: unknown): boolean {
  return typeof uid === "string" && /^(guest|user)_\d{8,}$/.test(uid.trim());
}

function restoreSavedAuthReturnPath(explicitPath?: string): void {
  if (typeof window === "undefined") return;
  try {
    const saved = explicitPath && explicitPath.startsWith("/")
      ? explicitPath
      : sessionStorage.getItem(AUTH_RETURN_PATH_KEY);
    if (sessionStorage.getItem(AUTH_RETURN_PATH_KEY)) {
      sessionStorage.removeItem(AUTH_RETURN_PATH_KEY);
    }
    const rawScroll = sessionStorage.getItem(AUTH_RETURN_SCROLL_KEY);
    if (rawScroll !== null) {
      sessionStorage.removeItem(AUTH_RETURN_SCROLL_KEY);
    }
    const savedScrollY = rawScroll !== null ? Number(rawScroll) : NaN;

    if (saved && saved.startsWith("/")) {
      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (current !== saved) {
        window.history.replaceState({}, "", saved);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    }

    if (Number.isFinite(savedScrollY) && savedScrollY > 0 && typeof window.scrollTo === "function") {
      const restoreScroll = () => {
        try {
          window.scrollTo(0, savedScrollY);
        } catch {
          // ignore jsdom unimplemented scrollTo
        }
      };
      if (typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(restoreScroll);
      } else {
        restoreScroll();
      }
    }
  } catch {
    // ignore history/storage errors in restricted environments
  }
}

function purgeSyntheticLocalProfile(): void {
  if (typeof window === "undefined") return;
  try {
    for (const key of ["stockbloc_user_profile", "user_session", "stock_bloc_profile"]) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as { uid?: unknown };
        if (isSyntheticFallbackUid(parsed?.uid)) {
          localStorage.removeItem(key);
        }
      } catch {
        // leave non-JSON values untouched
      }
    }
  } catch {
    // ignore storage errors
  }
}

export interface AuthUserSession {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL?: string | null;
  username?: string | null;
  providerId?: string | null;
}

export interface QrConsumeSessionPayload {
  mode: "firebase_custom_token" | "paired_session";
  customToken?: string;
  sessionToken?: string;
  targetRoute?: string;
  user: {
    uid: string;
    email: string | null;
    displayName: string | null;
    photoURL: string | null;
    providerId?: string;
  };
}

export interface AuthContextType {
  user: User | null;
  currentUser: AuthUserSession | null;
  username: string | null;
  loading: boolean;
  isAuthenticated: boolean;
  arenaProfile: ArenaProfileSummary | null;
  arenaRank: number | null;
  arenaLevelProgress: ArenaLevelProgressState | null;
  arenaProfileLoading: boolean;
  refreshArenaProfile: () => Promise<void>;
  syncArenaProfileSnapshot: (
    profile: ArenaProfileSummary | null,
    rank: number | null,
    levelProgress?: ArenaLevelProgressState | null
  ) => void;
  authRedirectError: string | null;
  clearAuthRedirectError: () => void;
  completeQrSignIn: (payload: QrConsumeSessionPayload) => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  currentUser: null,
  username: null,
  loading: true,
  isAuthenticated: false,
  arenaProfile: null,
  arenaRank: null,
  arenaLevelProgress: null,
  arenaProfileLoading: false,
  refreshArenaProfile: async () => {},
  syncArenaProfileSnapshot: () => {},
  authRedirectError: null,
  clearAuthRedirectError: () => {},
  completeQrSignIn: async () => {},
  signOutUser: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(() => auth?.currentUser ?? null);
  // Memory-only QR paired-device session (never stored in localStorage/sessionStorage)
  const [pairedUser, setPairedUser] = useState<User | null>(null);
  const user = firebaseUser ?? pairedUser;
  const [username, setUsername] = useState<string | null>(
    () => auth?.currentUser?.displayName ?? null
  );
  const [loading, setLoading] = useState(true);
  const [arenaProfile, setArenaProfile] = useState<ArenaProfileSummary | null>(null);
  const [arenaRank, setArenaRank] = useState<number | null>(null);
  const [arenaLevelProgress, setArenaLevelProgress] =
    useState<ArenaLevelProgressState | null>(null);
  const [arenaProfileLoading, setArenaProfileLoading] = useState(false);
  const [authRedirectError, setAuthRedirectError] = useState<string | null>(null);

  const clearAuthRedirectError = useCallback(() => {
    setAuthRedirectError(null);
  }, []);

  const syncArenaProfileSnapshot = useCallback(
    (
      profile: ArenaProfileSummary | null,
      rank: number | null,
      levelProgress?: ArenaLevelProgressState | null
    ) => {
      setArenaProfile(profile);
      setArenaRank(rank);
      if (levelProgress !== undefined) {
        setArenaLevelProgress(levelProgress);
      }
    },
    []
  );

  const loadArenaProfileForUser = useCallback(async (targetUser: User | null) => {
    if (!targetUser || typeof targetUser.getIdToken !== "function") {
      setArenaProfile(null);
      setArenaRank(null);
      setArenaLevelProgress(null);
      setArenaProfileLoading(false);
      return;
    }

    setArenaProfileLoading(true);
    try {
      let token = await targetUser.getIdToken();
      let res = await fetchMyArenaProfile(token);
      if (!("data" in res) && res.status === 401) {
        token = await targetUser.getIdToken(true);
        res = await fetchMyArenaProfile(token);
      }
      if ("data" in res) {
        setArenaProfile(res.data.profile ?? null);
        setArenaRank(res.data.rank ?? null);
        const serverProg =
          res.data.levelProgress ?? res.data.profile?.levelProgress ?? null;
        setArenaLevelProgress(serverProg);
      }
    } catch {
      // Non-fatal when offline or in isolated unit tests without API fetch stub
    } finally {
      setArenaProfileLoading(false);
    }
  }, []);

  const refreshArenaProfile = useCallback(async () => {
    await loadArenaProfileForUser(user);
  }, [loadArenaProfileForUser, user]);

  const completeQrSignIn = useCallback(
    async (payload: QrConsumeSessionPayload) => {
      if (payload.mode === "firebase_custom_token") {
        if (!payload.customToken) {
          throw new Error(
            "Sign-in exchange failed: server did not return a Firebase custom token. Generate a fresh QR code or sign in with Google."
          );
        }
        const signInCustomFn = hasModuleFn<typeof firebaseAuth.signInWithCustomToken>(
          firebaseAuth as unknown as Record<string, unknown>,
          "signInWithCustomToken"
        );
        if (!signInCustomFn || !auth) {
          throw new Error(
            "Firebase authentication is not initialized on this browser. Reload and try again or sign in with Google."
          );
        }
        try {
          const cred = await signInCustomFn(auth, payload.customToken);
          setPairedUser(null);
          setFirebaseUser(cred.user);
          restoreSavedAuthReturnPath(payload.targetRoute);
          return;
        } catch (err: unknown) {
          const code = String((err as { code?: string })?.code || "").trim();
          const detail = code ? ` (${code})` : "";
          throw new Error(
            `Custom token sign-in failed${detail}. Generate a fresh QR code or sign in with Google.`
          );
        }
      }

      if (payload.mode === "paired_session") {
        if (!payload.sessionToken || !payload.user?.uid) {
          throw new Error(
            "Paired device session exchange returned incomplete user data. Generate a fresh QR code and try again."
          );
        }
        const tokenValue = payload.sessionToken;
        const memUser = {
          uid: payload.user.uid,
          email: payload.user.email ?? null,
          displayName: payload.user.displayName ?? null,
          photoURL: payload.user.photoURL ?? null,
          providerData: [{ providerId: payload.user.providerId || "qr.stockbloc.ai" }],
          getIdToken: async () => tokenValue,
        } as unknown as User;
        setPairedUser(memUser);
        setUsername(
          payload.user.displayName || payload.user.email?.split("@")[0] || "Stock Bloc Member"
        );
        void loadArenaProfileForUser(memUser);
        restoreSavedAuthReturnPath(payload.targetRoute);
        return;
      }

      throw new Error(
        "Unrecognized QR sign-in session response. Generate a fresh QR code and try again."
      );
    },
    [loadArenaProfileForUser]
  );

  const signOutUser = useCallback(async () => {
    try {
      const signOutFn = hasModuleFn<typeof firebaseAuth.signOut>(
        firebaseAuth as unknown as Record<string, unknown>,
        "signOut"
      );
      if (signOutFn && auth) {
        await signOutFn(auth);
      }
    } catch {
      // ignore signOut errors
    }
    // Clear unified site + Arena Firebase session & memory-only QR session;
    // local Arena guest progress keys remain untouched.
    setFirebaseUser(null);
    setPairedUser(null);
    setUsername(null);
    setArenaProfile(null);
    setArenaRank(null);
    setArenaLevelProgress(null);
    setArenaProfileLoading(false);
    if (typeof saveUserDataLocally === "function") {
      saveUserDataLocally("profile", null);
    }
  }, []);

  useEffect(() => {
    let active = true;

    // Purge any stale fake fallback profiles ("guest_*" / "user_*") from older sessions
    purgeSyntheticLocalProfile();

    // Complete any pending Google/OAuth redirect sign-in on mobile/popup-blocked browsers
    const getRedirectResultFn = hasModuleFn<typeof firebaseAuth.getRedirectResult>(
      firebaseAuth as unknown as Record<string, unknown>,
      "getRedirectResult"
    );
    if (getRedirectResultFn && auth) {
      void getRedirectResultFn(auth)
        .then((res) => {
          if (!active) return;
          if (res?.user) {
            setFirebaseUser(res.user);
            restoreSavedAuthReturnPath();
          }
        })
        .catch((err: unknown) => {
          if (!active) return;
          const code = (err as { code?: string })?.code;
          if (code && code !== "auth/no-auth-event") {
            setAuthRedirectError(
              code === "auth/unauthorized-domain"
                ? "This domain is not authorized in Firebase Authentication."
                : "Sign-in redirect could not complete. Please tap Sign In with Google again."
            );
          }
        });
    }

    const unsubscribe = firebaseAuth.onAuthStateChanged(auth, async (currentUser) => {
      if (!active) return;
      setFirebaseUser(currentUser);
      if (currentUser) {
        setPairedUser(null);
      }

      if (currentUser) {
        // Hydrate live Arena handle, SB IQ, and rank so the header account menu and Arena match everywhere
        void loadArenaProfileForUser(currentUser);

        let currentUsername = currentUser.displayName || null;
        try {
          const docFn = hasModuleFn<typeof firebaseFirestore.doc>(
            firebaseFirestore as unknown as Record<string, unknown>,
            "doc"
          );
          const getDocFn = hasModuleFn<typeof firebaseFirestore.getDoc>(
            firebaseFirestore as unknown as Record<string, unknown>,
            "getDoc"
          );
          if (docFn && getDocFn && db) {
            const docRef = docFn(db, "users", currentUser.uid);
            const snap = await getDocFn(docRef);
            if (snap?.exists?.() && snap.data()?.username) {
              currentUsername = snap.data().username;
            }
          }
        } catch (e) {
          console.warn("Failed to fetch username in AuthProvider", e);
        }

        if (!active) return;
        setUsername(currentUsername);

        if (typeof saveUserDataLocally === "function") {
          saveUserDataLocally("profile", {
            uid: currentUser.uid,
            displayName:
              currentUser.displayName ||
              currentUsername ||
              currentUser.email?.split("@")[0] ||
              "Stock Bloc Member",
            email: currentUser.email,
            photoURL: currentUser.photoURL,
            username: currentUsername,
          });
        }

        // If returning from an OAuth redirect, return the user straight back to their exact saved route
        restoreSavedAuthReturnPath();
      } else {
        purgeSyntheticLocalProfile();
        setArenaProfile(null);
        setArenaRank(null);
        setArenaLevelProgress(null);
        setArenaProfileLoading(false);

        const fallbackProf =
          typeof getUserDataLocally === "function"
            ? getUserDataLocally<AuthUserSession>("profile", null)
            : null;
        if (fallbackProf && !isSyntheticFallbackUid(fallbackProf.uid)) {
          setUsername(
            fallbackProf.username ||
              fallbackProf.displayName ||
              fallbackProf.email?.split("@")[0] ||
              null
          );
        } else {
          setUsername(null);
        }
      }
      setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadArenaProfileForUser]);

  const effectiveSession: AuthUserSession | null = useMemo(() => {
    if (user) {
      const primaryProvider =
        Array.isArray(user.providerData) && user.providerData.length > 0
          ? user.providerData[0]?.providerId ?? null
          : null;
      return {
        uid: user.uid,
        displayName:
          user.displayName ||
          arenaProfile?.handle ||
          username ||
          user.email?.split("@")[0] ||
          "Stock Bloc Member",
        email: user.email,
        photoURL: user.photoURL,
        username:
          arenaProfile?.handle ||
          username ||
          user.displayName ||
          user.email?.split("@")[0] ||
          "Stock Bloc Member",
        providerId: primaryProvider,
      };
    }
    return null;
  }, [user, username, arenaProfile?.handle]);

  const isAuthenticated = Boolean(user);

  const contextValue = useMemo<AuthContextType>(
    () => ({
      user,
      currentUser: effectiveSession,
      username:
        arenaProfile?.handle ||
        username ||
        effectiveSession?.username ||
        effectiveSession?.displayName ||
        null,
      loading,
      isAuthenticated,
      arenaProfile,
      arenaRank,
      arenaLevelProgress,
      arenaProfileLoading,
      refreshArenaProfile,
      syncArenaProfileSnapshot,
      authRedirectError,
      clearAuthRedirectError,
      completeQrSignIn,
      signOutUser,
    }),
    [
      user,
      effectiveSession,
      username,
      loading,
      isAuthenticated,
      arenaProfile,
      arenaRank,
      arenaLevelProgress,
      arenaProfileLoading,
      refreshArenaProfile,
      syncArenaProfileSnapshot,
      authRedirectError,
      clearAuthRedirectError,
      completeQrSignIn,
      signOutUser,
    ]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
