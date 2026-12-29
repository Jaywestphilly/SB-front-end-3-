import React from "react";

export type CrystalTone =
  | "diamond"
  | "cyan"
  | "teal"
  | "emerald"
  | "sapphire"
  | "amethyst-edge";

export type CrystalCutSize = "sm" | "md" | "lg";

export interface CrystalSlabProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: CrystalTone;
  cut?: CrystalCutSize;
  interactive?: boolean;
  active?: boolean;
  facets?: boolean;
  children: React.ReactNode;
}

/**
 * Lightweight inline SVG facet-mesh overlay for emerald-cut crystal geometry.
 * Strictly decorative (aria-hidden, pointer-events-none) so it never blocks taps or scrolling.
 */
export const CrystalFacetsOverlay: React.FC<{ className?: string }> = ({
  className = "",
}) => (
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
    {/* Crisp outer emerald-cut octagonal bevel rim */}
    <polygon
      points="11,1 229,1 239,11 239,53 229,63 11,63 1,53 1,11"
      fill="none"
      stroke="var(--crystal-rim-strong, rgba(224, 247, 255, 0.65))"
      strokeWidth="1.25"
      vectorEffect="non-scaling-stroke"
    />
    {/* Inner chamfered crystal table */}
    <polygon
      points="15,5 225,5 234,14 234,50 225,59 15,59 6,50 6,14"
      fill="none"
      stroke="rgba(224, 247, 255, 0.22)"
      strokeWidth="0.8"
      vectorEffect="non-scaling-stroke"
    />
    {/* Diagonal chamfer corner facet creases */}
    <line
      x1="1"
      y1="11"
      x2="15"
      y2="5"
      stroke="rgba(255, 255, 255, 0.34)"
      strokeWidth="0.85"
      vectorEffect="non-scaling-stroke"
    />
    <line
      x1="225"
      y1="5"
      x2="239"
      y2="11"
      stroke="rgba(255, 255, 255, 0.3)"
      strokeWidth="0.85"
      vectorEffect="non-scaling-stroke"
    />
    <line
      x1="1"
      y1="53"
      x2="15"
      y2="59"
      stroke="rgba(56, 189, 248, 0.3)"
      strokeWidth="0.85"
      vectorEffect="non-scaling-stroke"
    />
    <line
      x1="225"
      y1="59"
      x2="239"
      y2="53"
      stroke="rgba(0, 245, 212, 0.32)"
      strokeWidth="0.85"
      vectorEffect="non-scaling-stroke"
    />
    {/* Faint internal glass prism planes */}
    <polygon
      points="28,5 142,5 118,59 15,59"
      fill="rgba(255, 255, 255, 0.04)"
    />
    <polygon
      points="158,5 225,5 234,14 210,59 146,59"
      fill="rgba(56, 189, 248, 0.045)"
    />
  </svg>
);

export const CrystalSlab: React.FC<CrystalSlabProps> = ({
  tone = "diamond",
  cut = "md",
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
      {facets && <CrystalFacetsOverlay />}
      {children}
    </div>
  );
};
