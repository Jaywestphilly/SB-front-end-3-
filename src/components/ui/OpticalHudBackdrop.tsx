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
  const rInner = isMajor ? 168 : 176;
  const rOuter = 188;
  return {
    key: idx,
    x1: Number((500 + Math.cos(angleRad) * rInner).toFixed(2)),
    y1: Number((460 + Math.sin(angleRad) * rInner).toFixed(2)),
    x2: Number((500 + Math.cos(angleRad) * rOuter).toFixed(2)),
    y2: Number((460 + Math.sin(angleRad) * rOuter).toFixed(2)),
    isMajor,
  };
});

const DEPTH_RAIL_TICKS = Array.from({ length: 21 }, (_, idx) => {
  const y = 10 + idx * 25;
  const isCenter = idx === 10;
  const isMajor = idx % 5 === 0;
  const tickLen = isCenter ? 16 : isMajor ? 10 : 5;
  return { key: idx, y, tickLen, isMajor, isCenter };
});

const FLOOR_PERSPECTIVE_RAYS = [-420, -280, -165, -75, 0, 75, 165, 280, 420];
const FLOOR_HORIZON_LINES = [838, 868, 904, 948];

/**
 * Recessed Deep Command-Space Optical HUD Backdrop.
 * Visibly recessed deep navy-teal command space sitting farther back behind foreground crystal slabs:
 * - Soft blurred cyan, teal, and emerald caustic glows behind foreground slabs
 * - Clearly readable distant concentric optical calibration rings with radial ticks
 * - Left & right vertical depth tick rails (pure geometry, zero synthetic telemetry text)
 * - Diagonal volumetric laser tendril light beams
 * - Perspective floor projector glow anchoring the floating 5-gem crystal dock
 * - Outer deep navy-teal vignette framing bright lifted foreground slabs
 *
 * Strictly decorative (aria-hidden, pointer-events-none). Gentle multi-plane parallax
 * activates ONLY on desktop fine pointers (>=768px) and is strictly OFF on phones (<768px),
 * coarse pointers, and prefers-reduced-motion: reduce.
 */
export const OpticalHudBackdrop: React.FC<OpticalHudBackdropProps> = ({
  variant = "app",
  className = "",
}) => {
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [scrollShift, setScrollShift] = useState<number>(0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [coarsePointer, setCoarsePointer] = useState<boolean>(false);
  const [narrowPhone, setNarrowPhone] = useState<boolean>(false);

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
    const narrowQuery = hasMatchMedia
      ? window.matchMedia("(max-width: 767px)")
      : null;

    const evaluateParallaxDisabled = () => {
      const isReduced = Boolean(motionQuery?.matches);
      const isCoarse =
        Boolean(coarseQuery?.matches) ||
        Boolean(fineQuery && !fineQuery.matches);
      const isPhoneWidth =
        Boolean(narrowQuery?.matches) ||
        (typeof window.innerWidth === "number" && window.innerWidth < 768);
      setReducedMotion(isReduced);
      setCoarsePointer(isCoarse);
      setNarrowPhone(isPhoneWidth);
      if (isReduced || isCoarse || isPhoneWidth) {
        setOffset({ x: 0, y: 0 });
        setScrollShift(0);
      }
      return isReduced || isCoarse || isPhoneWidth;
    };

    const disabledInitially = evaluateParallaxDisabled();
    motionQuery?.addEventListener?.("change", evaluateParallaxDisabled);
    coarseQuery?.addEventListener?.("change", evaluateParallaxDisabled);
    fineQuery?.addEventListener?.("change", evaluateParallaxDisabled);
    narrowQuery?.addEventListener?.("change", evaluateParallaxDisabled);

    if (disabledInitially || variant === "menu") {
      return () => {
        motionQuery?.removeEventListener?.("change", evaluateParallaxDisabled);
        coarseQuery?.removeEventListener?.("change", evaluateParallaxDisabled);
        fineQuery?.removeEventListener?.("change", evaluateParallaxDisabled);
        narrowQuery?.removeEventListener?.("change", evaluateParallaxDisabled);
      };
    }

    let pointerRafId = 0;
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") {
        return;
      }
      if (window.innerWidth < 768) return;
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
      if (window.innerWidth < 768) {
        setScrollShift(0);
        return;
      }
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
      narrowQuery?.removeEventListener?.("change", evaluateParallaxDisabled);
    };
  }, [variant]);

  const parallaxActive =
    !reducedMotion && !coarsePointer && !narrowPhone && variant === "app";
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
      data-phone-parallax="off"
      data-scroll-parallax={parallaxActive ? "desktop" : "off"}
      aria-hidden="true"
      className={`sb-optical-hud-backdrop fixed inset-0 z-0 pointer-events-none select-none ${className}`}
    >
      {/* Sticky viewport frame keeps optical depth anchored throughout full mobile scroll without position:fixed */}
      <div className="sb-hud-viewport-frame sticky top-0 h-[100dvh] w-full overflow-hidden">
        {/* Layer 1: Deep Recessed Blurred Cyan / Teal / Emerald Caustic Glows behind foreground slabs */}
        <div
          data-hud-layer="caustics"
          className="sb-hud-caustics-layer absolute -inset-12 pointer-events-none"
          style={causticsTransformStyle}
        />

        {/* Layer 2: Distant Optical Calibration Rings, Diagonal Laser Tendrils, Floor Projector & Outer Vignette */}
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full"
          style={svgTransformStyle}
        >
          <defs>
            {/* Central distant cyan-teal-emerald caustic pool */}
            <radialGradient id={`${idPrefix}-caustic-core`} cx="50%" cy="38%" r="54%">
              <stop offset="0%" stopColor="#00f5d4" stopOpacity="0.16" />
              <stop offset="36%" stopColor="#14b8a6" stopOpacity="0.095" />
              <stop offset="68%" stopColor="#0ea5e9" stopOpacity="0.042" />
              <stop offset="100%" stopColor="#030d1b" stopOpacity="0" />
            </radialGradient>

            {/* Distant emerald-teal lower-left caustic wash */}
            <radialGradient id={`${idPrefix}-caustic-emerald`} cx="18%" cy="72%" r="46%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.15" />
              <stop offset="50%" stopColor="#0d9488" stopOpacity="0.068" />
              <stop offset="100%" stopColor="#030d1b" stopOpacity="0" />
            </radialGradient>

            {/* Distant ice-cyan upper-right caustic wash */}
            <radialGradient id={`${idPrefix}-caustic-cyan`} cx="82%" cy="22%" r="42%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.15" />
              <stop offset="52%" stopColor="#06b6d4" stopOpacity="0.062" />
              <stop offset="100%" stopColor="#030d1b" stopOpacity="0" />
            </radialGradient>

            {/* Perspective floor projector glow beneath floating dock (never black band) */}
            <radialGradient id={`${idPrefix}-floor-projector`} cx="50%" cy="98%" r="54%">
              <stop offset="0%" stopColor="#00f5d4" stopOpacity="0.28" />
              <stop offset="28%" stopColor="#0ea5e9" stopOpacity="0.16" />
              <stop offset="58%" stopColor="#0d9488" stopOpacity="0.075" />
              <stop offset="100%" stopColor="#030d1b" stopOpacity="0" />
            </radialGradient>

            <linearGradient id={`${idPrefix}-floor-grid`} x1="50%" y1="82%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.02" />
              <stop offset="52%" stopColor="#00f5d4" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#67e8f9" stopOpacity="0.34" />
            </linearGradient>

            {/* Deep navy-teal outer framing vignette (calm, dark depth — zero harsh black bars) */}
            <radialGradient id={`${idPrefix}-vignette`} cx="50%" cy="46%" r="72%">
              <stop offset="0%" stopColor="#030d1b" stopOpacity="0" />
              <stop offset="58%" stopColor="#030d1b" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#020916" stopOpacity="0.54" />
            </radialGradient>

            {/* Diagonal laser tendril light beams (cyan, teal, emerald, sapphire only) */}
            <linearGradient id={`${idPrefix}-tendril-cyan`} x1="0%" y1="10%" x2="100%" y2="88%">
              <stop offset="0%" stopColor="#0284c7" stopOpacity="0" />
              <stop offset="20%" stopColor="#38bdf8" stopOpacity="0.28" />
              <stop offset="50%" stopColor="#00f5d4" stopOpacity="0.46" />
              <stop offset="80%" stopColor="#10b981" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
            </linearGradient>

            <linearGradient id={`${idPrefix}-tendril-emerald`} x1="100%" y1="12%" x2="0%" y2="86%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0" />
              <stop offset="22%" stopColor="#2dd4bf" stopOpacity="0.26" />
              <stop offset="52%" stopColor="#38bdf8" stopOpacity="0.42" />
              <stop offset="80%" stopColor="#00f5d4" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
            </linearGradient>

            <linearGradient id={`${idPrefix}-tendril-veil`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00f5d4" stopOpacity="0" />
              <stop offset="48%" stopColor="#14b8a6" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Distant Cyan / Teal / Emerald Caustic Atmosphere */}
          <rect width="1000" height="1000" fill={`url(#${idPrefix}-caustic-core)`} />
          <rect width="1000" height="1000" fill={`url(#${idPrefix}-caustic-emerald)`} />
          <rect width="1000" height="1000" fill={`url(#${idPrefix}-caustic-cyan)`} />

          {/* Diagonal Laser Tendril Light Beams */}
          <g data-hud-layer="laser-tendrils" fill="none">
            <path
              d="M -40 155 C 210 258, 360 382, 520 462 C 680 542, 825 650, 1040 830"
              stroke={`url(#${idPrefix}-tendril-veil)`}
              strokeWidth="26"
              strokeLinecap="round"
            />
            <path
              d="M 1040 175 C 805 284, 650 398, 488 472 C 326 546, 185 670, -40 842"
              stroke={`url(#${idPrefix}-tendril-veil)`}
              strokeWidth="22"
              strokeLinecap="round"
            />
            <path
              d="M -20 148 C 205 250, 355 378, 515 456 C 675 534, 820 644, 1020 822"
              stroke={`url(#${idPrefix}-tendril-cyan)`}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M -20 178 C 215 288, 375 412, 535 482 C 695 554, 835 664, 1020 854"
              stroke={`url(#${idPrefix}-tendril-cyan)`}
              strokeWidth="1.25"
              strokeOpacity="0.68"
              strokeLinecap="round"
            />
            <path
              d="M 1020 168 C 795 276, 645 392, 482 466 C 319 540, 178 664, -20 832"
              stroke={`url(#${idPrefix}-tendril-emerald)`}
              strokeWidth="2.0"
              strokeLinecap="round"
            />
            <path
              d="M 1020 198 C 785 304, 625 422, 464 492 C 303 562, 165 686, -20 862"
              stroke={`url(#${idPrefix}-tendril-emerald)`}
              strokeWidth="1.15"
              strokeOpacity="0.64"
              strokeLinecap="round"
            />
          </g>

          {/* Concentric Optical Calibration Rings (recessed deep command plane) */}
          <g
            data-hud-layer="calibration-rings"
            fill="none"
            transform="translate(500 460) scale(0.84) translate(-500 -460)"
          >
            <circle
              cx="500"
              cy="460"
              r="108"
              stroke="rgba(103, 232, 249, 0.22)"
              strokeWidth="0.9"
              strokeDasharray="3 7"
            />
            <circle
              cx="500"
              cy="460"
              r="166"
              stroke="rgba(0, 245, 212, 0.25)"
              strokeWidth="1.05"
            />
            <g stroke="rgba(103, 232, 249, 0.34)">
              {RADIAL_DEGREE_TICKS.map((t) => (
                <line
                  key={t.key}
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  strokeWidth={t.isMajor ? "1.1" : "0.65"}
                  strokeOpacity={t.isMajor ? "0.86" : "0.42"}
                />
              ))}
            </g>
            <circle
              cx="500"
              cy="460"
              r="222"
              stroke="rgba(56, 189, 248, 0.22)"
              strokeWidth="0.95"
              strokeDasharray="6 11"
            />
            <circle
              cx="500"
              cy="460"
              r="292"
              stroke="rgba(20, 184, 166, 0.24)"
              strokeWidth="1.0"
            />
            <circle
              cx="500"
              cy="460"
              r="368"
              stroke="rgba(186, 230, 253, 0.16)"
              strokeWidth="0.85"
              strokeDasharray="2 14"
            />
            <line
              x1="100"
              y1="460"
              x2="900"
              y2="460"
              stroke="rgba(56, 189, 248, 0.11)"
              strokeWidth="0.7"
            />
            <line
              x1="500"
              y1="80"
              x2="500"
              y2="820"
              stroke="rgba(56, 189, 248, 0.1)"
              strokeWidth="0.7"
            />
          </g>

          {/* Perspective Floor Projector Glow anchoring the floating crystal dock */}
          <g data-hud-layer="floor-projector">
            <rect
              x="0"
              y="760"
              width="1000"
              height="240"
              fill={`url(#${idPrefix}-floor-projector)`}
            />
            <g stroke={`url(#${idPrefix}-floor-grid)`} fill="none">
              {FLOOR_HORIZON_LINES.map((y, idx) => (
                <line
                  key={`fh-${y}`}
                  x1={120 - idx * 35}
                  y1={y}
                  x2={880 + idx * 35}
                  y2={y}
                  strokeWidth={idx === 0 ? "0.7" : "0.9"}
                  strokeOpacity={0.28 + idx * 0.14}
                />
              ))}
              {FLOOR_PERSPECTIVE_RAYS.map((dx) => (
                <line
                  key={`fr-${dx}`}
                  x1={500 + dx * 0.34}
                  y1="836"
                  x2={500 + dx * 1.48}
                  y2="1000"
                  strokeWidth="0.85"
                  strokeOpacity="0.48"
                />
              ))}
            </g>
            {/* Dock floor emitter lens highlight */}
            <ellipse
              cx="500"
              cy="972"
              rx="230"
              ry="24"
              fill="rgba(0, 245, 212, 0.14)"
            />
            <ellipse
              cx="500"
              cy="980"
              rx="125"
              ry="10"
              fill="rgba(103, 232, 249, 0.22)"
            />
          </g>

          {/* Calm Deep Navy-Teal Outer Vignette */}
          <rect
            data-hud-layer="vignette"
            width="1000"
            height="1000"
            fill={`url(#${idPrefix}-vignette)`}
          />
        </svg>

        {/* Layer 3: Edge-Pinned Left & Right Depth Tick Rails (pure geometry, zero text) */}
        <div
          data-hud-layer="depth-tick-rails"
          className="pointer-events-none absolute inset-0"
          style={railsTransformStyle}
        >
          <svg
            viewBox="0 0 38 520"
            preserveAspectRatio="xMinYMid meet"
            className="absolute left-0.5 sm:left-2.5 top-1/2 -translate-y-1/2 h-[42%] max-h-[380px] w-4 sm:w-6"
          >
            <g stroke="rgba(103, 232, 249, 0.42)">
              <line x1="14" y1="10" x2="14" y2="510" strokeWidth="1.0" />
              {DEPTH_RAIL_TICKS.map((tick) => (
                <line
                  key={`l-${tick.key}`}
                  x1="14"
                  y1={tick.y}
                  x2={14 + tick.tickLen}
                  y2={tick.y}
                  strokeWidth={tick.isCenter ? "1.35" : tick.isMajor ? "1.0" : "0.65"}
                  strokeOpacity={tick.isCenter ? "0.95" : tick.isMajor ? "0.76" : "0.44"}
                />
              ))}
              <circle cx="6" cy="260" r="5" fill="rgba(0, 245, 212, 0.24)" stroke="none" />
              <circle cx="6" cy="260" r="2" fill="rgba(94, 252, 232, 0.84)" stroke="none" />
            </g>
          </svg>

          <svg
            viewBox="0 0 38 520"
            preserveAspectRatio="xMaxYMid meet"
            className="absolute right-0.5 sm:right-2.5 top-1/2 -translate-y-1/2 h-[42%] max-h-[380px] w-4 sm:w-6"
          >
            <g stroke="rgba(103, 232, 249, 0.42)">
              <line x1="24" y1="10" x2="24" y2="510" strokeWidth="1.0" />
              {DEPTH_RAIL_TICKS.map((tick) => (
                <line
                  key={`r-${tick.key}`}
                  x1={24 - tick.tickLen}
                  y1={tick.y}
                  x2="24"
                  y2={tick.y}
                  strokeWidth={tick.isCenter ? "1.35" : tick.isMajor ? "1.0" : "0.65"}
                  strokeOpacity={tick.isCenter ? "0.95" : tick.isMajor ? "0.76" : "0.44"}
                />
              ))}
              <circle cx="32" cy="260" r="5" fill="rgba(0, 245, 212, 0.24)" stroke="none" />
              <circle cx="32" cy="260" r="2" fill="rgba(94, 252, 232, 0.84)" stroke="none" />
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
};
