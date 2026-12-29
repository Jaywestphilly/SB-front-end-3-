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
    const prismRimId = `cfPrismRim-${uid}`;
    const prismRimMobId = `cfPrismRimMob-${uid}`;
    const shardLeftId = `cfShardL-${uid}`;
    const shardMidId = `cfShardM-${uid}`;
    const shardRightId = `cfShardR-${uid}`;
    const seamGlowId = `cfSeamG-${uid}`;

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
        {/* MOBILE (<420px, including 390px iPhone): Uneven Broken-Stone Outline + Prismatic Cyan->Violet->Amber Rim + Active Seams Splitting 3 Regions */}
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 360 204"
          preserveAspectRatio="none"
          data-testid="crystal-card-mobile-seams"
          className="sb-crystal-card-stone-mobile sb-crystal-card-seams w-full h-full"
        >
          <defs>
            <linearGradient id={prismRimMobId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#67e8f9" />
              <stop offset="26%" stopColor="#f0f9ff" />
              <stop offset="52%" stopColor="#c084fc" />
              <stop offset="76%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#fbbf24" />
            </linearGradient>
            <linearGradient id={crownGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.46" />
              <stop offset="100%" stopColor="#67e8f9" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id={pavilionGradId} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.34" />
              <stop offset="52%" stopColor="#a855f7" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.3" />
            </linearGradient>
          </defs>

          {/* Translucent fractured crown bevel & lower prismatic shard bevels */}
          <polygon
            points="3,15 13,2.5 65,1 175,2.5 189,10.5 204,1.8 344,3 357,17 346,24 202,13 189,21 174,13 16,13"
            fill={`url(#${crownGradId})`}
          />
          <polygon
            points="14,191 124,192 141,183 157,191 344,191 356,188 345,201 157,200 141,193 125,202 12,201 2,187"
            fill={`url(#${pavilionGradId})`}
          />
          {/* Subtle tinted region planes: Left Ticker Shard, Right Price Shard, Middle Sparkline Chamber */}
          <polygon points="13,12 184,12 162,92 10,96 3,89 3,16" fill="rgba(56, 189, 248, 0.055)" />
          <polygon points="196,12 346,13 357,20 358,88 350,96 172,92" fill="rgba(192, 132, 252, 0.06)" />
          <polygon points="10,97 350,97 358,105 356,162 346,166 14,166 3,158 3,105" fill="rgba(14, 42, 68, 0.22)" />

          {/* ACTIVE MOBILE FRACTURE SEAMS (ON at 390px!): splits Top Left Ticker Shard | Top Right Price Shard | Middle Sparkline Pane */}
          {/* 1. Diagonal cleavage seam from top V-notch cleft splitting Ticker Shard & Price Shard */}
          <polyline
            points="189,11 177,44 166,94"
            fill="none"
            stroke="#e0f2fe"
            strokeOpacity="0.62"
            strokeWidth="1.35"
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            points="192,11 180,45 169,94"
            fill="none"
            stroke="#c084fc"
            strokeOpacity="0.48"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />

          {/* 2. Upper horizontal fractured crystal seam separating top shards from the Middle Sparkline Pane */}
          <polyline
            points="2,89 10,97 166,94 218,98 350,96 358,89"
            fill="none"
            stroke={`url(#${prismRimMobId})`}
            strokeOpacity="0.72"
            strokeWidth="1.3"
            vectorEffect="non-scaling-stroke"
          />
          {/* 3. Lower fractured crystal seam separating Middle Sparkline Pane from bottom VOL edge */}
          <polyline
            points="2,105 12,163 136,165 148,159 254,165 349,163 358,105"
            fill="none"
            stroke="rgba(186, 230, 253, 0.34)"
            strokeWidth="0.95"
            vectorEffect="non-scaling-stroke"
          />
          {/* 4. Branching mineral hairline cracks radiating from clefts & corners */}
          <path
            d="M 13 3 L 26 22 L 16 44 M 344 3 L 330 24 L 348 48 M 141 193 L 154 165 M 141 193 L 122 165 M 350 96 L 332 118"
            fill="none"
            stroke="rgba(224, 242, 254, 0.42)"
            strokeWidth="0.9"
            vectorEffect="non-scaling-stroke"
          />

          {/* Outer uneven 21-vertex broken-stone rim with shifting cyan -> white -> violet -> emerald -> amber gradient */}
          <polygon
            points="3,15 13,2.5 65,1 175,2.5 189,10.5 204,1.8 344,3 357,17 358.5,89 350.5,97 358,105 356.5,188 345,201 157,200 141,193 125,202 12,201 2,187 2,105 9.5,97 1.5,89"
            fill="none"
            stroke={`url(#${prismRimMobId})`}
            strokeWidth="1.9"
            strokeLinejoin="miter"
            vectorEffect="non-scaling-stroke"
          />
          {/* Bright specular highlight flashes at top V-cleft and side notches */}
          <circle cx="189" cy="11" r="2.6" fill="#ffffff" fillOpacity="0.82" />
          <circle cx="10" cy="97" r="2.2" fill="#67e8f9" fillOpacity="0.8" />
          <circle cx="350" cy="97" r="2.2" fill="#c084fc" fillOpacity="0.8" />
        </svg>

        {/* DESKTOP & LANDSCAPE (>=420px): 26-Vertex 3-Shard Broken Mineral Stone (Left Ticker Shard | Middle Sparkline Chamber | Right Price Shard) */}
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 600 132"
          preserveAspectRatio="none"
          data-testid="crystal-card-desktop-seams"
          className="sb-crystal-card-stone-desktop sb-crystal-card-seams w-full h-full"
        >
          <defs>
            <linearGradient id={prismRimId} x1="0" y1="0" x2="1" y2="0.45">
              <stop offset="0%" stopColor="#67e8f9" />
              <stop offset="24%" stopColor="#f8fafc" />
              <stop offset="46%" stopColor="#34d399" />
              <stop offset="68%" stopColor="#c084fc" />
              <stop offset="86%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#67e8f9" />
            </linearGradient>
            <linearGradient id={seamGlowId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
              <stop offset="48%" stopColor="#67e8f9" stopOpacity="0.58" />
              <stop offset="78%" stopColor="#c084fc" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.72" />
            </linearGradient>
            <linearGradient id={shardLeftId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id={shardMidId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.12" />
              <stop offset="55%" stopColor="#8b5cf6" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.12" />
            </linearGradient>
            <linearGradient id={shardRightId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#c084fc" stopOpacity="0.13" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.1" />
            </linearGradient>
          </defs>

          {/* 3 Distinct Joined Crystal Region Facet Panes */}
          {/* Region 1: Left Ticker Shard */}
          <polygon
            points="3,18.5 15.6,2.4 84,0.6 165.6,1.8 182.4,13 167.4,118.2 147.6,131.2 26.4,130.4 7.2,119.5 1.8,97.7"
            fill={`url(#${shardLeftId})`}
          />
          {/* Region 2: Middle Volumetric Sparkline Chamber */}
          <polygon
            points="182.4,13 201,1 312,1.8 403.2,0.8 421.2,13.5 406.8,117.8 387.6,131.2 276,129.8 189.6,131.2 167.4,118.2"
            fill={`url(#${shardMidId})`}
          />
          {/* Region 3: Right Price Shard */}
          <polygon
            points="421.2,13.5 441,1 568.8,2.1 592.8,12.5 598.2,33 595.2,104.3 585,128.8 564,131.4 433.2,130.6 406.8,117.8"
            fill={`url(#${shardRightId})`}
          />

          {/* Thick fractured top crystal crown bevels along each of the 3 shards */}
          <polygon points="15.6,2.4 165.6,1.8 176,11 22,10" fill="rgba(240, 252, 255, 0.24)" />
          <polygon points="201,1 403.2,0.8 413,11 193,11" fill="rgba(224, 248, 255, 0.2)" />
          <polygon points="441,1 568.8,2.1 584,12 432,12" fill="rgba(245, 224, 255, 0.22)" />

          {/* Fractured lower mineral pavilion reflections */}
          <polygon points="26.4,130.4 147.6,131.2 161,119 18,120" fill="rgba(56, 189, 248, 0.22)" />
          <polygon points="189.6,131.2 387.6,131.2 400,119 175,119" fill="rgba(168, 85, 247, 0.22)" />
          <polygon points="433.2,130.6 564,131.4 576,120 416,120" fill="rgba(251, 191, 36, 0.18)" />

          {/* Primary Diagonal Fracture Cleavage Seams Separating Left Shard | Middle Pane | Right Shard */}
          {/* Seam 1 (Left <-> Middle) */}
          <polygon
            points="178,10 186,10 171,121 163,121"
            fill="rgba(224, 248, 255, 0.16)"
          />
          <polyline
            points="182.4,13 175,64 167.4,118.2"
            fill="none"
            stroke={`url(#${seamGlowId})`}
            strokeWidth="2.0"
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            points="186.5,10 179.5,64 172,121"
            fill="none"
            stroke="rgba(103, 232, 249, 0.45)"
            strokeWidth="1.0"
            vectorEffect="non-scaling-stroke"
          />

          {/* Seam 2 (Middle <-> Right) */}
          <polygon
            points="417,10 425,10 411,121 403,121"
            fill="rgba(240, 224, 255, 0.16)"
          />
          <polyline
            points="421.2,13.5 414,66 406.8,117.8"
            fill="none"
            stroke={`url(#${seamGlowId})`}
            strokeWidth="2.0"
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            points="425.5,10 418.5,66 411.5,121"
            fill="none"
            stroke="rgba(192, 132, 252, 0.48)"
            strokeWidth="1.0"
            vectorEffect="non-scaling-stroke"
          />

          {/* Internal Mineral Crack Fractures & Facet Cleavages across the Stone Face */}
          <path
            d="M 165.6 2 L 176 28 L 196 14 M 403.2 1 L 415 30 L 444 10 M 167.4 118.2 L 146 96 L 130 130 M 406.8 117.8 L 434 94 L 456 130 M 15.6 2.4 L 30 24 L 12 48 M 585 128.8 L 566 104 L 594 82"
            fill="none"
            stroke="rgba(224, 248, 255, 0.36)"
            strokeWidth="0.95"
            vectorEffect="non-scaling-stroke"
          />

          {/* Subtle recessed lower bevel rail across the 3 shards */}
          <line x1="18" y1="104" x2="582" y2="104" stroke="rgba(186, 230, 253, 0.16)" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />

          {/* Outer 26-Vertex Fractured Broken-Stone Silhouette stroked with Prismatic Cyan -> White -> Emerald -> Violet -> Amber Rim */}
          <polygon
            points="3,18.5 15.6,2.4 84,0.6 165.6,1.8 182.4,13 201,1 312,1.8 403.2,0.8 421.2,13.5 441,1 568.8,2.1 592.8,12.5 598.2,33 595.2,104.3 585,128.8 564,131.4 433.2,130.6 406.8,117.8 387.6,131.2 276,129.8 189.6,131.2 167.4,118.2 147.6,131.2 26.4,130.4 7.2,119.5 1.8,97.7"
            fill="none"
            stroke={`url(#${prismRimId})`}
            strokeWidth="2.0"
            strokeLinejoin="miter"
            vectorEffect="non-scaling-stroke"
          />

          {/* Prismatic corner/cleft specular flares */}
          <circle cx="182.4" cy="13" r="3" fill="#ffffff" fillOpacity="0.85" />
          <circle cx="421.2" cy="13.5" r="3" fill="#f5d0fe" fillOpacity="0.85" />
          <circle cx="167.4" cy="118.2" r="2.6" fill="#67e8f9" fillOpacity="0.78" />
          <circle cx="406.8" cy="117.8" r="2.6" fill="#fbbf24" fillOpacity="0.78" />
        </svg>
      </div>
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
