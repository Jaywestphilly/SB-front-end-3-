import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  LogIn,
  MonitorSmartphone,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { saveAuthReturnPath } from "../lib/firebase";
import { CrystalFacetsOverlay } from "./ui/CrystalSlab";
import type { ViewTab } from "../types";

interface QrPairingInfo {
  pairingId: string;
  pairingStatus: "PENDING" | "APPROVED" | "DENIED" | "EXPIRED" | "CONSUMED";
  userCode: string;
  targetRoute: string;
  deviceLabel: string;
  expiresAt: string;
  remainingSeconds: number;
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
  const [info, setInfo] = useState<QrPairingInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<
    "idle" | "approving" | "denying" | "approved" | "denied"
  >("idle");
  const [remainingSec, setRemainingSec] = useState<number>(0);

  const { pairingId, queryUserCode } = useMemo(() => {
    if (typeof window === "undefined") {
      return { pairingId: "", queryUserCode: "" };
    }
    const params = new URLSearchParams(window.location.search);
    return {
      pairingId: (params.get("code") || "").trim(),
      queryUserCode: (params.get("u") || "").trim().toUpperCase(),
    };
  }, []);

  const loadInfo = useCallback(async () => {
    if (!pairingId) {
      setError("Missing QR pairing code. Scan the QR code shown on your other screen.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/auth/qr/info/${encodeURIComponent(pairingId)}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || "QR sign-in code not found or expired.");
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
  }, [pairingId]);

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

  const handleApprove = async () => {
    if (!info || !user || typeof user.getIdToken !== "function") {
      handleOpenPhoneSignIn();
      return;
    }
    setActionState("approving");
    setError(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch("/api/v1/auth/qr/approve", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          pairingId: info.pairingId,
          userCode: queryUserCode || info.userCode,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionState("idle");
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
            Verifying QR code...
          </div>
        ) : error && !info ? (
          <div className="space-y-4">
            <div
              role="alert"
              className="rounded-lg border border-rose-500/45 bg-rose-950/35 p-3.5 flex items-start gap-2.5 text-xs text-rose-200"
            >
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab("the_arena")}
              className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive w-full min-h-[46px] px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <span>Open The Arena</span>
            </button>
          </div>
        ) : info ? (
          <div className="space-y-4">
            <div className="sb-crystal-cut sb-crystal-cut--cyan p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-300">Requesting Device</span>
                <span className="font-bold text-white">{info.deviceLabel}</span>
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
                <span className="tabular-nums font-bold text-white">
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
                className="rounded-lg border border-rose-500/45 bg-rose-950/35 p-3 flex items-start gap-2 text-xs text-rose-200"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {actionState === "approved" || info.pairingStatus === "APPROVED" || info.pairingStatus === "CONSUMED" ? (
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
            ) : actionState === "denied" || info.pairingStatus === "DENIED" ? (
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
              <div className="rounded-lg border border-cyan-400/35 bg-[#041426] p-4 text-xs text-slate-200">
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
                <div className="rounded-lg border border-emerald-400/30 bg-[#041a1d] px-3 py-2 text-xs font-mono text-emerald-200 flex items-center gap-2">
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
        ) : null}
      </div>
    </div>
  );
};
