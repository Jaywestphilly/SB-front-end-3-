import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  auth,
  db,
  googleProvider,
  appleProvider,
  APPLE_AUTH_ENABLED,
  UserProfile,
  saveUserDataLocally,
  getUserDataLocally,
  saveAuthReturnPath,
  consumeAuthReturnPath,
} from "../lib/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import {
  signInWithPopup,
  signInWithRedirect,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  getAdditionalUserInfo,
} from "firebase/auth";
import {
  LogIn,
  LogOut,
  X,
  Check,
  Save,
  Database,
  Mail,
  Lock,
  Eye,
  AlertCircle,
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { useAuth } from "../contexts/AuthContext";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function isTopLevelWindow(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

export function formatFirebaseAuthError(
  err: unknown,
  provider: "google" | "apple" | "email"
): string {
  const code = String((err as { code?: string })?.code || "").trim();
  const message = String((err as { message?: string })?.message || "");

  if (
    code === "auth/operation-not-allowed" ||
    message.includes("PASSWORD_LOGIN_DISABLED") ||
    message.includes("OPERATION_NOT_ALLOWED")
  ) {
    if (provider === "email") {
      return "Email/password sign-in is disabled in Firebase Console for this project. Sign in with Google above to save your Arena rank, or enable Email/Password in Firebase Console → Authentication → Sign-in method.";
    }
    if (provider === "apple") {
      return "Sign in with Apple is not configured in Firebase Console (requires Apple Developer Services ID, Team ID, and key). Use Sign In with Google above.";
    }
    return "Google sign-in is currently disabled in Firebase Authentication settings.";
  }

  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Sign-in pop-up was closed before finishing. Tap the button again to continue.";
    case "auth/popup-blocked":
      return "Browser blocked the sign-in pop-up. Allow pop-ups for this site and try again.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Authentication. Open Stock Bloc on an authorized domain to sign in.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password. Double-check your credentials or switch to Register.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Switch to Sign In or use Google.";
    case "auth/weak-password":
      return "Password must be at least 6 characters long.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many sign-in attempts. Wait a minute and try again.";
    case "auth/account-exists-with-different-credential":
      return "An account already exists with this email under another sign-in method. Try Sign In with Google.";
    case "auth/network-request-failed":
      return "Network error while contacting Firebase Authentication. Check your connection and try again.";
    default:
      if (provider === "apple") {
        return "Sign in with Apple is unavailable until Apple Developer credentials are configured in Firebase Console. Use Sign In with Google above.";
      }
      if (provider === "google") {
        return "Google sign-in could not complete. Please allow pop-ups and try again.";
      }
      return "Email sign-in failed. Please verify your email and password or use Sign In with Google.";
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const {
    user: firebaseUser,
    currentUser: authSession,
    authRedirectError,
    clearAuthRedirectError,
    signOutUser,
  } = useAuth();

  const [loading, setLoading] = useState(false);
  const [savedRecords, setSavedRecords] = useState<string[]>([]);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [isProfilePublic, setIsProfilePublic] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  // Real Firebase Auth is the single source of truth — never fall back to synthetic local profiles
  const currentUser: UserProfile | null =
    firebaseUser && authSession
      ? {
          uid: firebaseUser.uid,
          displayName: authSession.displayName,
          email: authSession.email,
          photoURL: authSession.photoURL ?? null,
          username: authSession.username ?? null,
        }
      : null;

  useEffect(() => {
    if (!isOpen) return;

    if (authRedirectError) {
      setAuthError(authRedirectError);
      clearAuthRedirectError();
    }

    const localWatchlist = getUserDataLocally<unknown[]>("watchlist", []) || [];
    const localNotes = getUserDataLocally<unknown[]>("notes", []) || [];
    const localDisputes = getUserDataLocally<unknown[]>("credit_disputes", []) || [];
    setSavedRecords([
      `Watchlist Tickers & Targets: ${localWatchlist.length || 0}`,
      `Real Estate Deal Calculations: ${localNotes.length || 0}`,
      `Saved Credit Dispute Bureau Forms: ${localDisputes.length || 1}`,
    ]);
  }, [isOpen, authRedirectError, clearAuthRedirectError]);

  useEffect(() => {
    if (!firebaseUser) {
      setIsProfilePublic(false);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const docRef = doc(db, "users", firebaseUser.uid);
        const snap = await getDoc(docRef);
        if (active && snap.exists() && snap.data().isPublic !== undefined) {
          setIsProfilePublic(Boolean(snap.data().isPublic));
        }
      } catch {
        // ignore privacy fetch error
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const finalizeSignedInUser = async (
    signedUser: {
      uid: string;
      displayName: string | null;
      email: string | null;
      photoURL: string | null;
    },
    isNewUser: boolean
  ) => {
    const prof: UserProfile = {
      uid: signedUser.uid,
      displayName:
        signedUser.displayName || signedUser.email?.split("@")[0] || "Stock Bloc Member",
      email: signedUser.email,
      photoURL: signedUser.photoURL,
    };
    saveUserDataLocally("profile", prof);
    const savedReturnPath = consumeAuthReturnPath();
    if (typeof window !== "undefined" && savedReturnPath && savedReturnPath.startsWith("/")) {
      const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (currentPath !== savedReturnPath) {
        window.history.replaceState({}, "", savedReturnPath);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    }

    if (isNewUser) {
      try {
        const userRef = doc(db, "users", signedUser.uid);
        await setDoc(
          userRef,
          {
            uid: signedUser.uid,
            email: signedUser.email,
            displayName: prof.displayName,
            isNewAccount: true,
            hasCompletedOnboarding: true,
            createdAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch {
        // Non-fatal: Auth state is still active and Arena server verifies via Firebase ID token
      }
    }

    // Always close the modal after real Firebase sign-in so the user returns directly
    // to the exact page they signed in from in the same authenticated session.
    onClose();
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setAuthError(null);
    triggerHaptic("medium");
    saveAuthReturnPath();
    try {
      const res = await signInWithPopup(auth, googleProvider);
      const additionalInfo = getAdditionalUserInfo(res);
      const isNewUser = Boolean(additionalInfo?.isNewUser);
      await finalizeSignedInUser(res.user, isNewUser);
    } catch (err: unknown) {
      const code = String((err as { code?: string })?.code || "");
      // On standalone/mobile browsers where popups are blocked, fall back to redirect while
      // preserving /the-arena in sessionStorage so AuthProvider returns cleanly to /the-arena.
      if (
        (code === "auth/popup-blocked" ||
          code === "auth/operation-not-supported-in-this-environment") &&
        isTopLevelWindow() &&
        typeof signInWithRedirect === "function"
      ) {
        try {
          saveAuthReturnPath();
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr: unknown) {
          setAuthError(formatFirebaseAuthError(redirectErr, "google"));
        }
      } else {
        consumeAuthReturnPath();
        setAuthError(formatFirebaseAuthError(err, "google"));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAppleSignIn = async () => {
    if (!APPLE_AUTH_ENABLED) {
      setAuthError(
        "Sign in with Apple is not configured in Firebase Console (requires Apple Developer Services ID, Team ID, and key). Use Sign In with Google above."
      );
      return;
    }
    setLoading(true);
    setAuthError(null);
    triggerHaptic("medium");
    saveAuthReturnPath();
    try {
      const res = await signInWithPopup(auth, appleProvider);
      const additionalInfo = getAdditionalUserInfo(res);
      const isNewUser = Boolean(additionalInfo?.isNewUser);
      await finalizeSignedInUser(res.user, isNewUser);
    } catch (err: unknown) {
      consumeAuthReturnPath();
      setAuthError(formatFirebaseAuthError(err, "apple"));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedEmail = emailInput.trim();
    if (!cleanedEmail || !passwordInput) {
      setAuthError("Please enter both email and password.");
      return;
    }

    setLoading(true);
    setAuthError(null);
    triggerHaptic("medium");
    saveAuthReturnPath();

    try {
      if (authMode === "signup") {
        const res = await createUserWithEmailAndPassword(auth, cleanedEmail, passwordInput);
        await finalizeSignedInUser(res.user, true);
      } else {
        const res = await signInWithEmailAndPassword(auth, cleanedEmail, passwordInput);
        await finalizeSignedInUser(res.user, false);
      }
    } catch (err: unknown) {
      consumeAuthReturnPath();
      // NEVER fabricate a fake local-only profile when Firebase Email auth fails
      setAuthError(formatFirebaseAuthError(err, "email"));
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePrivacy = async () => {
    if (!currentUser) return;
    const newVal = !isProfilePublic;
    setIsProfilePublic(newVal);
    triggerHaptic("light");
    try {
      const docRef = doc(db, "users", currentUser.uid);
      await setDoc(docRef, { isPublic: newVal }, { merge: true });
    } catch (e) {
      console.error("Failed to update privacy", e);
      setIsProfilePublic(!newVal);
    }
  };

  const handleSignOut = async () => {
    triggerHaptic("medium");
    await signOutUser();
    setConfirmSignOut(false);
    onClose();
  };

  const providerBadge =
    authSession?.providerId === "google.com"
      ? "Google"
      : authSession?.providerId === "apple.com"
        ? "Apple"
        : authSession?.providerId === "password"
          ? "Email"
          : "Firebase";

  const modalNode = (
    <div
      data-testid="auth-modal-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose();
        }
      }}
      className="fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-xl animate-in fade-in duration-200 font-sans"
    >
      <div className="sb-liquid-glass-modal w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl p-5 sm:p-6 relative text-white space-y-5">
        {/* Header with non-overlapping Close button */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
              <Database className="w-5 h-5 text-amber-400" />
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] font-black uppercase tracking-wider text-amber-400 font-mono leading-snug">
                Firebase Auth &amp; Cloud Firestore
              </span>
              <h3
                id="auth-modal-title"
                className="text-base sm:text-lg font-black text-white leading-tight mt-0.5 break-words"
              >
                Stock Bloc User Account
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="sb-hologlass-btn sb-hologlass-btn--teal min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-white shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5 text-white" aria-hidden="true" />
          </button>
        </div>

        {currentUser ? (
          <div className="space-y-4">
            {/* User Profile Card */}
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-3">
              <img
                src={
                  currentUser.photoURL ||
                  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80"
                }
                alt="Profile"
                className="w-12 h-12 rounded-full object-cover border-2 border-amber-400"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-extrabold text-white truncate">
                    {currentUser.displayName || "Stock Bloc Member"}
                  </h4>
                  <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-[9.5px] font-mono font-bold text-[#00f5d4] shrink-0">
                    {providerBadge}
                  </span>
                </div>
                <p className="text-xs text-neutral-300 truncate font-mono">
                  {currentUser.email || "Synced Firebase Account"}
                </p>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400 mt-1">
                  <Check className="w-3 h-3" />
                  <span>Unified Firebase Session Active (Site &amp; Arena)</span>
                </span>
              </div>
            </div>

            {/* Saved Records Summary */}
            <div className="space-y-2 p-3.5 rounded-2xl bg-amber-950/30 border border-amber-500/30">
              <h5 className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5 text-amber-400" />
                <span>Synced Personal Data Collections</span>
              </h5>
              <ul className="space-y-1 text-xs text-neutral-300 font-mono">
                {savedRecords.map((rec, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Privacy Toggle */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-white/5 border border-white/10">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-cyan-400" />
                <div>
                  <h5 className="text-xs font-bold text-white leading-none">Public Profile</h5>
                  <p className="text-[10px] text-neutral-400 font-mono mt-1">
                    Show stats on leaderboards
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleTogglePrivacy}
                className={`w-10 h-6 rounded-full relative transition-colors cursor-pointer ${
                  isProfilePublic ? "bg-cyan-500" : "bg-neutral-600"
                }`}
              >
                <div
                  className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
                    isProfilePublic ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {confirmSignOut ? (
              <div
                data-testid="auth-modal-logout-confirm"
                className="rounded-2xl border border-rose-400/45 bg-rose-950/35 p-3.5 space-y-2.5"
              >
                <p className="text-xs text-slate-100 leading-snug">
                  Sign out across the site and The Arena? Local guest Arena progress stays preserved on this device.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmSignOut(false)}
                    className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[44px] py-2 rounded-xl text-white font-extrabold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    data-testid="auth-modal-confirm-signout-btn"
                    className="sb-hologlass-btn sb-hologlass-btn--rose min-h-[44px] py-2 rounded-xl text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-rose-200" />
                    <span>Confirm Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  setConfirmSignOut(true);
                }}
                data-testid="auth-modal-signout-btn"
                className="sb-hologlass-btn sb-hologlass-btn--rose min-h-[44px] w-full py-3 rounded-2xl text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-rose-300" />
                <span>Sign Out Account</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-neutral-200 leading-relaxed">
              Sign in with one unified Stock Bloc Firebase account to save your Arena rank, claim guest runs, reserve your @handle, and sync watchlists across devices.
            </p>

            {/* OAuth Buttons */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                data-testid="auth-google-btn"
                className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] w-full py-3 rounded-2xl text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4 text-[#00f5d4]" />
                <span>{loading ? "Authenticating..." : "Sign In with Google"}</span>
              </button>

              {APPLE_AUTH_ENABLED ? (
                <button
                  type="button"
                  onClick={handleAppleSignIn}
                  disabled={loading}
                  data-testid="auth-apple-btn"
                  className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] w-full py-3 rounded-2xl text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <svg
                    className="w-4 h-4 fill-white"
                    viewBox="0 0 384 512"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
                  </svg>
                  <span>{loading ? "Authenticating..." : "Sign In with Apple"}</span>
                </button>
              ) : (
                <div className="space-y-1">
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    data-testid="auth-apple-disabled-btn"
                    className="min-h-[44px] w-full py-2.5 px-3 rounded-2xl border border-white/15 bg-white/5 text-slate-300 font-bold text-xs flex items-center justify-center gap-2 opacity-65 cursor-not-allowed"
                  >
                    <svg
                      className="w-4 h-4 fill-slate-300"
                      viewBox="0 0 384 512"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
                    </svg>
                    <span>Sign In with Apple · Unavailable</span>
                  </button>
                  <p
                    data-testid="auth-apple-disabled-note"
                    className="text-[10.5px] text-slate-300 font-mono leading-snug px-1"
                  >
                    Apple Sign-In is disabled until Apple Developer credentials are configured in Firebase Console. Use Google above.
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 my-2">
              <div className="h-px bg-white/10 flex-1" />
              <span className="text-[10px] text-neutral-300 font-mono uppercase">
                or use email
              </span>
              <div className="h-px bg-white/10 flex-1" />
            </div>

            {/* Sign In / Sign Up Form Toggle */}
            <div className="flex gap-1.5 rounded-xl bg-white/5 p-1 border border-white/10 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signin");
                  setAuthError(null);
                }}
                aria-pressed={authMode === "signin"}
                className={`sb-hologlass-btn sb-hologlass-btn--amber min-h-[44px] flex-1 py-1.5 rounded-lg inline-flex items-center justify-center cursor-pointer text-white ${
                  authMode === "signin" ? "sb-hologlass-btn--active font-extrabold" : ""
                }`}
              >
                <span className="relative z-[2] text-white">Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signup");
                  setAuthError(null);
                }}
                aria-pressed={authMode === "signup"}
                className={`sb-hologlass-btn sb-hologlass-btn--amber min-h-[44px] flex-1 py-1.5 rounded-lg inline-flex items-center justify-center cursor-pointer text-white ${
                  authMode === "signup" ? "sb-hologlass-btn--active font-extrabold" : ""
                }`}
              >
                <span className="relative z-[2] text-white">Register</span>
              </button>
            </div>

            {/* Email / Password Form */}
            <form onSubmit={handleEmailAuth} className="space-y-3">
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="name@company.com"
                  data-testid="auth-email-input"
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white placeholder-neutral-400 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="relative">
                <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••••••"
                  data-testid="auth-password-input"
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white placeholder-neutral-400 focus:outline-none focus:border-amber-400"
                />
              </div>

              {authError && (
                <div
                  role="alert"
                  data-testid="auth-error-banner"
                  className="rounded-xl border border-rose-500/45 bg-rose-950/50 px-3 py-2 text-[11px] text-rose-200 font-mono flex items-start gap-2 leading-snug"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                data-testid="auth-email-submit-btn"
                className="sb-hologlass-btn sb-hologlass-btn--amber sb-hologlass-btn--active min-h-[44px] w-full py-3 rounded-2xl inline-flex items-center justify-center text-white font-black text-xs cursor-pointer"
              >
                <span className="relative z-[2] text-white">
                  {loading
                    ? "Processing..."
                    : authMode === "signin"
                      ? "Sign In with Email"
                      : "Create Quant Account"}
                </span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(modalNode, document.body)
    : modalNode;
};
