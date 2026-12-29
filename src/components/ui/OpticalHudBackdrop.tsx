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
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none opacity-[0.52]"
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
          <radialGradient id="sb-hud-vignette" cx="50%" cy="46%" r="60%">
            <stop offset="0%" stopColor="#00f5d4" stopOpacity="0.16" />
            <stop offset="38%" stopColor="#38bdf8" stopOpacity="0.08" />
            <stop offset="72%" stopColor="#8b5cf6" stopOpacity="0.045" />
            <stop offset="100%" stopColor="#020810" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="sb-hud-ray-cyan" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#67e8f9" stopOpacity="0" />
            <stop offset="50%" stopColor="#67e8f9" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#c084fc" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="sb-hud-ray-gold" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fbbf24" stopOpacity="0" />
            <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect width="1000" height="1000" fill="url(#sb-hud-vignette)" />

        {/* Subtle diagonal volumetric crystal refraction beams */}
        <line x1="80" y1="120" x2="920" y2="820" stroke="url(#sb-hud-ray-cyan)" strokeWidth="2.2" />
        <line x1="920" y1="140" x2="100" y2="840" stroke="url(#sb-hud-ray-gold)" strokeWidth="1.8" />

        {/* Concentric optical calibration rings matching photo-4.jpg */}
        <circle
          cx="500"
          cy="480"
          r="165"
          fill="none"
          stroke="rgba(103, 232, 249, 0.24)"
          strokeWidth="1"
          strokeDasharray="2 7"
        />
        <circle
          cx="500"
          cy="480"
          r="235"
          fill="none"
          stroke="rgba(56, 189, 248, 0.32)"
          strokeWidth="1.1"
          strokeDasharray="4 10"
        />
        <circle
          cx="500"
          cy="480"
          r="325"
          fill="none"
          stroke="rgba(0, 245, 212, 0.26)"
          strokeWidth="0.95"
        />
        <circle
          cx="500"
          cy="480"
          r="435"
          fill="none"
          stroke="rgba(186, 230, 253, 0.2)"
          strokeWidth="0.9"
          strokeDasharray="1.5 11"
        />

        {/* Subtle cross-axis horizon & meridian rails */}
        <line
          x1="36"
          y1="480"
          x2="964"
          y2="480"
          stroke="rgba(56, 189, 248, 0.16)"
          strokeWidth="0.8"
        />
        <line
          x1="500"
          y1="56"
          x2="500"
          y2="920"
          stroke="rgba(56, 189, 248, 0.13)"
          strokeWidth="0.8"
        />

        {/* Left side depth-scale ruler ticks (pure visual geometry, zero fake telemetry text) */}
        <g stroke="rgba(103, 232, 249, 0.48)" strokeWidth="1.15">
          <line x1="28" y1="295" x2="28" y2="665" />
          <line x1="28" y1="325" x2="44" y2="325" />
          <line x1="28" y1="402" x2="40" y2="402" />
          <line x1="28" y1="480" x2="52" y2="480" />
          <line x1="28" y1="558" x2="40" y2="558" />
          <line x1="28" y1="635" x2="44" y2="635" />
          <circle cx="15" cy="480" r="6" fill="rgba(0, 245, 212, 0.22)" stroke="none" />
          <circle cx="15" cy="480" r="2.8" fill="#5efce8" stroke="none" />
        </g>

        {/* Right side depth-scale ruler ticks */}
        <g stroke="rgba(103, 232, 249, 0.48)" strokeWidth="1.15">
          <line x1="972" y1="295" x2="972" y2="665" />
          <line x1="956" y1="325" x2="972" y2="325" />
          <line x1="960" y1="402" x2="972" y2="402" />
          <line x1="948" y1="480" x2="972" y2="480" />
          <line x1="960" y1="558" x2="972" y2="558" />
          <line x1="956" y1="635" x2="972" y2="635" />
          <circle cx="985" cy="480" r="6" fill="rgba(0, 245, 212, 0.22)" stroke="none" />
          <circle cx="985" cy="480" r="2.8" fill="#5efce8" stroke="none" />
        </g>
      </svg>
    </div>
  );
};
