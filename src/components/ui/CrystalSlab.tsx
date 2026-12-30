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
 * Shared photorealistic quartz crystal frame overlay.
 * Renders one of the shared lightweight transparent WebP crystal frames:
 * - "card": one faceted smoked quartz slab on phone (card-single.webp, zero crack) and 3-zone slab on desktop (card-wide.webp)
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
