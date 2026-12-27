import { createContext, useContext, useEffect, useState, useMemo, useCallback, type ReactNode } from "react";
import { auth, db, getUserDataLocally, saveUserDataLocally } from "../lib/firebase";
import * as firebaseAuth from "firebase/auth";
import type { User } from "firebase/auth";
import * as firebaseFirestore from "firebase/firestore";

const AUTH_RETURN_PATH_KEY = "stockbloc_auth_return_path";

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

function restoreSavedAuthReturnPath(): void {
  if (typeof window === "undefined") return;
  try {
    const saved = sessionStorage.getItem(AUTH_RETURN_PATH_KEY);
    if (!saved || !saved.startsWith("/")) return;
    sessionStorage.removeItem(AUTH_RETURN_PATH_KEY);
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== saved) {
      window.history.replaceState({}, "", saved);
      window.dispatchEvent(new PopStateEvent("popstate"));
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

export interface AuthContextType {
  user: User | null;
  currentUser: AuthUserSession | null;
  username: string | null;
  loading: boolean;
  isAuthenticated: boolean;
  authRedirectError: string | null;
  clearAuthRedirectError: () => void;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  currentUser: null,
  username: null,
  loading: true,
  isAuthenticated: false,
  authRedirectError: null,
  clearAuthRedirectError: () => {},
  signOutUser: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => auth?.currentUser ?? null);
  const [username, setUsername] = useState<string | null>(
    () => auth?.currentUser?.displayName ?? null
  );
  const [loading, setLoading] = useState(true);
  const [authRedirectError, setAuthRedirectError] = useState<string | null>(null);

  const clearAuthRedirectError = useCallback(() => {
    setAuthRedirectError(null);
  }, []);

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
    setUser(null);
    setUsername(null);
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
            setUser(res.user);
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
      setUser(currentUser);

      if (currentUser) {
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

        // If returning from an OAuth redirect, return the user straight back to /the-arena (or saved route)
        restoreSavedAuthReturnPath();
      } else {
        purgeSyntheticLocalProfile();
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
  }, []);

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
          username ||
          user.email?.split("@")[0] ||
          "Stock Bloc Member",
        email: user.email,
        photoURL: user.photoURL,
        username:
          username ||
          user.displayName ||
          user.email?.split("@")[0] ||
          "Stock Bloc Member",
        providerId: primaryProvider,
      };
    }
    return null;
  }, [user, username]);

  const isAuthenticated = Boolean(user);

  const contextValue = useMemo<AuthContextType>(
    () => ({
      user,
      currentUser: effectiveSession,
      username:
        username ||
        effectiveSession?.username ||
        effectiveSession?.displayName ||
        null,
      loading,
      isAuthenticated,
      authRedirectError,
      clearAuthRedirectError,
      signOutUser,
    }),
    [
      user,
      effectiveSession,
      username,
      loading,
      isAuthenticated,
      authRedirectError,
      clearAuthRedirectError,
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

