import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  ChevronDown,
  Cloud,
  LogIn,
  LogOut,
  Trophy,
  X,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { saveAuthReturnPath } from "../lib/firebase";
import { triggerHaptic } from "../utils/haptics";
import { CrystalFacetsOverlay } from "./ui/CrystalSlab";

export interface AccountMenuChipProps {
  onOpenAuth: () => void;
  variant?: "header" | "arena";
  /** Optional overrides (used by Arena when automated tests pass authUserOverride) */
  overrideSignedIn?: boolean;
  overrideHandle?: string | null;
  overrideEmail?: string | null;
  overrideDisplayName?: string | null;
  overrideSbIq?: number | null;
  overrideRank?: number | null;
  overrideOnSignOut?: () => Promise<void> | void;
  testIdPrefix?: string;
}

export function resolveAccountDisplayIdentity(input: {
  arenaHandle?: string | null;
  username?: string | null;
  email?: string | null;
  displayName?: string | null;
}): {
  chipLabel: string;
  arenaHandleDisplay: string;
  playingAsLabel: string;
  avatarInitial: string;
} {
  const cleanArenaHandle = (input.arenaHandle || "").trim().replace(/^@+/, "");
  const cleanEmail = (input.email || "").trim();
  const cleanDisplayName = (input.displayName || "").trim();
  const cleanUsername = (input.username || "").trim().replace(/^@+/, "");

  // Prefer verified Arena @handle, then email, then display name
  let chipLabel = "Account";
  if (cleanArenaHandle) {
    chipLabel = `@${cleanArenaHandle}`;
  } else if (cleanEmail) {
    chipLabel = cleanEmail;
  } else if (cleanUsername && cleanUsername !== "Stock Bloc Member") {
    chipLabel = `@${cleanUsername}`;
  } else if (cleanDisplayName) {
    chipLabel = cleanDisplayName;
  }

  const arenaHandleDisplay = cleanArenaHandle ? `@${cleanArenaHandle}` : "Not set";
  const playingAsLabel = cleanArenaHandle
    ? `Playing as @${cleanArenaHandle}`
    : cleanEmail
      ? `Playing as ${cleanEmail}`
      : cleanDisplayName
        ? `Playing as ${cleanDisplayName}`
        : "Playing as Signed-In Pilot";

  const initialSource =
    cleanArenaHandle || cleanDisplayName || cleanEmail || cleanUsername || "S";
  const match = initialSource.match(/[A-Za-z0-9]/);
  const avatarInitial = (match ? match[0] : "S").toUpperCase();

  return {
    chipLabel,
    arenaHandleDisplay,
    playingAsLabel,
    avatarInitial,
  };
}

export const AccountMenuChip: React.FC<AccountMenuChipProps> = ({
  onOpenAuth,
  variant = "header",
  overrideSignedIn,
  overrideHandle,
  overrideEmail,
  overrideDisplayName,
  overrideSbIq,
  overrideRank,
  overrideOnSignOut,
  testIdPrefix = "header-account",
}) => {
  const {
    isAuthenticated,
    currentUser,
    username,
    arenaProfile,
    arenaRank,
    signOutUser,
  } = useAuth();

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number }>({
    top: 64,
    right: 12,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const signedIn =
    overrideSignedIn !== undefined ? overrideSignedIn : isAuthenticated;

  const resolvedHandle =
    overrideHandle !== undefined ? overrideHandle : arenaProfile?.handle ?? null;
  const resolvedEmail =
    overrideEmail !== undefined ? overrideEmail : currentUser?.email ?? null;
  const resolvedDisplayName =
    overrideDisplayName !== undefined
      ? overrideDisplayName
      : currentUser?.displayName ?? null;
  const resolvedSbIq =
    overrideSbIq !== undefined
      ? overrideSbIq
      : arenaProfile && arenaProfile.verifiedRunsCount > 0
        ? arenaProfile.bestSbIq
        : null;
  const resolvedRank =
    overrideRank !== undefined ? overrideRank : arenaRank ?? null;

  const identity = resolveAccountDisplayIdentity({
    arenaHandle: resolvedHandle,
    username,
    email: resolvedEmail,
    displayName: resolvedDisplayName,
  });

  // Close menus automatically whenever auth transitions to signed-out
  useEffect(() => {
    if (!signedIn) {
      setMenuOpen(false);
      setConfirmLogoutOpen(false);
    }
  }, [signedIn]);

  const updateMenuPosition = useCallback(() => {
    if (!triggerRef.current || typeof window === "undefined") return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth || 390;
    const viewportH = window.innerHeight || 844;
    const popoverWidth = Math.min(296, Math.max(240, viewportW - 16));
    const rightGap = Math.max(
      8,
      Math.min(viewportW - popoverWidth - 8, viewportW - rect.right)
    );
    const preferredTop = rect.bottom + 8;
    const clampedTop = Math.min(preferredTop, Math.max(12, viewportH - 360));
    setMenuPos({
      top: Math.max(8, Math.round(clampedTop)),
      right: Math.max(8, Math.round(rightGap)),
    });
  }, []);

  useLayoutEffect(() => {
    if (!menuOpen) return;
    updateMenuPosition();
  }, [menuOpen, updateMenuPosition]);

  useEffect(() => {
    if (!menuOpen) return;
    const onResizeOrScroll = () => updateMenuPosition();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
      }
    };
    const onOutsideInteract = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setMenuOpen(false);
    };
    window.addEventListener("resize", onResizeOrScroll);
    window.addEventListener("scroll", onResizeOrScroll, true);
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onOutsideInteract);
    document.addEventListener("touchstart", onOutsideInteract, { passive: true });
    return () => {
      window.removeEventListener("resize", onResizeOrScroll);
      window.removeEventListener("scroll", onResizeOrScroll, true);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onOutsideInteract);
      document.removeEventListener("touchstart", onOutsideInteract);
    };
  }, [menuOpen, updateMenuPosition]);

  useEffect(() => {
    if (!confirmLogoutOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !signingOut) {
        setConfirmLogoutOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmLogoutOpen, signingOut]);

  const handleOpenSignIn = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    triggerHaptic("selection");
    saveAuthReturnPath();
    if (typeof onOpenAuth === "function") {
      onOpenAuth();
    } else if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("open-auth-modal"));
    }
  };

  const handleToggleMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    triggerHaptic("selection");
    setMenuOpen((prev) => !prev);
  };

  const handleRequestLogout = () => {
    triggerHaptic("light");
    setMenuOpen(false);
    setConfirmLogoutOpen(true);
  };

  const handleConfirmLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    triggerHaptic("medium");
    try {
      if (overrideOnSignOut) {
        await overrideOnSignOut();
      } else {
        await signOutUser();
      }
    } finally {
      setSigningOut(false);
      setConfirmLogoutOpen(false);
      setMenuOpen(false);
    }
  };

  if (!signedIn) {
    return (
      <button
        type="button"
        onClick={handleOpenSignIn}
        data-testid={`${testIdPrefix}-signin-btn`}
        data-crystal-tone="cyan"
        className={`relative z-[2] touch-manipulation sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--cut-sm sb-crystal-slab--interactive min-h-[44px] ${
          variant === "header" ? "px-2.5 sm:px-3" : "px-3.5"
        } py-1.5 text-white text-[11px] sm:text-xs font-extrabold tracking-wide inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap`}
      >
        <CrystalFacetsOverlay />
        <LogIn className="w-3.5 h-3.5 text-[#5efce8] shrink-0" aria-hidden="true" />
        <span>Sign In</span>
      </button>
    );
  }

  const popoverNode =
    menuOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Account menu"
            data-testid="account-menu-popover"
            style={{
              position: "fixed",
              top: `${menuPos.top}px`,
              right: `${menuPos.right}px`,
              zIndex: 110,
            }}
            className="fixed z-[110] w-[min(296px,calc(100vw-16px))]"
          >
            <div
              data-testid="account-menu-card"
              className="sb-liquid-glass-modal max-h-[calc(100dvh-24px)] overflow-y-auto rounded-2xl border border-emerald-400/40 bg-[#05101d]/98 p-3.5 text-white shadow-[0_20px_50px_rgba(0,0,0,0.85)] space-y-3"
            >
            {/* Identity Header */}
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/12">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-9 h-9 rounded-full bg-emerald-500/20 border border-emerald-400/75 text-emerald-200 font-mono text-sm font-black inline-flex items-center justify-center shrink-0"
                >
                  {identity.avatarInitial}
                </span>
                <div className="min-w-0">
                  <div
                    data-testid="account-menu-playing-as"
                    className="text-xs font-extrabold text-white truncate"
                  >
                    {identity.playingAsLabel}
                  </div>
                  {resolvedEmail && identity.chipLabel !== resolvedEmail && (
                    <div className="text-[10.5px] font-mono text-slate-300 truncate">
                      {resolvedEmail}
                    </div>
                  )}
                  <div className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-300 mt-0.5">
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                    />
                    <span>Signed In</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close account menu"
                className="min-w-[36px] min-h-[36px] rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4 text-white" aria-hidden="true" />
              </button>
            </div>

            {/* Arena Handle, SB IQ, Rank */}
            <div className="grid grid-cols-3 gap-1.5 font-mono">
              <div className="col-span-3 rounded-xl border border-cyan-400/25 bg-[#040c18] px-2.5 py-2 flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider text-slate-300">
                  Arena Handle
                </span>
                <strong
                  data-testid="account-menu-handle"
                  className="text-xs font-extrabold text-[#00f5d4] truncate"
                >
                  {identity.arenaHandleDisplay}
                </strong>
              </div>
              <div className="col-span-2 rounded-xl border border-white/12 bg-[#040c18] px-2.5 py-2 flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider text-slate-300">
                  SB IQ
                </span>
                <strong
                  data-testid="account-menu-sbiq"
                  className="text-sm font-black text-white tabular-nums"
                >
                  {resolvedSbIq !== null ? resolvedSbIq : "—"}
                </strong>
              </div>
              <div className="col-span-1 rounded-xl border border-cyan-400/30 bg-[#040c18] px-2 py-2 flex flex-col items-center justify-center">
                <span className="text-[9px] uppercase tracking-wider text-slate-300 flex items-center gap-0.5">
                  <Trophy className="w-2.5 h-2.5 text-cyan-300" aria-hidden="true" />
                  <span>Rank</span>
                </span>
                <strong
                  data-testid="account-menu-rank"
                  className="text-xs font-black text-cyan-200 tabular-nums mt-0.5"
                >
                  {resolvedRank ? `#${resolvedRank}` : "—"}
                </strong>
              </div>
            </div>

            {/* Cloud Sync Status */}
            <div
              data-testid="account-menu-sync-status"
              className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-2.5 py-2 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Cloud className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-[11px] font-mono font-extrabold text-emerald-200 leading-tight">
                    Sync On
                  </div>
                  <div className="text-[10px] text-slate-200 leading-tight truncate">
                    Site &amp; Arena Firebase session
                  </div>
                </div>
              </div>
              <CheckCircle2
                className="w-4 h-4 text-emerald-400 shrink-0"
                aria-hidden="true"
              />
            </div>

            {/* Clear Sign Out Button */}
            <button
              type="button"
              role="menuitem"
              onClick={handleRequestLogout}
              data-testid="account-menu-signout-btn"
              className="sb-hologlass-btn sb-hologlass-btn--rose min-h-[44px] w-full py-2.5 px-3 rounded-xl text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-rose-200 shrink-0" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
            </div>
          </div>,
          document.body
        )
      : null;

  const confirmDialogNode =
    confirmLogoutOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            data-testid="logout-confirm-dialog"
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl font-sans"
          >
            <div className="sb-liquid-glass-modal w-full max-w-sm rounded-3xl border border-rose-400/40 bg-[#061120] p-5 text-white space-y-4 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="text-[10px] font-mono font-extrabold uppercase tracking-wider text-rose-300">
                    Confirm Sign Out
                  </span>
                  <h3
                    id="logout-confirm-title"
                    className="text-base font-black text-white leading-tight"
                  >
                    Sign Out of {identity.chipLabel}?
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => setConfirmLogoutOpen(false)}
                  aria-label="Cancel sign out"
                  className="min-w-[40px] min-h-[40px] rounded-full border border-white/20 bg-white/5 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4 text-white" aria-hidden="true" />
                </button>
              </div>

              <p className="text-xs text-slate-200 leading-relaxed">
                This clears your Firebase session across the site and The Arena. Your
                local guest Arena progress stays preserved on this device, and you will
                stay on this page signed out.
              </p>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => setConfirmLogoutOpen(false)}
                  data-testid="logout-cancel-btn"
                  className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[44px] px-3 py-2 rounded-xl text-xs font-extrabold text-white inline-flex items-center justify-center cursor-pointer"
                >
                  <span>Cancel</span>
                </button>
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => void handleConfirmLogout()}
                  data-testid="logout-confirm-btn"
                  className="sb-hologlass-btn sb-hologlass-btn--rose min-h-[44px] px-3 py-2 rounded-xl text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 text-white shrink-0" aria-hidden="true" />
                  <span>{signingOut ? "Signing Out..." : "Sign Out"}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggleMenu}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={`Account menu for ${identity.chipLabel} (Signed In)`}
        data-testid={`${testIdPrefix}-chip`}
        data-crystal-tone="emerald"
        className={`relative z-[2] touch-manipulation sb-hologlass-btn sb-hologlass-btn--green sb-crystal-slab sb-crystal-slab--emerald sb-crystal-slab--cut-sm sb-crystal-slab--interactive min-h-[44px] ${
          variant === "header"
            ? "px-2 sm:px-2.5 max-w-[144px] sm:max-w-[260px]"
            : "px-2.5 sm:px-3 max-w-[210px] sm:max-w-[260px]"
        } py-1 text-white inline-flex items-center gap-1.5 sm:gap-2 shrink-0 cursor-pointer`}
      >
        <CrystalFacetsOverlay />
        <span
          data-testid={`${testIdPrefix}-avatar-initial`}
          aria-hidden="true"
          className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-emerald-500/25 border border-emerald-400/80 text-emerald-100 font-mono text-[11px] sm:text-xs font-black inline-flex items-center justify-center shrink-0"
        >
          {identity.avatarInitial}
        </span>

        <span className="flex flex-col items-start text-left min-w-0 leading-tight">
          <span
            data-testid={`${testIdPrefix}-identity`}
            className="text-[11px] sm:text-xs font-extrabold text-white truncate max-w-[96px] sm:max-w-[148px]"
          >
            {identity.chipLabel}
          </span>
          <span
            data-testid={`${testIdPrefix}-signed-in-badge`}
            className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-mono font-extrabold text-emerald-300 leading-none mt-0.5 whitespace-nowrap"
          >
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
            />
            <span>Signed In</span>
          </span>
        </span>

        <ChevronDown
          className={`w-3.5 h-3.5 text-emerald-200 shrink-0 transition-transform ${
            menuOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {popoverNode}
      {confirmDialogNode}
    </>
  );
};
