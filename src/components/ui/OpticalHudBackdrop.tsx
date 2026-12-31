import React, { useEffect, useMemo, useState } from "react";

export interface OpticalHudBackdropProps {
  /**
   * "app" renders the full-viewport site background command space behind all views.
   * "menu" renders the matching HUD backdrop inside the full-screen Crystal Menu overlay.
   */
  variant?: "app" | "menu";
  className?: string;
}

const RADIAL_DEGREE_TICKS = Array.from({ length: 72 }, (_, idx) => {
  const angleRad = (idx * 5 * Math.PI) / 180;
  const isMajor = idx % 6 === 0;
  const rInner = isMajor ? 172 : 178;
  const rOuter = 186;
  return {
    key: idx,
    x1: Number((500 + Math.cos(angleRad) * rInner).toFixed(2)),
    y1: Number((470 + Math.sin(angleRad) * rInner).toFixed(2)),
    x2: Number((500 + Math.cos(angleRad) * rOuter).toFixed(2)),
    y2: Number((470 + Math.sin(angleRad) * rOuter).toFixed(2)),
    isMajor,
  };
});

const DEPTH_RAIL_TICKS = Array.from({ length: 21 }, (_, idx) => {
  const y = 220 + idx * 25;
  const isCenter = idx === 10;
  const isMajor = idx % 5 === 0;
  const tickLen = isCenter ? 18 : isMajor ? 11 : 5;
  return { key: idx, y, tickLen, isMajor, isCenter };
});

/**
 * Recessed Deep Command-Space Optical HUD Backdrop.
 * Sits noticeably farther back behind foreground crystal slabs:
 * - Soft diffused cyan, teal, and emerald caustic glows on a recessed layer
 * - Smaller, dimmer distant concentric optical calibration rings with radial ticks
 * - Compact, dimmer left & right vertical depth tick rails (pure geometry, zero text)
 * - Faint diagonal volumetric laser tendril wisps
 * - Subtle outer radial vignette framing bright foreground crystal slabs
 *
 * Strictly decorative (aria-hidden, pointer-events-none), zero fake head-tracking,
 * parallax coherence, sensor labels, or synthetic live text. Gentle multi-plane
 * parallax activates on desktop fine pointers only and is disabled automatically
 * for prefers-reduced-motion: reduce and coarse-pointer phone/touch devices.
 */
export const OpticalHudBackdrop: React.FC<OpticalHudBackdropProps> = ({
  variant = "app",
  className = "",
}) => {
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [scrollShift, setScrollShift] = useState<number>(0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [coarsePointer, setCoarsePointer] = useState<boolean>(false);

  const idPrefix = variant === "menu" ? "sb-hud-menu" : "sb-hud-app";

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hasMatchMedia = typeof window.matchMedia === "function";
    const motionQuery = hasMatchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    const coarseQuery = hasMatchMedia
      ? window.matchMedia("(pointer: coarse)")
      : null;
    const fineQuery = hasMatchMedia
      ? window.matchMedia("(pointer: fine)")
      : null;

    const evaluateParallaxDisabled = () => {
      const isReduced = Boolean(motionQuery?.matches);
      const isCoarse =
        Boolean(coarseQuery?.matches) ||
        Boolean(fineQuery && !fineQuery.matches);
      setReducedMotion(isReduced);
      setCoarsePointer(isCoarse);
      if (isReduced || isCoarse) {
        setOffset({ x: 0, y: 0 });
        setScrollShift(0);
      }
      return isReduced || isCoarse;
    };

    const disabledInitially = evaluateParallaxDisabled();
    motionQuery?.addEventListener?.("change", evaluateParallaxDisabled);
    coarseQuery?.addEventListener?.("change", evaluateParallaxDisabled);
    fineQuery?.addEventListener?.("change", evaluateParallaxDisabled);

    if (disabledInitially || variant === "menu") {
      return () => {
        motionQuery?.removeEventListener?.("change", evaluateParallaxDisabled);
        coarseQuery?.removeEventListener?.("change", evaluateParallaxDisabled);
        fineQuery?.removeEventListener?.("change", evaluateParallaxDisabled);
      };
    }

    let pointerRafId = 0;
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") {
        return;
      }
      if (pointerRafId) return;
      pointerRafId = window.requestAnimationFrame(() => {
        pointerRafId = 0;
        const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        setOffset({
          x: Number((nx * -5.5).toFixed(2)),
          y: Number((ny * -4).toFixed(2)),
        });
      });
    };

    let scrollRafId = 0;
    const updateScrollShift = () => {
      scrollRafId = 0;
      const sy = window.scrollY || 0;
      // Gentle desktop-only vertical recess shift clamped to [-14px, 0px]
      const clamped = Math.max(-14, Math.min(14, -(sy * 0.018)));
      setScrollShift(Number(clamped.toFixed(2)));
    };
    const handleScroll = () => {
      if (scrollRafId) return;
      scrollRafId = window.requestAnimationFrame(updateScrollShift);
    };

    updateScrollShift();
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      if (pointerRafId) window.cancelAnimationFrame(pointerRafId);
      if (scrollRafId) window.cancelAnimationFrame(scrollRafId);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("scroll", handleScroll);
      motionQuery?.removeEventListener?.("change", evaluateParallaxDisabled);
      coarseQuery?.removeEventListener?.("change", evaluateParallaxDisabled);
      fineQuery?.removeEventListener?.("change", evaluateParallaxDisabled);
    };
  }, [variant]);

  const parallaxActive = !reducedMotion && !coarsePointer && variant === "app";
  const combinedY = offset.y + scrollShift;

  const causticsTransformStyle = useMemo(
    () =>
      parallaxActive
        ? {
            transform: `translate3d(${(offset.x * 0.4).toFixed(2)}px, ${(combinedY * 0.4).toFixed(2)}px, 0)`,
            transition: "transform 340ms cubic-bezier(0.22, 1, 0.36, 1)",
          }
        : undefined,
    [offset.x, combinedY, parallaxActive]
  );

  const svgTransformStyle = useMemo(
    () =>
      parallaxActive
        ? {
            transform: `translate3d(${offset.x}px, ${combinedY.toFixed(2)}px, 0)`,
            transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
          }
        : undefined,
    [offset.x, combinedY, parallaxActive]
  );

  const railsTransformStyle = useMemo(
    () =>
      parallaxActive
        ? {
            transform: `translate3d(${(offset.x * 0.32).toFixed(2)}px, ${(combinedY * 0.32).toFixed(2)}px, 0)`,
            transition: "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)",
          }
        : undefined,
    [offset.x, combinedY, parallaxActive]
  );

  const testId =
    variant === "menu" ? "optical-hud-menu-backdrop" : "optical-hud-backdrop";

  return (
    <div
      data-testid={testId}
      data-hud-variant={variant}
      data-reduced-motion={reducedMotion ? "true" : "false"}
      data-coarse-pointer={coarsePointer ? "true" : "false"}
      data-scroll-parallax={parallaxActive ? "desktop" : "off"}
      aria-hidden="true"
      className={`sb-optical-hud-backdrop fixed inset-0 z-0 pointer-events-none overflow-hidden select-none ${className}`}
    >
      {/* Layer 1: Deep Recessed Soft Caustic Glows behind foreground crystal slabs */}
      <div
        className="sb-hud-caustics-layer absolute -inset-12 pointer-events-none"
        style={causticsTransformStyle}
      />

      {/* Layer 2: Distant Optical Calibration Rings, Soft Tendrils & Subtle Outer Vignette */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full"
        style={svgTransformStyle}
      >
        <defs>
          {/* Central distant cyan-teal-emerald caustic pool */}
          <radialGradient id={`${idPrefix}-caustic-core`} cx="50%" cy="42%" r="52%">
            <stop offset="0%" stopColor="#00f5d4" stopOpacity="0.08" />
            <stop offset="34%" stopColor="#14b8a6" stopOpacity="0.05" />
            <stop offset="68%" stopColor="#0ea5e9" stopOpacity="0.025" />
            <stop offset="100%" stopColor="#041120" stopOpacity="0" />
          </radialGradient>

          {/* Soft distant emerald-teal lower-left caustic wash */}
          <radialGradient id={`${idPrefix}-caustic-emerald`} cx="22%" cy="72%" r="44%">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.07" />
            <stop offset="52%" stopColor="#0d9488" stopOpacity="0.032" />
            <stop offset="100%" stopColor="#041120" stopOpacity="0" />
          </radialGradient>

          {/* Soft distant ice-cyan upper-right caustic wash */}
          <radialGradient id={`${idPrefix}-caustic-cyan`} cx="80%" cy="24%" r="38%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.068" />
            <stop offset="54%" stopColor="#06b6d4" stopOpacity="0.028" />
            <stop offset="100%" stopColor="#041120" stopOpacity="0" />
          </radialGradient>

          {/* Soft deep navy-teal outer framing vignette (never black band at bottom) */}
          <radialGradient id={`${idPrefix}-vignette`} cx="50%" cy="48%" r="70%">
            <stop offset="0%" stopColor="#041120" stopOpacity="0" />
            <stop offset="62%" stopColor="#041120" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#030d1c" stopOpacity="0.38" />
          </radialGradient>

          {/* Distant diagonal laser tendril gradients */}
          <linearGradient id={`${idPrefix}-tendril-cyan`} x1="0%" y1="12%" x2="100%" y2="88%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="30%" stopColor="#67e8f9" stopOpacity="0.04" />
            <stop offset="52%" stopColor="#00f5d4" stopOpacity="0.062" />
            <stop offset="76%" stopColor="#10b981" stopOpacity="0.032" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={`${idPrefix}-tendril-emerald`} x1="100%" y1="14%" x2="0%" y2="86%">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0" />
            <stop offset="30%" stopColor="#2dd4bf" stopOpacity="0.038" />
            <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.052" />
            <stop offset="82%" stopColor="#00f5d4" stopOpacity="0.028" />
            <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={`${idPrefix}-tendril-veil`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#00f5d4" stopOpacity="0" />
            <stop offset="50%" stopColor="#2dd4bf" stopOpacity="0.02" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Distant Cyan / Teal / Emerald Caustic Atmosphere */}
        <rect width="1000" height="1000" fill={`url(#${idPrefix}-caustic-core)`} />
        <rect width="1000" height="1000" fill={`url(#${idPrefix}-caustic-emerald)`} />
        <rect width="1000" height="1000" fill={`url(#${idPrefix}-caustic-cyan)`} />

        {/* Distant Diagonal Laser Tendril Wisps */}
        <g data-hud-layer="laser-tendrils" fill="none">
          <path
            d="M -40 165 C 210 265, 360 390, 520 468 C 680 546, 825 655, 1040 835"
            stroke={`url(#${idPrefix}-tendril-veil)`}
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d="M 1040 185 C 805 290, 650 405, 488 478 C 326 551, 185 675, -40 845"
            stroke={`url(#${idPrefix}-tendril-veil)`}
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path
            d="M -20 155 C 205 255, 355 385, 515 462 C 675 539, 820 648, 1020 825"
            stroke={`url(#${idPrefix}-tendril-cyan)`}
            strokeWidth="0.9"
          />
          <path
            d="M -20 182 C 215 292, 375 415, 535 486 C 695 557, 835 668, 1020 855"
            stroke={`url(#${idPrefix}-tendril-cyan)`}
            strokeWidth="0.6"
            strokeOpacity="0.42"
          />
          <path
            d="M 1020 175 C 795 282, 645 398, 482 472 C 319 546, 178 668, -20 835"
            stroke={`url(#${idPrefix}-tendril-emerald)`}
            strokeWidth="0.85"
          />
          <path
            d="M 1020 205 C 785 310, 625 426, 464 496 C 303 566, 165 690, -20 865"
            stroke={`url(#${idPrefix}-tendril-emerald)`}
            strokeWidth="0.55"
            strokeOpacity="0.38"
          />
        </g>

        {/* Smaller, Dimmer Distant Concentric Optical Calibration Rings (recessed deep plane) */}
        <g data-hud-layer="calibration-rings" fill="none" transform="translate(500 470) scale(0.80) translate(-500 -470)">
          <circle
            cx="500"
            cy="470"
            r="108"
            stroke="rgba(103, 232, 249, 0.07)"
            strokeWidth="0.65"
            strokeDasharray="2 7"
          />
          <circle
            cx="500"
            cy="470"
            r="168"
            stroke="rgba(0, 245, 212, 0.078)"
            strokeWidth="0.7"
          />
          <g stroke="rgba(103, 232, 249, 0.088)">
            {RADIAL_DEGREE_TICKS.map((t) => (
              <line
                key={t.key}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                strokeWidth={t.isMajor ? "0.8" : "0.45"}
                strokeOpacity={t.isMajor ? "0.7" : "0.34"}
              />
            ))}
          </g>
          <circle
            cx="500"
            cy="470"
            r="214"
            stroke="rgba(56, 189, 248, 0.07)"
            strokeWidth="0.65"
            strokeDasharray="5 12"
          />
          <circle
            cx="500"
            cy="470"
            r="278"
            stroke="rgba(20, 184, 166, 0.075)"
            strokeWidth="0.7"
          />
          <circle
            cx="500"
            cy="470"
            r="354"
            stroke="rgba(186, 230, 253, 0.055)"
            strokeWidth="0.6"
            strokeDasharray="2 14"
          />
          <line
            x1="120"
            y1="470"
            x2="880"
            y2="470"
            stroke="rgba(56, 189, 248, 0.04)"
            strokeWidth="0.55"
          />
          <line
            x1="500"
            y1="100"
            x2="500"
            y2="840"
            stroke="rgba(56, 189, 248, 0.038)"
            strokeWidth="0.55"
          />
        </g>

        {/* Subtle Outer Vignette */}
        <rect
          data-hud-layer="vignette"
          width="1000"
          height="1000"
          fill={`url(#${idPrefix}-vignette)`}
        />
      </svg>

      {/* Layer 3: Compact, Dimmer Edge-Pinned Left & Right Depth Tick Rails (pure geometry, zero text) */}
      <div
        data-hud-layer="depth-tick-rails"
        className="pointer-events-none absolute inset-0"
        style={railsTransformStyle}
      >
        <svg
          viewBox="0 0 38 520"
          preserveAspectRatio="xMinYMid meet"
          className="absolute left-0.5 sm:left-2 top-1/2 -translate-y-1/2 h-[36%] max-h-[340px] w-4 sm:w-5"
        >
          <g stroke="rgba(103, 232, 249, 0.17)">
            <line x1="14" y1="10" x2="14" y2="510" strokeWidth="0.8" />
            {DEPTH_RAIL_TICKS.map((tick) => {
              const y = 10 + tick.key * 25;
              const len = tick.isCenter ? 14 : tick.isMajor ? 9 : 4;
              return (
                <line
                  key={`l-${tick.key}`}
                  x1="14"
                  y1={y}
                  x2={14 + len}
                  y2={y}
                  strokeWidth={tick.isCenter ? "1.0" : tick.isMajor ? "0.8" : "0.5"}
                  strokeOpacity={tick.isCenter ? "0.72" : tick.isMajor ? "0.54" : "0.3"}
                />
              );
            })}
            <circle cx="6" cy="260" r="4" fill="rgba(0, 245, 212, 0.11)" stroke="none" />
            <circle cx="6" cy="260" r="1.6" fill="rgba(94, 252, 232, 0.48)" stroke="none" />
          </g>
        </svg>

        <svg
          viewBox="0 0 38 520"
          preserveAspectRatio="xMaxYMid meet"
          className="absolute right-0.5 sm:right-2 top-1/2 -translate-y-1/2 h-[36%] max-h-[340px] w-4 sm:w-5"
        >
          <g stroke="rgba(103, 232, 249, 0.17)">
            <line x1="24" y1="10" x2="24" y2="510" strokeWidth="0.8" />
            {DEPTH_RAIL_TICKS.map((tick) => {
              const y = 10 + tick.key * 25;
              const len = tick.isCenter ? 14 : tick.isMajor ? 9 : 4;
              return (
                <line
                  key={`r-${tick.key}`}
                  x1={24 - len}
                  y1={y}
                  x2="24"
                  y2={y}
                  strokeWidth={tick.isCenter ? "1.0" : tick.isMajor ? "0.8" : "0.5"}
                  strokeOpacity={tick.isCenter ? "0.72" : tick.isMajor ? "0.54" : "0.3"}
                />
              );
            })}
            <circle cx="32" cy="260" r="4" fill="rgba(0, 245, 212, 0.11)" stroke="none" />
            <circle cx="32" cy="260" r="1.6" fill="rgba(94, 252, 232, 0.48)" stroke="none" />
          </g>
        </svg>
      </div>
    </div>
  );
};
