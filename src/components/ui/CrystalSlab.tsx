import React, { useId } from "react";

export type CrystalTone =
  | "diamond"
  | "cyan"
  | "teal"
  | "emerald"
  | "sapphire"
  | "amethyst"
  | "topaz"
  | "amethyst-edge";

export type CrystalCutSize = "sm" | "md" | "lg";
export type CrystalFacetVariant = "slab" | "keycap" | "card";

export interface CrystalSlabProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: CrystalTone;
  cut?: CrystalCutSize;
  variant?: CrystalFacetVariant;
  interactive?: boolean;
  active?: boolean;
  facets?: boolean;
  children: React.ReactNode;
}

/**
 * Lightweight inline SVG 3D beveled facet-mesh overlay for emerald-cut crystal geometry.
 * Renders thick translucent top crown, left/right bevel walls, glowing bottom pavilion,
 * internal diagonal prism shard planes, and corner specular glints.
 * Strictly decorative (aria-hidden, pointer-events-none) so it never blocks taps or scrolling.
 */
export const CrystalFacetsOverlay: React.FC<{
  className?: string;
  variant?: CrystalFacetVariant;
}> = ({ className = "", variant = "slab" }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const crownGradId = `cfCrown-${uid}`;
  const pavilionGradId = `cfPav-${uid}`;
  const leftWallGradId = `cfLeft-${uid}`;
  const rightWallGradId = `cfRight-${uid}`;

  if (variant === "card") {
    return (
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 400 108"
        preserveAspectRatio="none"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
        className={`sb-crystal-facets pointer-events-none absolute inset-0 w-full h-full z-[1] ${className}`}
      >
        <defs>
          <linearGradient id={crownGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.04" />
          </linearGradient>
          <linearGradient id={pavilionGradId} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="var(--crystal-pavilion-a, rgba(125,211,252,0.34))" />
            <stop offset="100%" stopColor="transparent" />
          </linearGradient>
        </defs>

        {/* Top beveled crystal crown wall */}
        <polygon points="13,1 387,1 378,8 22,8" fill={`url(#${crownGradId})`} />
        {/* Bottom beveled crystal pavilion wall */}
        <polygon points="22,100 378,100 387,107 13,107" fill={`url(#${pavilionGradId})`} />
        {/* Left & Right translucent carved side bevel walls */}
        <polygon points="1,13 13,1 22,8 9,20 9,88 22,100 13,107 1,95" fill="rgba(224,248,255,0.14)" />
        <polygon points="399,13 387,1 378,8 391,20 391,88 378,100 387,107 399,95" fill="rgba(186,234,255,0.14)" />

        {/* Subtle internal diagonal shard highlights */}
        <polygon points="22,8 128,8 106,100 22,100" fill="rgba(255,255,255,0.025)" />
        <polygon points="292,8 378,8 391,20 391,88 378,100 272,100" fill="rgba(125,211,252,0.03)" />

        {/* Sculptural tri-faceted diagonal crystal divider seams (>=420px landscape/desktop) */}
        <g className="sb-crystal-card-seams">
          <line
            x1="126"
            y1="2"
            x2="108"
            y2="106"
            stroke="rgba(224,248,255,0.42)"
            strokeWidth="1.25"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="130"
            y1="2"
            x2="112"
            y2="106"
            stroke="rgba(0,245,212,0.22)"
            strokeWidth="0.9"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="286"
            y1="2"
            x2="268"
            y2="106"
            stroke="rgba(224,248,255,0.42)"
            strokeWidth="1.25"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="290"
            y1="2"
            x2="272"
            y2="106"
            stroke="rgba(125,211,252,0.24)"
            strokeWidth="0.9"
            vectorEffect="non-scaling-stroke"
          />
        </g>

        {/* Outer bright emerald-cut rim */}
        <polygon
          points="13,1 387,1 399,13 399,95 387,107 13,107 1,95 1,13"
          fill="none"
          stroke="var(--crystal-rim-strong, rgba(236, 252, 255, 0.88))"
          strokeWidth="1.4"
          vectorEffect="non-scaling-stroke"
        />
        {/* Inner table facet line */}
        <polygon
          points="22,8 378,8 391,20 391,88 378,100 22,100 9,88 9,20"
          fill="none"
          stroke="rgba(224, 248, 255, 0.24)"
          strokeWidth="0.85"
          vectorEffect="non-scaling-stroke"
        />
        {/* 4 chamfer corner crease ribs */}
        <line x1="13" y1="1" x2="22" y2="8" stroke="rgba(255,255,255,0.55)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1="387" y1="1" x2="378" y2="8" stroke="rgba(255,255,255,0.5)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1="13" y1="107" x2="22" y2="100" stroke="rgba(125,211,252,0.45)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1="387" y1="107" x2="378" y2="100" stroke="rgba(0,245,212,0.45)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
    );
  }

  if (variant === "keycap") {
    return (
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 120 76"
        preserveAspectRatio="none"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
        className={`sb-crystal-facets pointer-events-none absolute inset-0 w-full h-full z-[1] ${className}`}
      >
        <defs>
          <linearGradient id={crownGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id={pavilionGradId} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="var(--crystal-pavilion-a, rgba(0,245,212,0.56))" />
            <stop offset="100%" stopColor="transparent" />
          </linearGradient>
        </defs>

        {/* Thick 3D gemstone crown bevel */}
        <polygon points="14,1 106,1 96,13 24,13" fill={`url(#${crownGradId})`} />
        {/* Thick 3D gemstone lower pavilion face */}
        <polygon points="24,61 96,61 106,75 14,75" fill={`url(#${pavilionGradId})`} />
        {/* Side 3D beveled walls */}
        <polygon points="1,14 14,1 24,13 13,22 13,54 24,61 14,75 1,62" fill="var(--crystal-wall-a, rgba(224,244,255,0.28))" />
        <polygon points="119,14 106,1 96,13 107,22 107,54 96,61 106,75 119,62" fill="var(--crystal-wall-b, rgba(56,189,248,0.24))" />
        {/* Diagonal glassy internal prism shard */}
        <polygon points="24,13 76,13 54,61 24,61" fill="rgba(255,255,255,0.09)" />

        {/* Outer bright faceted gem outline */}
        <polygon
          points="14,1 106,1 119,14 119,62 106,75 14,75 1,62 1,14"
          fill="none"
          stroke="var(--crystal-rim-strong, rgba(242,252,255,0.95))"
          strokeWidth="1.6"
          vectorEffect="non-scaling-stroke"
        />
        {/* Inner elevated crystal table outline */}
        <polygon
          points="24,13 96,13 107,22 107,54 96,61 24,61 13,54 13,22"
          fill="none"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        {/* 8 bevel ridge lines connecting outer rim to inner table */}
        <line x1="14" y1="1" x2="24" y2="13" stroke="rgba(255,255,255,0.65)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1="106" y1="1" x2="96" y2="13" stroke="rgba(255,255,255,0.55)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1="1" y1="14" x2="13" y2="22" stroke="rgba(255,255,255,0.5)" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
        <line x1="119" y1="14" x2="107" y2="22" stroke="rgba(255,255,255,0.45)" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
        <line x1="14" y1="75" x2="24" y2="61" stroke="var(--crystal-glint, #ffffff)" strokeOpacity="0.6" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1="106" y1="75" x2="96" y2="61" stroke="var(--crystal-glint, #ffffff)" strokeOpacity="0.6" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
    );
  }

  // Default: "slab" (Header gems, Search, Menu crystal slabs)
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 240 64"
      preserveAspectRatio="none"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
      }}
      className={`sb-crystal-facets pointer-events-none absolute inset-0 w-full h-full z-[1] ${className}`}
    >
      <defs>
        <linearGradient id={crownGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.54" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.06" />
        </linearGradient>
        <linearGradient id={pavilionGradId} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="var(--crystal-pavilion-a, rgba(0,245,212,0.52))" />
          <stop offset="100%" stopColor="transparent" />
        </linearGradient>
        <linearGradient id={leftWallGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
          <stop offset="100%" stopColor="var(--crystal-wall-b, rgba(56,189,248,0.22))" />
        </linearGradient>
        <linearGradient id={rightWallGradId} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--crystal-wall-a, rgba(224,244,255,0.32))" />
          <stop offset="100%" stopColor="var(--crystal-pavilion-b, rgba(0,245,212,0.24))" />
        </linearGradient>
      </defs>

      {/* Thick beveled top crown wall */}
      <polygon points="12,1 228,1 217,9 23,9" fill={`url(#${crownGradId})`} />
      {/* Thick beveled bottom glowing pavilion wall */}
      <polygon points="23,55 217,55 228,63 12,63" fill={`url(#${pavilionGradId})`} />
      {/* Left & Right chamfered crystal side walls */}
      <polygon points="1,12 12,1 23,9 11,17 11,47 23,55 12,63 1,52" fill={`url(#${leftWallGradId})`} />
      <polygon points="239,12 228,1 217,9 229,17 229,47 217,55 228,63 239,52" fill={`url(#${rightWallGradId})`} />

      {/* Contrasting internal triangular mineral-glass shard planes */}
      <polygon points="23,9 134,9 102,55 23,55" fill="rgba(255, 255, 255, 0.06)" />
      <polygon points="154,9 217,9 229,17 196,55 130,55" fill="var(--crystal-facet-tint, rgba(125,211,252,0.14))" />
      <polygon points="102,55 154,9 182,55" fill="rgba(255, 255, 255, 0.045)" />

      {/* Crisp outer emerald-cut octagonal bevel rim */}
      <polygon
        points="12,1 228,1 239,12 239,52 228,63 12,63 1,52 1,12"
        fill="none"
        stroke="var(--crystal-rim-strong, rgba(240, 252, 255, 0.94))"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
      {/* Inner chamfered crystal table rim */}
      <polygon
        points="23,9 217,9 229,17 229,47 217,55 23,55 11,47 11,17"
        fill="none"
        stroke="rgba(255, 255, 255, 0.34)"
        strokeWidth="0.9"
        vectorEffect="non-scaling-stroke"
      />

      {/* Bevel corner crease ridges */}
      <line x1="12" y1="1" x2="23" y2="9" stroke="rgba(255, 255, 255, 0.68)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line x1="1" y1="12" x2="11" y2="17" stroke="rgba(255, 255, 255, 0.48)" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
      <line x1="228" y1="1" x2="217" y2="9" stroke="rgba(255, 255, 255, 0.62)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line x1="239" y1="12" x2="229" y2="17" stroke="rgba(255, 255, 255, 0.45)" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
      <line x1="12" y1="63" x2="23" y2="55" stroke="var(--crystal-glint, #e0fbff)" strokeOpacity="0.62" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line x1="1" y1="52" x2="11" y2="47" stroke="var(--crystal-glint, #e0fbff)" strokeOpacity="0.45" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
      <line x1="228" y1="63" x2="217" y2="55" stroke="var(--crystal-glint, #e0fbff)" strokeOpacity="0.62" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line x1="239" y1="52" x2="229" y2="47" stroke="var(--crystal-glint, #e0fbff)" strokeOpacity="0.45" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />

      {/* Subtle corner specular sparkle glint on top-left chamfer */}
      <circle cx="15" cy="6" r="2.2" fill="#ffffff" fillOpacity="0.55" />
    </svg>
  );
};

export const CrystalSlab: React.FC<CrystalSlabProps> = ({
  tone = "diamond",
  cut = "md",
  variant = "slab",
  interactive = false,
  active = false,
  facets = true,
  className = "",
  children,
  ...rest
}) => {
  const cutClass =
    cut === "sm"
      ? "sb-crystal-slab--cut-sm"
      : cut === "lg"
        ? "sb-crystal-slab--cut-lg"
        : "";

  return (
    <div
      data-crystal-tone={tone}
      className={`sb-crystal-slab sb-crystal-slab--${tone} ${cutClass} ${
        interactive ? "sb-crystal-slab--interactive" : ""
      } ${active ? "sb-crystal-slab--active" : ""} ${className}`}
      {...rest}
    >
      {facets && <CrystalFacetsOverlay variant={variant} />}
      {children}
    </div>
  );
};
