/// <reference types="vite/client" />
import { initializeApp, getApps } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  browserLocalPersistence,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  getDocs,
} from "firebase/firestore";
import firebaseConfigRaw from "../../firebase-applet-config.json";

const firebaseConfig = {
  apiKey: firebaseConfigRaw.apiKey,
  authDomain: firebaseConfigRaw.authDomain,
  projectId: firebaseConfigRaw.projectId,
  storageBucket: firebaseConfigRaw.storageBucket,
  messagingSenderId: firebaseConfigRaw.messagingSenderId,
  appId: firebaseConfigRaw.appId,
};

const app =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const auth = getAuth(app);

// Keep one durable Firebase Auth session across reloads, tabs, and OAuth redirects
if (typeof window !== "undefined" && typeof setPersistence === "function") {
  void setPersistence(auth, browserLocalPersistence).catch(() => {
    // Non-fatal in restricted/private browsing contexts; Firebase falls back automatically
  });
}

export const db = getFirestore(app, firebaseConfigRaw.firestoreDatabaseId || undefined);
export const googleProvider = new GoogleAuthProvider();
export const appleProvider = new OAuthProvider("apple.com");
appleProvider.addScope("email");
appleProvider.addScope("name");

/**
 * Apple Sign-In on Firebase Web requires Apple Developer Services ID, Team ID,
 * Key ID, and .p8 private key configured in Firebase Console -> Authentication -> Sign-in method -> Apple.
 * On project yodeling-moonlight-vnn32, apple.com currently returns OPERATION_NOT_ALLOWED
 * ("The identity provider configuration is not found"). Keep honestly disabled unless explicitly enabled.
 */
export const APPLE_AUTH_ENABLED =
  typeof import.meta !== "undefined" &&
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_ENABLE_APPLE_AUTH === "true";

export const AUTH_RETURN_PATH_KEY = "stockbloc_auth_return_path";
export const AUTH_RETURN_SCROLL_KEY = "stockbloc_auth_return_scroll_y";

export function saveAuthReturnPath(path?: string): void {
  if (typeof window === "undefined") return;
  try {
    const target =
      path || `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (target && target.startsWith("/")) {
      sessionStorage.setItem(AUTH_RETURN_PATH_KEY, target);
    }
    if (typeof window.scrollY === "number" && Number.isFinite(window.scrollY)) {
      sessionStorage.setItem(AUTH_RETURN_SCROLL_KEY, String(Math.max(0, Math.round(window.scrollY))));
    }
  } catch {
    // ignore storage errors
  }
}

export function consumeAuthReturnPath(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = sessionStorage.getItem(AUTH_RETURN_PATH_KEY);
    if (saved) {
      sessionStorage.removeItem(AUTH_RETURN_PATH_KEY);
    }
    return saved && saved.startsWith("/") ? saved : null;
  } catch {
    return null;
  }
}

export function consumeAuthReturnScrollY(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(AUTH_RETURN_SCROLL_KEY);
    if (raw !== null) {
      sessionStorage.removeItem(AUTH_RETURN_SCROLL_KEY);
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return parsed;
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Detects legacy fake local-only fallback profiles created by older AuthModal error catches
 * (e.g. "guest_17..." or "user_17...") which caused the site to look logged in while Firebase Auth was null.
 */
export function isSyntheticFallbackUid(uid: unknown): boolean {
  return typeof uid === "string" && /^(guest|user)_\d{8,}$/.test(uid.trim());
}

export interface UserProfile {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  username?: string | null;
}

// Local profile mirror synced strictly from real Firebase Auth state (never fabricated on auth failure)
export const saveUserDataLocally = <T>(key: string, data: T) => {
  try {
    if (data === null || data === undefined) {
      localStorage.removeItem(`stockbloc_user_${key}`);
      if (key === "profile") {
        localStorage.removeItem("user_session");
        localStorage.removeItem("stock_bloc_profile");
      }
    } else {
      localStorage.setItem(`stockbloc_user_${key}`, JSON.stringify(data));
      if (key === "profile") {
        localStorage.setItem(
          "user_session",
          typeof data === "object" ? JSON.stringify(data) : String(data)
        );
      }
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("stockbloc_auth_changed", { detail: { key, data } })
      );
      window.dispatchEvent(new Event("storage"));
    }
  } catch (e) {
    console.warn("Unable to save locally", e);
  }
};

export const getUserDataLocally = <T>(key: string, fallback: T | null = null): T | null => {
  try {
    const raw =
      localStorage.getItem(`stockbloc_user_${key}`) ||
      (key === "profile"
        ? localStorage.getItem("user_session") || localStorage.getItem("stock_bloc_profile")
        : null);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    if (
      key === "profile" &&
      parsed &&
      typeof parsed === "object" &&
      isSyntheticFallbackUid((parsed as { uid?: unknown }).uid)
    ) {
      return fallback;
    }
    return parsed;
  } catch {
    return fallback;
  }
};
