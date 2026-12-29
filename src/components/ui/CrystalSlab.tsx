import React from "react";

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

export const CRYSTAL_FRAME_ASSETS = {
  cardWide: "/assets/crystal/card-wide.webp",
  cardMobile: "/assets/crystal/card-mobile.webp",
  barBase: "/assets/crystal/bar-base.webp",
  gemBase: "/assets/crystal/gem-base.webp",
} as const;

/**
 * Shared photorealistic quartz crystal frame overlay.
 * Renders one of the 4 shared lightweight transparent WebP crystal frames:
 * - "card": stacked 2-shard broken-stone frame on <420px mobile + 3-shard broken-stone frame on >=420px
 * - "slab": tapered faceted quartz crystal bar frame (Menu bars, Home CTAs, Search prism, Brand)
 * - "keycap": brilliant-cut 3D floating gemstone frame (Bottom Dock gems, COPILOT, MY BLOC, Search/Menu jewels)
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
        data-testid="crystal-broken-stone-overlay"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
        className={`sb-crystal-facets pointer-events-none absolute inset-0 w-full h-full z-[1] ${className}`}
      >
        {/* Mobile (<420px, including 390px iPhone): Real 2-shard broken quartz stone with physical horizontal fracture gap */}
        <img
          src={CRYSTAL_FRAME_ASSETS.cardMobile}
          alt=""
          aria-hidden="true"
          decoding="async"
          data-testid="crystal-card-mobile-seams"
          className="sb-crystal-frame-img sb-crystal-card-frame sb-crystal-card-stone-mobile sb-crystal-card-seams"
        />
        {/* Landscape & Desktop (>=420px): Real 3-shard broken quartz stone with V-notch fracture joints & cyan->violet->amber rim */}
        <img
          src={CRYSTAL_FRAME_ASSETS.cardWide}
          alt=""
          aria-hidden="true"
          decoding="async"
          data-testid="crystal-card-desktop-seams"
          className="sb-crystal-frame-img sb-crystal-card-frame sb-crystal-card-stone-desktop sb-crystal-card-seams"
        />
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
