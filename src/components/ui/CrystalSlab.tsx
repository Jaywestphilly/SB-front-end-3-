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
const CrystalCardPrismSvg: React.FC = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 400 160"
    preserveAspectRatio="none"
    className="sb-crystal-svg-overlay sb-crystal-svg-overlay--card"
  >
    {/* Subtle internal diagonal crystal refraction facet planes (corners & top shelf only — zero text fog) */}
    <polygon
      points="18,2 146,2 96,34 4,40 4,16"
      fill="rgba(220, 238, 255, 0.055)"
    />
    <polygon
      points="272,2 382,2 396,16 396,42 324,26"
      fill="rgba(125, 211, 252, 0.05)"
    />
    <polygon
      points="4,116 74,142 152,158 18,158 4,144"
      fill="rgba(56, 189, 248, 0.045)"
    />
    <polygon
      points="396,112 396,144 382,158 260,158 338,136"
      fill="rgba(0, 245, 212, 0.045)"
    />

    {/* Emerald-cut outer double-bevel crystal rim */}
    <polygon
      points="16,1.5 384,1.5 398.5,16 398.5,144 384,158.5 16,158.5 1.5,144 1.5,16"
      fill="none"
      stroke="var(--sb-card-bevel-outer, rgba(165, 236, 255, 0.62))"
      strokeWidth="1.35"
      vectorEffect="non-scaling-stroke"
    />
    {/* Stepped inner chamfered prism bevel */}
    <polygon
      points="20,5 380,5 394.5,19.5 394.5,140.5 380,155 20,155 5.5,140.5 5.5,19.5"
      fill="none"
      stroke="var(--sb-card-bevel-inner, rgba(186, 230, 253, 0.24))"
      strokeWidth="0.9"
      vectorEffect="non-scaling-stroke"
    />

    {/* Razor-bright white top specular ridge */}
    <line
      x1="28"
      y1="1.8"
      x2="372"
      y2="1.8"
      stroke="rgba(255, 255, 255, 0.92)"
      strokeWidth="1.5"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />
    <line
      x1="56"
      y1="5.2"
      x2="344"
      y2="5.2"
      stroke="rgba(220, 244, 255, 0.42)"
      strokeWidth="0.8"
      vectorEffect="non-scaling-stroke"
    />

    {/* Bottom caustic reflection ridge */}
    <line
      x1="44"
      y1="158.2"
      x2="356"
      y2="158.2"
      stroke="var(--sb-card-caustic-rim, rgba(56, 212, 255, 0.78))"
      strokeWidth="1.4"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />

    {/* Crisp chamfer corner prism glints */}
    <polyline
      points="1.8,24 1.8,16 16,1.8 32,1.8"
      fill="none"
      stroke="rgba(255, 255, 255, 0.95)"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
    <polyline
      points="368,1.8 384,1.8 398.2,16 398.2,24"
      fill="none"
      stroke="rgba(224, 248, 255, 0.85)"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
    <polyline
      points="1.8,136 1.8,144 16,158.2 30,158.2"
      fill="none"
      stroke="var(--sb-card-caustic-rim, rgba(103, 232, 249, 0.78))"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
    <polyline
      points="370,158.2 384,158.2 398.2,144 398.2,136"
      fill="none"
      stroke="rgba(240, 252, 255, 0.84)"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />

    {/* Subtle internal facet crease cuts near corners (cleavage reflection) */}
    <line
      x1="16"
      y1="1.8"
      x2="20"
      y2="5.2"
      stroke="rgba(255, 255, 255, 0.7)"
      strokeWidth="0.9"
      vectorEffect="non-scaling-stroke"
    />
    <line
      x1="384"
      y1="1.8"
      x2="380"
      y2="5.2"
      stroke="rgba(255, 255, 255, 0.65)"
      strokeWidth="0.9"
      vectorEffect="non-scaling-stroke"
    />
    <line
      x1="16"
      y1="158.2"
      x2="20"
      y2="154.8"
      stroke="var(--sb-card-caustic-rim, rgba(103, 232, 249, 0.6))"
      strokeWidth="0.9"
      vectorEffect="non-scaling-stroke"
    />
    <line
      x1="384"
      y1="158.2"
      x2="380"
      y2="154.8"
      stroke="rgba(240, 252, 255, 0.65)"
      strokeWidth="0.9"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);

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
