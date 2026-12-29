import React, { useEffect, useState } from "react";

/**
 * Ultra-subtle Optical HUD Backdrop.
 * Pure SVG concentric calibration rings and side depth-scale ticks only.
 * Strictly decorative (aria-hidden, pointer-events-none), zero fake head-tracking
 * or synthetic sensor telemetry text, and automatically disables pointer parallax
 * when prefers-reduced-motion: reduce is active or on coarse-pointer mobile devices.
 */
export const OpticalHudBackdrop: React.FC = () => {
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const motionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    const finePointerQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(pointer: fine)")
        : null;

    const updatePrefs = () => {
      const isReduced = Boolean(motionQuery?.matches);
      setReducedMotion(isReduced);
      if (isReduced) {
        setOffset({ x: 0, y: 0 });
      }
    };

    updatePrefs();
    motionQuery?.addEventListener?.("change", updatePrefs);

    if (motionQuery?.matches || (finePointerQuery && !finePointerQuery.matches)) {
      return () => {
        motionQuery?.removeEventListener?.("change", updatePrefs);
      };
    }

    let rafId = 0;
    const handlePointerMove = (e: PointerEvent) => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        setOffset({
          x: Number((nx * -5).toFixed(2)),
          y: Number((ny * -4).toFixed(2)),
        });
      });
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      motionQuery?.removeEventListener?.("change", updatePrefs);
    };
  }, []);

  return (
    <div
      data-testid="optical-hud-backdrop"
      data-reduced-motion={reducedMotion ? "true" : "false"}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none opacity-[0.22]"
    >
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full"
        style={
          reducedMotion
            ? undefined
            : {
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
                transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
              }
        }
      >
        <defs>
          <radialGradient id="sb-hud-vignette" cx="50%" cy="46%" r="58%">
            <stop offset="0%" stopColor="#00f5d4" stopOpacity="0.12" />
            <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#020810" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1000" height="1000" fill="url(#sb-hud-vignette)" />

        {/* Concentric optical rings */}
        <circle
          cx="500"
          cy="480"
          r="210"
          fill="none"
          stroke="rgba(56, 189, 248, 0.28)"
          strokeWidth="0.9"
          strokeDasharray="3 9"
        />
        <circle
          cx="500"
          cy="480"
          r="315"
          fill="none"
          stroke="rgba(0, 245, 212, 0.22)"
          strokeWidth="0.8"
        />
        <circle
          cx="500"
          cy="480"
          r="430"
          fill="none"
          stroke="rgba(186, 230, 253, 0.16)"
          strokeWidth="0.8"
          strokeDasharray="1 12"
        />

        {/* Subtle cross-axis horizon & meridian rails */}
        <line
          x1="40"
          y1="480"
          x2="960"
          y2="480"
          stroke="rgba(56, 189, 248, 0.12)"
          strokeWidth="0.7"
        />
        <line
          x1="500"
          y1="60"
          x2="500"
          y2="920"
          stroke="rgba(56, 189, 248, 0.1)"
          strokeWidth="0.7"
        />

        {/* Left side depth-scale ruler ticks (pure visual geometry, no synthetic telemetry text) */}
        <g stroke="rgba(0, 245, 212, 0.34)" strokeWidth="1">
          <line x1="28" y1="310" x2="28" y2="650" />
          <line x1="28" y1="340" x2="42" y2="340" />
          <line x1="28" y1="410" x2="38" y2="410" />
          <line x1="28" y1="480" x2="48" y2="480" />
          <line x1="28" y1="550" x2="38" y2="550" />
          <line x1="28" y1="620" x2="42" y2="620" />
          <circle cx="16" cy="480" r="2.5" fill="#00f5d4" stroke="none" />
        </g>

        {/* Right side depth-scale ruler ticks */}
        <g stroke="rgba(0, 245, 212, 0.34)" strokeWidth="1">
          <line x1="972" y1="310" x2="972" y2="650" />
          <line x1="958" y1="340" x2="972" y2="340" />
          <line x1="962" y1="410" x2="972" y2="410" />
          <line x1="952" y1="480" x2="972" y2="480" />
          <line x1="962" y1="550" x2="972" y2="550" />
          <line x1="958" y1="620" x2="972" y2="620" />
          <circle cx="984" cy="480" r="2.5" fill="#00f5d4" stroke="none" />
        </g>
      </svg>
    </div>
  );
};
