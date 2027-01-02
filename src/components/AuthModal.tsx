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
  consumeAuthReturnScrollY,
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
  QrCode,
  RefreshCw,
  Clock,
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { useAuth } from "../contexts/AuthContext";
import { CrystalFacetsOverlay } from "./ui/CrystalSlab";
import { buildQrSvgPath } from "../utils/qrCodeSvg";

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

interface AuthProvidersProbe {
  apple?: {
    enabled?: boolean;
    configured?: boolean;
    redirectDomain?: string;
    missingEnvVars?: string[];
    setupSteps?: string[];
  };
  email?: {
    userNote?: string;
    consoleEnableSteps?: string[];
  };
  qr?: {
    enabled?: boolean;
    expirySeconds?: number;
  };
}

interface ActiveQrChallenge {
  pairingId: string;
  pollSecret: string;
  userCode: string;
  approveUrl: string;
  targetRoute: string;
  deviceLabel: string;
  expiresAtMs: number;
  status: "PENDING" | "APPROVED" | "DENIED" | "EXPIRED" | "CONSUMED";
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const {
    user: firebaseUser,
    currentUser: authSession,
    authRedirectError,
    clearAuthRedirectError,
    completeQrSignIn,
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
  const [providerProbe, setProviderProbe] = useState<AuthProvidersProbe | null>(null);
  const [showAppleSteps, setShowAppleSteps] = useState(false);
  const [showQrPanel, setShowQrPanel] = useState(false);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [qrChallenge, setQrChallenge] = useState<ActiveQrChallenge | null>(null);
  const [qrRemainingSec, setQrRemainingSec] = useState(0);

  const isAppleConfigured = Boolean(
    APPLE_AUTH_ENABLED && (providerProbe ? providerProbe.apple?.configured : true)
  );

  // Probe real server provider config when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void fetch("/api/v1/auth/providers", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json?.providers) {
          setProviderProbe(json.providers as AuthProvidersProbe);
        }
      })
      .catch(() => {
        // Non-fatal in offline/unit-test environments
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Reset QR state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setShowQrPanel(false);
      setQrChallenge(null);
      setQrError(null);
      setQrRemainingSec(0);
    }
  }, [isOpen]);

  const startQrChallenge = async () => {
    triggerHaptic("selection");
    saveAuthReturnPath();
    setShowQrPanel(true);
    setQrLoading(true);
    setQrError(null);
    setQrChallenge(null);
    try {
      const targetRoute =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}${window.location.hash}`
          : "/the-arena";
      const res = await fetch("/api/v1/auth/qr/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetRoute }),
      });
      const json = await res.json();
      if (!res.ok) {
        setQrError(json?.error || "Could not create QR sign-in code.");
        return;
      }
      const expMs = Date.parse(json.expiresAt) || Date.now() + 120_000;
      setQrChallenge({
        pairingId: json.pairingId,
        pollSecret: json.pollSecret,
        userCode: json.userCode,
        approveUrl: json.approveUrl,
        targetRoute: json.targetRoute || targetRoute,
        deviceLabel: json.deviceLabel || "Desktop / Car Browser",
        expiresAtMs: expMs,
        status: "PENDING",
      });
      setQrRemainingSec(Math.max(0, Math.ceil((expMs - Date.now()) / 1000)));
    } catch {
      setQrError("Could not reach Stock Bloc pairing server. Try Sign In with Google instead.");
    } finally {
      setQrLoading(false);
    }
  };

  // Live 1s countdown & 2s status polling for active QR challenge
  useEffect(() => {
    if (!isOpen || !showQrPanel || !qrChallenge || qrChallenge.status !== "PENDING") return;
    let active = true;

    const countdownId = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((qrChallenge.expiresAtMs - Date.now()) / 1000));
      setQrRemainingSec(rem);
      if (rem <= 0) {
        setQrChallenge((prev) => (prev ? { ...prev, status: "EXPIRED" } : prev));
      }
    }, 1000);

    const pollId = window.setInterval(async () => {
      if (!active) return;
      try {
        const res = await fetch(
          `/api/v1/auth/qr/status/${encodeURIComponent(qrChallenge.pairingId)}`,
          {
            cache: "no-store",
            headers: { "x-qr-poll-secret": qrChallenge.pollSecret },
          }
        );
        if (!active) return;
        if (res.status === 404 || res.status === 403) {
          const errJson = await res.json().catch(() => ({}));
          setQrError(errJson?.error || "QR pairing session expired. Generate a fresh QR code.");
          setQrChallenge((prev) => (prev ? { ...prev, status: "EXPIRED" } : prev));
          return;
        }
        if (!res.ok) return;
        const json = await res.json();
        const st = json?.pairingStatus as ActiveQrChallenge["status"] | undefined;
        if (!st || st === "PENDING") return;

        if (st === "APPROVED") {
          const consumeRes = await fetch("/api/v1/auth/qr/consume", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              pairingId: qrChallenge.pairingId,
              pollSecret: qrChallenge.pollSecret,
            }),
          });
          const consumed = await consumeRes.json().catch(() => ({}));
          if (!active) return;
          if (!consumeRes.ok) {
            setQrError(consumed?.error || "QR sign-in could not complete.");
            setQrChallenge((prev) => (prev ? { ...prev, status: "EXPIRED" } : prev));
            return;
          }
          try {
            await completeQrSignIn(consumed);
          } catch (exchangeErr: unknown) {
            if (!active) return;
            setQrError(
              exchangeErr instanceof Error
                ? exchangeErr.message
                : "Sign-in session exchange failed. Generate a fresh QR code or sign in with Google."
            );
            setQrChallenge((prev) => (prev ? { ...prev, status: "EXPIRED" } : prev));
            return;
          }
          if (!active) return;
          setQrChallenge((prev) => (prev ? { ...prev, status: "CONSUMED" } : prev));
          onClose();
        } else if (st === "DENIED" || st === "EXPIRED") {
          setQrChallenge((prev) => (prev ? { ...prev, status: st } : prev));
        }
      } catch {
        // transient network hiccup — next poll retries
      }
    }, 2000);

    return () => {
      active = false;
      window.clearInterval(countdownId);
      window.clearInterval(pollId);
    };
  }, [isOpen, showQrPanel, qrChallenge, completeQrSignIn, onClose]);

  const qrSvgData = React.useMemo(() => {
    if (!qrChallenge?.approveUrl) return null;
    try {
      return buildQrSvgPath(qrChallenge.approveUrl);
    } catch {
      return null;
    }
  }, [qrChallenge?.approveUrl]);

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
    const savedScrollY = consumeAuthReturnScrollY();
    if (typeof window !== "undefined" && savedReturnPath && savedReturnPath.startsWith("/")) {
      const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (currentPath !== savedReturnPath) {
        window.history.replaceState({}, "", savedReturnPath);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    }
    if (
      typeof window !== "undefined" &&
      typeof savedScrollY === "number" &&
      savedScrollY > 0 &&
      typeof window.scrollTo === "function"
    ) {
      const restore = () => {
        try {
          window.scrollTo(0, savedScrollY);
        } catch {
          // ignore jsdom unimplemented scrollTo
        }
      };
      if (typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(restore);
      } else {
        restore();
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

  const userInitial = (
    currentUser?.displayName ||
    currentUser?.email ||
    "S"
  )
    .trim()
    .charAt(0)
    .toUpperCase();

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
      className="fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-4 bg-[#020a18]/62 backdrop-blur-md animate-in fade-in duration-200 font-sans"
    >
      <div className="sb-liquid-glass-modal sb-x-sheet sb-arena-crystal-panel w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-6 relative text-white space-y-5">
        {/* Header with non-overlapping Close crystal button */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="sb-crystal-cut sb-crystal-cut--cyan p-2.5 text-[#00f5d4] shrink-0">
              <Database className="w-5 h-5 text-[#00f5d4]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] font-black uppercase tracking-wider text-[#00f5d4] font-mono leading-snug">
                Firebase Auth &amp; Cloud Firestore
              </span>
              <h3
                id="auth-modal-title"
                className="text-base sm:text-lg font-black text-white leading-tight mt-0.5 break-words"
              >
                Stock Bloc Account
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            data-crystal-tone="diamond"
            className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive min-w-[48px] min-h-[48px] flex items-center justify-center text-white shrink-0 cursor-pointer"
          >
            <CrystalFacetsOverlay variant="keycap" />
            <X className="w-5 h-5 text-white" aria-hidden="true" />
          </button>
        </div>

        {currentUser ? (
          <div className="space-y-4">
            {/* User Profile Crystal Card */}
            <div className="sb-crystal-cut sb-crystal-cut--emerald p-4 flex items-center gap-3">
              {currentUser.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt="Profile"
                  className="w-12 h-12 rounded-lg object-cover border border-[#00f5d4]/70 shrink-0"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="w-12 h-12 sb-crystal-cut sb-crystal-cut--cyan flex items-center justify-center text-base font-mono font-extrabold text-[#00f5d4] shrink-0"
                >
                  {userInitial}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-extrabold text-white truncate">
                    {currentUser.displayName || "Stock Bloc Member"}
                  </h4>
                  <span className="sb-crystal-gem-pill inline-flex items-center px-2.5 bg-[#083044]/55 text-[9.5px] font-mono font-bold text-[#00f5d4] shrink-0">
                    {providerBadge}
                  </span>
                </div>
                <p className="text-xs text-slate-200 truncate font-mono">
                  {currentUser.email || "Synced Firebase Account"}
                </p>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300 mt-1">
                  <Check className="w-3 h-3" aria-hidden="true" />
                  <span>Unified Firebase Session Active (Site &amp; Arena)</span>
                </span>
              </div>
            </div>

            {/* Saved Records Summary */}
            <div className="space-y-2 p-3.5 sb-crystal-cut sb-crystal-cut--teal">
              <h5 className="text-xs font-extrabold text-[#5efce8] flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5 text-[#00f5d4]" aria-hidden="true" />
                <span>Synced Personal Data Collections</span>
              </h5>
              <ul className="space-y-1 text-xs text-slate-200 font-mono">
                {savedRecords.map((rec, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00f5d4]" aria-hidden="true" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Privacy Toggle */}
            <div className="flex items-center justify-between p-3.5 sb-crystal-cut sb-crystal-cut--diamond">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#00f5d4]" aria-hidden="true" />
                <div>
                  <h5 className="text-xs font-bold text-white leading-none">Public Profile</h5>
                  <p className="text-[10px] text-slate-300 font-mono mt-1">
                    Show stats on leaderboards
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleTogglePrivacy}
                aria-label="Toggle public profile"
                aria-pressed={isProfilePublic}
                className={`w-11 h-6 rounded-full relative transition-colors cursor-pointer ${
                  isProfilePublic ? "bg-emerald-500" : "bg-slate-700"
                }`}
              >
                <div
                  className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
                    isProfilePublic ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {confirmSignOut ? (
              <div
                data-testid="auth-modal-logout-confirm"
                className="sb-crystal-cut sb-crystal-cut--crimson p-3.5 space-y-2.5"
              >
                <p className="text-xs text-slate-100 leading-snug">
                  Sign out across the site and The Arena? Local guest Arena progress stays preserved on this device.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmSignOut(false)}
                    data-crystal-tone="diamond"
                    className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive min-h-[48px] py-2 text-white font-extrabold text-xs cursor-pointer"
                  >
                    <CrystalFacetsOverlay />
                    <span>Cancel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    data-crystal-tone="crimson"
                    data-testid="auth-modal-confirm-signout-btn"
                    className="sb-hologlass-btn sb-hologlass-btn--rose sb-crystal-slab sb-crystal-slab--crimson sb-crystal-slab--interactive min-h-[48px] py-2 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CrystalFacetsOverlay />
                    <LogOut className="w-4 h-4 text-rose-200" aria-hidden="true" />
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
                data-crystal-tone="crimson"
                data-testid="auth-modal-signout-btn"
                className="sb-hologlass-btn sb-hologlass-btn--rose sb-crystal-slab sb-crystal-slab--crimson sb-crystal-slab--interactive min-h-[48px] w-full py-3 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <CrystalFacetsOverlay />
                <LogOut className="w-4 h-4 text-rose-200" aria-hidden="true" />
                <span>Sign Out Account</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-slate-200 leading-relaxed">
              Sign in with one unified Stock Bloc Firebase account to save your Arena rank, claim guest runs, reserve your @handle, and sync watchlists across devices.
            </p>

            {/* OAuth Providers (Honest Status — Google Enabled, Apple Unavailable Until Configured, Zero Fake QR) */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                data-crystal-tone="cyan"
                data-testid="auth-google-btn"
                className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[48px] w-full px-4 py-3 text-white font-extrabold text-xs flex items-center justify-between gap-2 cursor-pointer"
              >
                <CrystalFacetsOverlay />
                <span className="inline-flex items-center gap-2">
                  <LogIn className="w-4 h-4 text-[#00f5d4]" aria-hidden="true" />
                  <span>{loading ? "Authenticating..." : "Sign In with Google"}</span>
                </span>
                <span className="sb-crystal-gem-pill inline-flex items-center px-2.5 bg-[#063a30]/58 text-[9.5px] font-mono font-extrabold text-emerald-300">
                  ENABLED
                </span>
              </button>

              {isAppleConfigured ? (
                <button
                  type="button"
                  onClick={handleAppleSignIn}
                  disabled={loading}
                  data-crystal-tone="diamond"
                  data-testid="auth-apple-btn"
                  className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive min-h-[48px] w-full px-4 py-3 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CrystalFacetsOverlay />
                  <svg
                    className="w-4 h-4 fill-white"
                    viewBox="0 0 384 512"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
                  </svg>
                  <span>{loading ? "Authenticating..." : "Sign In with Apple"}</span>
                </button>
              ) : (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    data-crystal-tone="diamond"
                    data-testid="auth-apple-disabled-btn"
                    className="sb-crystal-cut sb-crystal-cut--diamond min-h-[48px] w-full py-2.5 px-3.5 text-slate-300 font-bold text-xs flex items-center justify-between gap-2 opacity-75 cursor-not-allowed"
                  >
                    <span className="inline-flex items-center gap-2">
                      <svg
                        className="w-4 h-4 fill-slate-300"
                        viewBox="0 0 384 512"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                      >
                        <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
                      </svg>
                      <span>Sign In with Apple · Unavailable</span>
                    </span>
                    <span className="text-[9.5px] font-mono uppercase tracking-wider text-slate-400">
                      Not Configured
                    </span>
                  </button>
                  <div
                    data-testid="auth-apple-disabled-note"
                    className="text-[10.5px] text-slate-300 font-mono leading-snug px-1 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        Apple Sign-In stays disabled until Apple Developer credentials are configured. Use Google above.
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAppleSteps((v) => !v)}
                        className="text-[#5efce8] underline shrink-0 cursor-pointer"
                      >
                        {showAppleSteps ? "Hide steps" : "Setup steps"}
                      </button>
                    </div>
                    {showAppleSteps && (
                      <ol className="list-decimal list-inside space-y-0.5 text-[10px] text-cyan-100/85 pt-1">
                        <li>Apple Developer Portal: create Services ID + Sign in with Apple Key (.p8).</li>
                        <li>Add domain stockbloc.ai.studio &amp; return URL https://yodeling-moonlight-vnn32.firebaseapp.com/__/auth/handler.</li>
                        <li>Firebase Console → Authentication → Sign-in method → Apple → enter Services ID, Team ID, Key ID, and .p8 key.</li>
                        <li>Set APPLE_SERVICES_ID, APPLE_TEAM_ID, APPLE_KEY_ID, and VITE_ENABLE_APPLE_AUTH=true.</li>
                      </ol>
                    )}
                  </div>
                </div>
              )}

              {/* Real One-Time Phone QR Sign-In (Tesla / Desktop) */}
              <button
                type="button"
                onClick={() => {
                  if (showQrPanel && qrChallenge?.status === "PENDING") {
                    setShowQrPanel(false);
                  } else {
                    void startQrChallenge();
                  }
                }}
                disabled={qrLoading}
                data-crystal-tone="teal"
                data-testid="auth-qr-toggle-btn"
                className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--teal sb-crystal-slab--interactive min-h-[48px] w-full px-4 py-3 text-white font-extrabold text-xs flex items-center justify-between gap-2 cursor-pointer"
              >
                <CrystalFacetsOverlay />
                <span className="inline-flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-[#5efce8]" aria-hidden="true" />
                  <span>
                    {qrLoading
                      ? "Generating 2-Min QR..."
                      : showQrPanel
                      ? "Hide Phone QR Code"
                      : "Sign In with Phone QR (Tesla / Desktop)"}
                  </span>
                </span>
                <span className="sb-crystal-gem-pill inline-flex items-center px-2 bg-[#063a30]/58 text-[9.5px] font-mono font-extrabold text-[#5efce8]">
                  2 MIN · 1-USE
                </span>
              </button>

              {showQrPanel && (
                <div
                  data-testid="auth-qr-panel"
                  className="sb-crystal-cut sb-crystal-cut--cyan p-3.5 space-y-3"
                >
                  {qrError && (
                    <div
                      role="alert"
                      className="rounded border border-rose-500/45 bg-rose-950/35 px-3 py-2 text-[11px] font-mono text-rose-200"
                    >
                      {qrError}
                    </div>
                  )}

                  {qrChallenge && qrChallenge.status === "PENDING" && qrSvgData ? (
                    <div className="flex flex-col sm:flex-row items-center gap-3.5">
                      <div className="bg-white p-2 rounded-lg shrink-0 shadow-[0_0_18px_rgba(0,245,212,0.3)]">
                        <svg
                          data-testid="auth-qr-svg"
                          viewBox={`0 0 ${qrSvgData.viewBoxSize} ${qrSvgData.viewBoxSize}`}
                          className="w-36 h-36 block"
                          role="img"
                          aria-label={`QR code to approve Stock Bloc sign-in (${qrChallenge.userCode})`}
                        >
                          <rect width="100%" height="100%" fill="#ffffff" />
                          <path d={qrSvgData.pathD} fill="#041120" />
                        </svg>
                      </div>
                      <div className="space-y-1.5 text-center sm:text-left min-w-0 flex-1">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-[#5efce8] font-bold">
                          Scan with your signed-in phone
                        </div>
                        <p className="text-[11px] text-slate-200 leading-snug">
                          Point your phone camera at this QR to approve{" "}
                          <strong className="text-white" data-testid="auth-qr-device-label">
                            {qrChallenge.deviceLabel}
                          </strong>
                          . No password is inside this QR.
                        </p>
                        <div className="rounded-md border border-cyan-300/25 bg-[#041426]/65 px-2.5 py-1.5 space-y-0.5">
                          <div className="flex items-center justify-center sm:justify-between gap-2">
                            <span className="text-[10px] font-mono uppercase text-slate-300">
                              Manual Code:
                            </span>
                            <span
                              data-testid="auth-qr-user-code"
                              className="font-mono text-base font-black tracking-[0.22em] text-[#00f5d4]"
                            >
                              {qrChallenge.userCode}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-slate-300/90">
                            Fallback: open <span className="text-white">/auth/pair</span> on phone &amp; enter code
                          </div>
                        </div>
                        <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[11px] font-mono text-cyan-100/90 tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-[#00f5d4]" aria-hidden="true" />
                          <span>
                            Expires in {Math.floor(qrRemainingSec / 60)}:
                            {String(qrRemainingSec % 60).padStart(2, "0")} · 1-time use
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : qrChallenge &&
                    (qrChallenge.status === "DENIED" || qrChallenge.status === "EXPIRED") ? (
                    <div className="space-y-2.5 text-center">
                      {!qrError && (
                        <p className="text-xs font-mono text-rose-200">
                          {qrChallenge.status === "DENIED"
                            ? "Sign-in request was denied on your phone."
                            : "QR code expired after 2 minutes."}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => void startQrChallenge()}
                        data-testid="auth-qr-regenerate-btn"
                        className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[42px] px-4 py-2 text-xs font-mono font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CrystalFacetsOverlay />
                        <RefreshCw className="w-3.5 h-3.5 text-[#5efce8]" aria-hidden="true" />
                        <span>Generate Fresh QR</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 my-2">
              <div className="h-px bg-cyan-400/25 flex-1" />
              <span className="text-[10px] text-cyan-200 font-mono uppercase tracking-wider">
                Firebase Email / Password
              </span>
              <div className="h-px bg-cyan-400/25 flex-1" />
            </div>

            {/* Sign In / Sign Up Form Toggle */}
            <div className="grid grid-cols-2 gap-1.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signin");
                  setAuthError(null);
                }}
                aria-pressed={authMode === "signin"}
                data-crystal-tone={authMode === "signin" ? "teal" : "diamond"}
                className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--interactive min-h-[48px] py-1.5 inline-flex items-center justify-center cursor-pointer text-white ${
                  authMode === "signin"
                    ? "sb-crystal-slab--teal sb-crystal-slab--active sb-hologlass-btn--teal sb-hologlass-btn--active font-extrabold"
                    : "sb-crystal-slab--diamond sb-hologlass-btn--blue"
                }`}
              >
                <CrystalFacetsOverlay />
                <span className="relative z-[2] text-white">Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signup");
                  setAuthError(null);
                }}
                aria-pressed={authMode === "signup"}
                data-crystal-tone={authMode === "signup" ? "teal" : "diamond"}
                className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--interactive min-h-[48px] py-1.5 inline-flex items-center justify-center cursor-pointer text-white ${
                  authMode === "signup"
                    ? "sb-crystal-slab--teal sb-crystal-slab--active sb-hologlass-btn--teal sb-hologlass-btn--active font-extrabold"
                    : "sb-crystal-slab--diamond sb-hologlass-btn--blue"
                }`}
              >
                <CrystalFacetsOverlay />
                <span className="relative z-[2] text-white">Register</span>
              </button>
            </div>

            <p
              data-testid="auth-email-provider-note"
              className="text-[10.5px] text-slate-300 font-mono leading-snug px-1"
            >
              Authenticates directly with Firebase Email/Password (admin: Firebase Console → Authentication → Sign-in method → Email/Password → Enable). Sign in with Google works right now; never creates a fake account.
            </p>

            {/* Email / Password Form */}
            <form onSubmit={handleEmailAuth} className="space-y-3">
              <div className="relative">
                <Mail className="w-4 h-4 text-cyan-300/80 absolute left-3.5 top-3.5" aria-hidden="true" />
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="name@company.com"
                  data-testid="auth-email-input"
                  className="min-h-[48px] w-full pl-10 pr-3 py-2.5 rounded-lg bg-[#071f36]/48 border border-cyan-400/35 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#00f5d4]"
                />
              </div>

              <div className="relative">
                <Lock className="w-4 h-4 text-cyan-300/80 absolute left-3.5 top-3.5" aria-hidden="true" />
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••••••"
                  data-testid="auth-password-input"
                  className="min-h-[48px] w-full pl-10 pr-3 py-2.5 rounded-lg bg-[#071f36]/48 border border-cyan-400/35 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#00f5d4]"
                />
              </div>

              {authError && (
                <div
                  role="alert"
                  data-testid="auth-error-banner"
                  className="sb-crystal-cut sb-crystal-cut--crimson px-3 py-2 text-[11px] text-rose-200 font-mono flex items-start gap-2 leading-snug"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                data-crystal-tone="sapphire"
                data-testid="auth-email-submit-btn"
                className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--interactive sb-hologlass-btn--active min-h-[48px] w-full py-3 inline-flex items-center justify-center text-white font-black text-xs cursor-pointer"
              >
                <CrystalFacetsOverlay />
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
