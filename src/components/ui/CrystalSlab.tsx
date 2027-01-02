import React from "react";

export type CrystalTone =
  | "diamond"
  | "cyan"
  | "teal"
  | "emerald"
  | "sapphire"
  | "crimson"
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

export const CRYSTAL_FRAME_ASSETS = {
  cardWide: "/assets/crystal/card-wide.webp",
  cardMobile: "/assets/crystal/card-mobile.webp",
  cardSingle: "/assets/crystal/card-single.webp",
  barBase: "/assets/crystal/bar-base.webp",
  gemBase: "/assets/crystal/gem-base.webp",
} as const;

/**
 * Lightweight inline SVG precision crystal bevel, white specular top ridge,
 * corner prism glints & subtle internal refraction facets.
 * Zero <feGaussianBlur> filters, zero raster bytes — uses vectorEffect="non-scaling-stroke"
 * so prism bevels stay razor-sharp at any card/bar/gem aspect ratio across 109+ cards.
 */
const CrystalCardPrismSvg: React.FC = () => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gradA = `sbCardDiagA-${uid}`;
  const gradB = `sbCardDiagB-${uid}`;
  const gradStreak = `sbCardStreak-${uid}`;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 160"
      preserveAspectRatio="none"
      className="sb-crystal-svg-overlay sb-crystal-svg-overlay--card"
    >
      <defs>
        <linearGradient id={gradA} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgba(240, 253, 255, 0.17)" />
          <stop offset="46%" stopColor="rgba(125, 232, 255, 0.07)" />
          <stop offset="100%" stopColor="rgba(0, 245, 212, 0)" />
        </linearGradient>
        <linearGradient id={gradB} x1="100%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="rgba(0, 245, 212, 0.16)" />
          <stop offset="48%" stopColor="rgba(56, 189, 248, 0.07)" />
          <stop offset="100%" stopColor="rgba(240, 253, 255, 0)" />
        </linearGradient>
        <linearGradient id={gradStreak} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgba(255, 255, 255, 0)" />
          <stop offset="50%" stopColor="rgba(224, 249, 255, 0.14)" />
          <stop offset="100%" stopColor="rgba(0, 245, 212, 0)" />
        </linearGradient>
      </defs>

      {/* Sculpted bevel facet corner planes & diagonal refraction streaks across the crystal slab */}
      <polygon
        points="16,2 164,2 104,44 3,52 3,16"
        fill={`url(#${gradA})`}
      />
      <polygon
        points="262,2 384,2 397,16 397,50 318,30"
        fill="rgba(125, 224, 255, 0.085)"
      />
      <polygon
        points="3,108 82,138 164,158 16,158 3,144"
        fill="rgba(16, 185, 129, 0.08)"
      />
      <polygon
        points="397,104 397,144 384,158 242,158 326,132"
        fill={`url(#${gradB})`}
      />

      {/* Diagonal refraction light streak sweeping across emerald-cut face */}
      <polygon
        points="112,2 152,2 78,158 46,158"
        fill={`url(#${gradStreak})`}
      />
      <polygon
        points="296,2 324,2 256,158 232,158"
        fill={`url(#${gradStreak})`}
        opacity="0.72"
      />

    {/* Subtle internal crystal cleavage & crack glints (keeps center calm while making crystal structure unmistakable) */}
    <polyline
      points="68,2 44,24 22,58 4,76"
      fill="none"
      stroke="rgba(218, 248, 255, 0.34)"
      strokeWidth="0.9"
      vectorEffect="non-scaling-stroke"
    />
    <polyline
      points="344,2 368,28 386,52 397,68"
      fill="none"
      stroke="rgba(125, 232, 255, 0.30)"
      strokeWidth="0.85"
      vectorEffect="non-scaling-stroke"
    />
    <polyline
      points="397,102 372,126 338,144 316,158"
      fill="none"
      stroke="rgba(0, 245, 212, 0.34)"
      strokeWidth="0.9"
      vectorEffect="non-scaling-stroke"
    />
    <polyline
      points="4,98 28,124 62,146 84,158"
      fill="none"
      stroke="rgba(103, 232, 249, 0.28)"
      strokeWidth="0.85"
      vectorEffect="non-scaling-stroke"
    />

    {/* Thick emerald-cut octagonal outer beveled crystal rim */}
    <polygon
      points="16,1.5 384,1.5 398.5,16 398.5,144 384,158.5 16,158.5 1.5,144 1.5,16"
      fill="none"
      stroke="var(--sb-card-bevel-outer, rgba(165, 236, 255, 0.86))"
      strokeWidth="1.9"
      vectorEffect="non-scaling-stroke"
    />
    {/* Stepped inner chamfered prism bevel shelf */}
    <polygon
      points="21,6 379,6 393.5,20.5 393.5,139.5 379,154 21,154 6.5,139.5 6.5,20.5"
      fill="none"
      stroke="var(--sb-card-bevel-inner, rgba(210, 244, 255, 0.38))"
      strokeWidth="1.05"
      vectorEffect="non-scaling-stroke"
    />

    {/* Razor-bright white top specular ridge */}
    <line
      x1="24"
      y1="1.8"
      x2="376"
      y2="1.8"
      stroke="rgba(255, 255, 255, 0.96)"
      strokeWidth="2.0"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />
    <line
      x1="48"
      y1="6.2"
      x2="352"
      y2="6.2"
      stroke="rgba(230, 250, 255, 0.54)"
      strokeWidth="0.95"
      vectorEffect="non-scaling-stroke"
    />

    {/* Bottom caustic reflection ridge */}
    <line
      x1="36"
      y1="158.2"
      x2="364"
      y2="158.2"
      stroke="var(--sb-card-caustic-rim, rgba(0, 245, 212, 0.88))"
      strokeWidth="1.7"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />

    {/* Crisp chamfer corner prism glints */}
    <polyline
      points="1.8,26 1.8,16 16,1.8 36,1.8"
      fill="none"
      stroke="rgba(255, 255, 255, 0.98)"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
    <polyline
      points="364,1.8 384,1.8 398.2,16 398.2,26"
      fill="none"
      stroke="rgba(224, 248, 255, 0.92)"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
    <polyline
      points="1.8,134 1.8,144 16,158.2 34,158.2"
      fill="none"
      stroke="var(--sb-card-caustic-rim, rgba(0, 245, 212, 0.88))"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
    <polyline
      points="366,158.2 384,158.2 398.2,144 398.2,134"
      fill="none"
      stroke="rgba(240, 252, 255, 0.92)"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />

    {/* Facet miter miter-lines joining outer and inner octagonal bevel */}
    <line
      x1="16"
      y1="1.8"
      x2="21"
      y2="6.2"
      stroke="rgba(255, 255, 255, 0.82)"
      strokeWidth="1.1"
      vectorEffect="non-scaling-stroke"
    />
    <line
      x1="384"
      y1="1.8"
      x2="379"
      y2="6.2"
      stroke="rgba(255, 255, 255, 0.78)"
      strokeWidth="1.1"
      vectorEffect="non-scaling-stroke"
    />
    <line
      x1="16"
      y1="158.2"
      x2="21"
      y2="153.8"
      stroke="var(--sb-card-caustic-rim, rgba(0, 245, 212, 0.74))"
      strokeWidth="1.1"
      vectorEffect="non-scaling-stroke"
    />
    <line
      x1="384"
      y1="158.2"
      x2="379"
      y2="153.8"
      stroke="rgba(240, 252, 255, 0.78)"
      strokeWidth="1.1"
      vectorEffect="non-scaling-stroke"
    />
    </svg>
  );
};

const CrystalSlabPrismSvg: React.FC = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 240 64"
    preserveAspectRatio="none"
    className="sb-crystal-svg-overlay sb-crystal-svg-overlay--slab"
  >
    {/* Subtle top-left & bottom-right crystal refraction planes */}
    <polygon
      points="12,3 92,3 64,22 5,26 5,12"
      fill="rgba(230, 246, 255, 0.08)"
    />
    <polygon
      points="178,61 228,61 235,52 235,34 198,48"
      fill="rgba(165, 243, 252, 0.065)"
    />
    {/* Crisp chamfered inner bevel frame */}
    <polygon
      points="12,3.5 228,3.5 235.5,11 235.5,53 228,60.5 12,60.5 4.5,53 4.5,11"
      fill="none"
      stroke="var(--crystal-rim-stroke, rgba(206, 242, 255, 0.56))"
      strokeWidth="1.1"
      vectorEffect="non-scaling-stroke"
    />
    {/* Razor-crisp white specular top ridge */}
    <line
      x1="22"
      y1="3.5"
      x2="218"
      y2="3.5"
      stroke="rgba(255, 255, 255, 0.92)"
      strokeWidth="1.35"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />
    {/* Bottom caustic reflection edge */}
    <line
      x1="34"
      y1="60.5"
      x2="206"
      y2="60.5"
      stroke="var(--crystal-rim-bottom, rgba(103, 232, 249, 0.58))"
      strokeWidth="1.1"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />
    {/* Top-left & top-right prism corner sparkles */}
    <polyline
      points="4.5,17 4.5,11 12,3.5 24,3.5"
      fill="none"
      stroke="rgba(255, 255, 255, 0.94)"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
    <polyline
      points="216,3.5 228,3.5 235.5,11 235.5,17"
      fill="none"
      stroke="rgba(224, 248, 255, 0.8)"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);

const CrystalKeycapPrismSvg: React.FC = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 80 80"
    preserveAspectRatio="none"
    className="sb-crystal-svg-overlay sb-crystal-svg-overlay--keycap"
  >
    {/* Subtle upper crown specular plane */}
    <polygon
      points="24,6 56,6 68,20 58,28 22,28 12,20"
      fill="rgba(240, 252, 255, 0.12)"
    />
    {/* Outer octagonal brilliant-cut gem bezel */}
    <polygon
      points="23,5 57,5 75,23 75,57 57,75 23,75 5,57 5,23"
      fill="none"
      stroke="var(--crystal-rim-stroke, rgba(220, 246, 255, 0.68))"
      strokeWidth="1.25"
      vectorEffect="non-scaling-stroke"
    />
    {/* Inner crown table octagon */}
    <polygon
      points="27,13 53,13 67,27 67,53 53,67 27,67 13,53 13,27"
      fill="none"
      stroke="rgba(255, 255, 255, 0.24)"
      strokeWidth="0.85"
      vectorEffect="non-scaling-stroke"
    />
    {/* Brilliant-cut corner pavilion facet ridges */}
    <g stroke="rgba(235, 250, 255, 0.34)" strokeWidth="0.8" vectorEffect="non-scaling-stroke">
      <line x1="23" y1="5" x2="27" y2="13" />
      <line x1="57" y1="5" x2="53" y2="13" />
      <line x1="75" y1="23" x2="67" y2="27" />
      <line x1="75" y1="57" x2="67" y2="53" />
      <line x1="57" y1="75" x2="53" y2="67" />
      <line x1="23" y1="75" x2="27" y2="67" />
      <line x1="5" y1="57" x2="13" y2="53" />
      <line x1="5" y1="23" x2="13" y2="27" />
    </g>
    {/* Crisp bright top white specular ridge */}
    <line
      x1="24"
      y1="5.2"
      x2="56"
      y2="5.2"
      stroke="rgba(255, 255, 255, 0.96)"
      strokeWidth="1.55"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />
    {/* Bottom caustic reflection glint */}
    <line
      x1="25"
      y1="74.8"
      x2="55"
      y2="74.8"
      stroke="var(--crystal-rim-bottom, rgba(103, 232, 249, 0.85))"
      strokeWidth="1.4"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);

/**
 * Shared photorealistic quartz crystal frame overlay + precision SVG prism facet layer.
 * Renders one of the shared lightweight transparent WebP crystal frames layered with
 * crisp vector bevel edges, white specular ridge, and corner prism glints:
 * - "card": one faceted smoked quartz slab on phone (card-single.webp) and 3-zone slab on desktop (card-wide.webp)
 * - "slab": tapered faceted quartz crystal bar frame (Menu bars, Sheet tiles, Home CTAs, Search prism, Brand)
 * - "keycap": brilliant-cut 3D floating gemstone frame (Bottom Dock gems, Search/Menu/Close jewels)
 * Strictly decorative (aria-hidden, pointer-events-none) so it never blocks taps or scrolling.
 */
export const CrystalFacetsOverlay: React.FC<{
  className?: string;
  variant?: CrystalFacetVariant;
}> = ({ className = "", variant = "slab" }) => {
  if (variant === "card") {
    return (
      <div
        aria-hidden="true"
        data-testid="crystal-card-single-frame-layer"
        data-crystal-frame-variant="card"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
        className={`sb-crystal-facets pointer-events-none absolute inset-0 w-full h-full z-[1] ${className}`}
      >
        <img
          src={CRYSTAL_FRAME_ASSETS.cardSingle}
          alt=""
          aria-hidden="true"
          decoding="async"
          data-testid="crystal-card-single-frame"
          className="sb-crystal-frame-img sb-crystal-card-frame sb-crystal-card-stone-single"
        />
        <img
          src={CRYSTAL_FRAME_ASSETS.cardWide}
          alt=""
          aria-hidden="true"
          decoding="async"
          data-testid="crystal-card-wide-frame"
          className="sb-crystal-frame-img sb-crystal-card-frame sb-crystal-card-stone-wide"
        />
        <CrystalCardPrismSvg />
      </div>
    );
  }

  const src =
    variant === "keycap"
      ? CRYSTAL_FRAME_ASSETS.gemBase
      : CRYSTAL_FRAME_ASSETS.barBase;

  return (
    <div
      aria-hidden="true"
      data-crystal-frame-variant={variant}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
      }}
      className={`sb-crystal-facets pointer-events-none absolute inset-0 w-full h-full z-[1] ${className}`}
    >
      <img
        src={src}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="sb-crystal-frame-img"
      />
      {variant === "keycap" ? <CrystalKeycapPrismSvg /> : <CrystalSlabPrismSvg />}
    </div>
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
