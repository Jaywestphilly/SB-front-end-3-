import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  LogIn,
  MonitorSmartphone,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { saveAuthReturnPath } from "../lib/firebase";
import { CrystalFacetsOverlay } from "./ui/CrystalSlab";
import type { ViewTab } from "../types";

export interface QrPairingInfo {
  pairingId: string;
  pairingStatus: "PENDING" | "APPROVED" | "DENIED" | "EXPIRED" | "CONSUMED";
  userCode: string;
  targetRoute: string;
  deviceLabel: string;
  expiresAt: string;
  remainingSeconds: number;
}

export interface ParsedQrParams {
  pairingId: string;
  userCode: string;
}

/**
 * Extracts QR pairing parameters from BOTH URL query string (?code=...&u=...)
 * and hash fragments (#code=...&u=... or #/auth/pair?code=...&u=...).
 * Supports primary param name "code" plus safe aliases ("pairingId", "session", "c").
 */
export function parseQrPairingParams(search: string, hash: string): ParsedQrParams {
  const readFromParams = (params: URLSearchParams): ParsedQrParams => ({
    pairingId: (
      params.get("code") ||
      params.get("pairingId") ||
      params.get("session") ||
      params.get("c") ||
      ""
    ).trim(),
    userCode: (params.get("u") || params.get("userCode") || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, ""),
  });

  const fromSearch = readFromParams(new URLSearchParams(search || ""));
  if (fromSearch.pairingId || fromSearch.userCode) {
    return fromSearch;
  }

  const rawHash = String(hash || "").replace(/^#/, "");
  if (!rawHash) {
    return { pairingId: "", userCode: "" };
  }

  const hashQueryIdx = rawHash.indexOf("?");
  const hashParamPart = hashQueryIdx >= 0 ? rawHash.slice(hashQueryIdx + 1) : rawHash;
  return readFromParams(new URLSearchParams(hashParamPart));
}

function readWindowQrParams(): ParsedQrParams {
  if (typeof window === "undefined") {
    return { pairingId: "", userCode: "" };
  }
  return parseQrPairingParams(window.location.search, window.location.hash);
}

interface QrApprovePageProps {
  onOpenAuth: () => void;
  onSelectTab: (tab: ViewTab) => void;
}

export const QrApprovePage: React.FC<QrApprovePageProps> = ({
  onOpenAuth,
  onSelectTab,
}) => {
  const { user, currentUser, isAuthenticated } = useAuth();
  const [urlParams, setUrlParams] = useState<ParsedQrParams>(() => readWindowQrParams());
  const [info, setInfo] = useState<QrPairingInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(readWindowQrParams().pairingId || readWindowQrParams().userCode));
  const [error, setError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<
    "idle" | "approving" | "denying" | "approved" | "denied"
  >("idle");
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [manualCodeInput, setManualCodeInput] = useState<string>("");
  const [manualLookupLoading, setManualLookupLoading] = useState<boolean>(false);

  // Re-parse pairing code if browser history/hash updates
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncParams = () => {
      const next = readWindowQrParams();
      setUrlParams((prev) =>
        prev.pairingId === next.pairingId && prev.userCode === next.userCode ? prev : next
      );
    };
    window.addEventListener("popstate", syncParams);
    window.addEventListener("hashchange", syncParams);
    return () => {
      window.removeEventListener("popstate", syncParams);
      window.removeEventListener("hashchange", syncParams);
    };
  }, []);

  const { pairingId, userCode: queryUserCode } = urlParams;

  const lookupByShortCode = useCallback(async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (clean.length < 6) {
      setError("Enter the 6-character code shown on your Tesla or desktop screen.");
      return;
    }
    setManualLookupLoading(true);
    setLoading(true);
    setError(null);
    setActionState("idle");
    try {
      const res = await fetch(`/api/v1/auth/qr/lookup/${encodeURIComponent(clean)}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          json?.error ||
            "Pairing code not found or expired. Generate a fresh QR code on your other screen."
        );
        setInfo(null);
      } else {
        setInfo(json as QrPairingInfo);
        setRemainingSec(Math.max(0, Number(json.remainingSeconds || 0)));
      }
    } catch {
      setError("Unable to reach Stock Bloc pairing server. Check your connection.");
    } finally {
      setManualLookupLoading(false);
      setLoading(false);
    }
  }, []);

  const loadInfo = useCallback(async () => {
    if (!pairingId) {
      if (queryUserCode && queryUserCode.length >= 6) {
        await lookupByShortCode(queryUserCode);
        return;
      }
      setInfo(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/auth/qr/info/${encodeURIComponent(pairingId)}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          json?.error ||
            "QR sign-in code not found or expired. Generate a fresh code on your other screen."
        );
        setInfo(null);
      } else {
        setInfo(json as QrPairingInfo);
        setRemainingSec(Math.max(0, Number(json.remainingSeconds || 0)));
      }
    } catch {
      setError("Unable to reach Stock Bloc pairing server. Check your connection.");
    } finally {
      setLoading(false);
    }
  }, [pairingId, queryUserCode, lookupByShortCode]);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

  useEffect(() => {
    if (!info || info.pairingStatus !== "PENDING" || remainingSec <= 0) return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [info, remainingSec]);

  const handleOpenPhoneSignIn = () => {
    saveAuthReturnPath();
    onOpenAuth();
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void lookupByShortCode(manualCodeInput);
  };

  const handleApprove = async () => {
    if (!info) return;
    if (!user || typeof user.getIdToken !== "function") {
      handleOpenPhoneSignIn();
      return;
    }
    setActionState("approving");
    setError(null);
    try {
      const idToken = await user.getIdToken();
      if (!idToken || idToken.startsWith("sb_qr_v1.")) {
        setActionState("idle");
        setError(
          "Approve from a phone signed in with Google or Email (a QR-paired browser cannot approve another device)."
        );
        return;
      }
      const res = await fetch("/api/v1/auth/qr/approve", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          pairingId: info.pairingId,
          userCode: info.userCode,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionState("idle");
        const code = String(json?.code || "");
        if (code === "QR_EXPIRED") {
          setInfo((prev) => (prev ? { ...prev, pairingStatus: "EXPIRED" } : prev));
        } else if (code === "QR_DENIED") {
          setInfo((prev) => (prev ? { ...prev, pairingStatus: "DENIED" } : prev));
        } else if (code === "QR_ALREADY_USED") {
          setInfo((prev) => (prev ? { ...prev, pairingStatus: "CONSUMED" } : prev));
        }
        setError(json?.error || "Could not approve device sign-in.");
        return;
      }
      setActionState("approved");
      setInfo((prev) => (prev ? { ...prev, pairingStatus: "APPROVED" } : prev));
    } catch {
      setActionState("idle");
      setError("Network error while approving device. Please try again.");
    }
  };

  const handleDeny = async () => {
    if (!info) return;
    setActionState("denying");
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/qr/deny", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pairingId: info.pairingId }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json?.error || "Could not deny pairing request.");
        setActionState("idle");
        return;
      }
      setActionState("denied");
      setInfo((prev) => (prev ? { ...prev, pairingStatus: "DENIED" } : prev));
    } catch {
      setActionState("idle");
      setError("Network error while denying request.");
    }
  };

  const isExpired =
    info?.pairingStatus === "EXPIRED" ||
    (info?.pairingStatus === "PENDING" && remainingSec <= 0);
  const isConsumed = info?.pairingStatus === "CONSUMED";
  const isApproved =
    actionState === "approved" || info?.pairingStatus === "APPROVED";
  const isDenied =
    actionState === "denied" || info?.pairingStatus === "DENIED";
  const canAct = Boolean(info && info.pairingStatus === "PENDING" && !isExpired);

  return (
    <div
      data-testid="qr-approve-page"
      className="w-full max-w-lg mx-auto px-4 pt-6 pb-[calc(var(--sb-x-dock-clear)+48px)]"
    >
      <div className="sb-crystal-video-card p-5 sm:p-6 space-y-5 text-white">
        <div className="flex items-center gap-3 border-b border-cyan-300/20 pb-4">
          <span className="sb-crystal-slab sb-crystal-slab--cyan w-11 h-11 inline-flex items-center justify-center shrink-0">
            <CrystalFacetsOverlay variant="keycap" />
            <MonitorSmartphone className="relative z-[2] w-5 h-5 text-white" aria-hidden="true" />
          </span>
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#00f5d4]">
              One-Time QR Device Sign-In
            </div>
            <h1 className="text-xl font-black font-display sb-glow-sapphire">
              Approve Sign-In Request
            </h1>
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center font-mono text-xs text-cyan-200">
            Verifying QR pairing session...
          </div>
        ) : !info ? (
          <div className="space-y-4">
            {error && (
              <div
                role="alert"
                data-testid="qr-approve-error"
                className="rounded-lg border border-rose-500/45 bg-rose-950/35 p-3.5 flex items-start gap-2.5 text-xs text-rose-200"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form
              onSubmit={handleManualSubmit}
              data-testid="qr-manual-code-form"
              className="sb-crystal-cut sb-crystal-cut--cyan p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#5efce8] font-bold">
                <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Enter 6-Character Manual Code</span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                Scan the QR code on your Tesla or desktop screen, or type the 6-character code shown beneath it below.
              </p>
              <div className="flex flex-col sm:flex-row sm:items-stretch gap-2.5">
                <input
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoComplete="one-time-code"
                  maxLength={8}
                  value={manualCodeInput}
                  onChange={(e) =>
                    setManualCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                  }
                  placeholder="e.g. K7M9P2"
                  aria-label="6-character pairing code"
                  data-testid="qr-manual-code-input"
                  className="w-full sm:flex-1 min-w-0 min-h-[48px] px-3.5 rounded-lg bg-[#041426]/80 border border-cyan-300/35 text-center font-mono text-base font-black tracking-[0.25em] text-[#00f5d4] placeholder:text-slate-400/70 placeholder:tracking-normal focus:outline-none focus:border-[#00f5d4]"
                />
                <button
                  type="submit"
                  disabled={manualLookupLoading || manualCodeInput.trim().length < 6}
                  data-testid="qr-manual-code-submit"
                  className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive w-full sm:w-auto shrink-0 min-h-[48px] px-5 text-xs font-mono font-extrabold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
                >
                  <CrystalFacetsOverlay />
                  <span>{manualLookupLoading ? "Checking..." : "Continue"}</span>
                </button>
              </div>
            </form>

            <button
              type="button"
              onClick={() => onSelectTab("the_arena")}
              className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--interactive w-full min-h-[46px] px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <span>Open The Arena</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="sb-crystal-cut sb-crystal-cut--cyan p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-300">Requesting Device</span>
                <span data-testid="qr-approve-device-label" className="font-bold text-white">
                  {info.deviceLabel}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-300">Destination Route</span>
                <span className="font-bold text-[#5efce8]">{info.targetRoute}</span>
              </div>
              <div className="flex items-center justify-between text-xs font-mono pt-2 border-t border-cyan-400/20">
                <span className="text-slate-300">Confirm Code Matches Screen</span>
                <span
                  data-testid="qr-approve-user-code"
                  className="text-lg font-black tracking-[0.22em] text-[#00f5d4]"
                >
                  {info.userCode}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                  <span>{isExpired ? "Expired" : "Expires in"}</span>
                </span>
                <span
                  data-testid="qr-approve-expiry-timer"
                  className="tabular-nums font-bold text-white"
                >
                  {isExpired
                    ? "0:00"
                    : `${Math.floor(remainingSec / 60)}:${String(remainingSec % 60).padStart(
                        2,
                        "0"
                      )}`}
                </span>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                data-testid="qr-approve-error"
                className="rounded-lg border border-rose-500/45 bg-rose-950/35 p-3 flex items-start gap-2 text-xs text-rose-200"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {isConsumed ? (
              <div
                data-testid="qr-approve-used"
                className="rounded-lg border border-cyan-400/40 bg-[#041426]/75 p-4 flex items-start gap-3 text-sm text-cyan-100"
              >
                <CheckCircle2 className="w-5 h-5 text-[#5efce8] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-white">One-time code already used.</p>
                  <p className="text-xs text-slate-200 mt-1">
                    This sign-in code for {info.deviceLabel} was already redeemed and cannot be reused. Generate a new QR code if you need to sign in again.
                  </p>
                </div>
              </div>
            ) : isApproved ? (
              <div
                data-testid="qr-approve-success"
                className="rounded-lg border border-emerald-400/45 bg-emerald-950/35 p-4 flex items-start gap-3 text-sm text-emerald-100"
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-white">Device approved.</p>
                  <p className="text-xs text-emerald-200/90 mt-1">
                    Your {info.deviceLabel} is signing in now and will stay on{" "}
                    <span className="font-mono">{info.targetRoute}</span>. You can close this tab.
                  </p>
                </div>
              </div>
            ) : isDenied ? (
              <div
                data-testid="qr-approve-denied"
                className="rounded-lg border border-rose-500/45 bg-rose-950/35 p-4 flex items-start gap-3 text-sm text-rose-100"
              >
                <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-white">Sign-in request denied.</p>
                  <p className="text-xs text-rose-200/90 mt-1">
                    This one-time QR code has been blocked and cannot be reused.
                  </p>
                </div>
              </div>
            ) : isExpired ? (
              <div
                data-testid="qr-approve-expired"
                className="rounded-lg border border-cyan-400/35 bg-[#041426]/80 p-4 text-xs text-slate-200"
              >
                This QR code expired after 2 minutes. Generate a fresh code on your Tesla or desktop screen.
              </div>
            ) : !isAuthenticated ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-200 leading-relaxed">
                  Sign in with Google or Email on this phone first to verify your identity before approving{" "}
                  <strong className="text-white">{info.deviceLabel}</strong>.
                </p>
                <button
                  type="button"
                  onClick={handleOpenPhoneSignIn}
                  data-testid="qr-approve-phone-signin-btn"
                  className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive w-full min-h-[48px] px-4 py-2.5 text-xs font-mono font-extrabold uppercase tracking-wider text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CrystalFacetsOverlay />
                  <LogIn className="w-4 h-4 text-[#5efce8]" aria-hidden="true" />
                  <span>Sign In on Phone to Approve</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-lg border border-emerald-400/30 bg-[#041a1d]/75 px-3 py-2 text-xs font-mono text-emerald-200 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    Approving as{" "}
                    <strong className="text-white">
                      {currentUser?.email || currentUser?.displayName || "Signed-in Member"}
                    </strong>
                  </span>
                </div>

                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Only tap Approve if you scanned this QR code yourself and{" "}
                  <strong className="font-mono text-[#5efce8]">{info.userCode}</strong> matches your other screen.
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!canAct || actionState !== "idle"}
                    onClick={handleDeny}
                    data-testid="qr-approve-deny-btn"
                    className="sb-hologlass-btn sb-crystal-slab sb-crystal-slab--crimson sb-crystal-slab--interactive min-h-[48px] px-4 py-2.5 text-xs font-mono font-extrabold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
                  >
                    <CrystalFacetsOverlay />
                    <span>{actionState === "denying" ? "Denying..." : "Deny"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canAct || actionState !== "idle"}
                    onClick={handleApprove}
                    data-testid="qr-approve-confirm-btn"
                    className="sb-hologlass-btn sb-hologlass-btn--green sb-crystal-slab sb-crystal-slab--emerald sb-crystal-slab--interactive min-h-[48px] px-4 py-2.5 text-xs font-mono font-extrabold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
                  >
                    <CrystalFacetsOverlay />
                    <span>{actionState === "approving" ? "Approving..." : "Approve"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
