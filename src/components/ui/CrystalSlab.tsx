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
 * Photorealistic multi-faceted SVG quartz crystal shader overlay.
 * Replaces flat uniform cartoon wireframe outlines with:
 * - Thick frosted-quartz translucent bevel walls & blurred caustic light pools
 * - 12-20 overlapping internal triangular crystal facets at contrasting brightnesses
 * - Variable-thickness specular highlight ridges & 4-point optical lens glints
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
  const causticGlowId = `cfCaustic-${uid}`;
  const blurFilterId = `cfBlur-${uid}`;

  if (variant === "card") {
    const prismRimId = `cfPrismRim-${uid}`;
    const prismRimMobId = `cfPrismRimMob-${uid}`;
    const frostWallId = `cfFrostWall-${uid}`;
    const frostWallMobId = `cfFrostMob-${uid}`;
    const seamFrostId = `cfSeamF-${uid}`;
    const specTopId = `cfSpecTop-${uid}`;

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
        {/* MOBILE (<420px, including 390px iPhone): Thick Frosted-Quartz Broken-Stone with Luminous Fracture Seams */}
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
              <stop offset="0%" stopColor="#a5f3fc" stopOpacity="0.92" />
              <stop offset="22%" stopColor="#ffffff" stopOpacity="0.96" />
              <stop offset="48%" stopColor="#c084fc" stopOpacity="0.88" />
              <stop offset="76%" stopColor="#34d399" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#fcd34d" stopOpacity="0.88" />
            </linearGradient>
            <linearGradient id={frostWallMobId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e0faff" stopOpacity="0.46" />
              <stop offset="35%" stopColor="#67e8f9" stopOpacity="0.28" />
              <stop offset="68%" stopColor="#c084fc" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.28" />
            </linearGradient>
            <linearGradient id={crownGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.62" />
              <stop offset="55%" stopColor="#bae6fd" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#67e8f9" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={pavilionGradId} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.48" />
              <stop offset="48%" stopColor="#c084fc" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.38" />
            </linearGradient>
            <filter id={blurFilterId} x="-12%" y="-12%" width="124%" height="124%">
              <feGaussianBlur stdDeviation="3.2" />
            </filter>
          </defs>

          {/* Soft thick frosted-quartz internal perimeter mass (creates real physical glass thickness!) */}
          <polygon
            points="3,15 13,2.5 65,1 175,2.5 189,10.5 204,1.8 344,3 357,17 358.5,89 350.5,97 358,105 356.5,188 345,201 157,200 141,193 125,202 12,201 2,187 2,105 9.5,97 1.5,89"
            fill="none"
            stroke={`url(#${frostWallMobId})`}
            strokeWidth="12"
            filter={`url(#${blurFilterId})`}
          />

          {/* Sculpted angular frosted crown & pavilion crystal bevel facets */}
          <polygon
            points="3,15 13,2.5 65,1 175,2.5 189,10.5 204,1.8 344,3 357,17 342,26 202,15 189,24 174,15 19,16"
            fill={`url(#${crownGradId})`}
          />
          <polygon
            points="14,187 124,189 141,179 157,188 342,188 356,188 345,201 157,200 141,193 125,202 12,201 2,187"
            fill={`url(#${pavilionGradId})`}
          />

          {/* Overlapping semi-transparent internal quartz shard planes */}
          <polygon points="13,12 128,12 88,92 10,96 3,89 3,16" fill="rgba(165, 243, 252, 0.08)" />
          <polygon points="128,12 184,12 164,92 88,92" fill="rgba(255, 255, 255, 0.04)" />
          <polygon points="196,12 292,13 262,92 172,92" fill="rgba(192, 132, 252, 0.065)" />
          <polygon points="292,13 346,13 357,20 358,88 350,96 262,92" fill="rgba(224, 248, 255, 0.08)" />
          <polygon points="10,97 190,95 162,165 14,166 3,158 3,105" fill="rgba(56, 189, 248, 0.07)" />
          <polygon points="190,95 350,96 358,105 356,162 346,166 162,165" fill="rgba(168, 85, 247, 0.07)" />

          {/* ACTIVE MOBILE FRACTURED QUARTZ JOINTS (thick glowing frosted crystal cleavage bands, NOT flat lines!) */}
          {/* 1. Diagonal cleavage joint from top V-cleft splitting Ticker Shard & Price Shard */}
          <polygon
            points="183,9 195,9 173,95 161,95"
            fill="rgba(216, 246, 255, 0.22)"
            filter={`url(#${blurFilterId})`}
          />
          <polygon points="186,10 192,10 170,95 164,95" fill="rgba(240, 252, 255, 0.18)" />
          <polyline
            points="189,11 177,44 166,94"
            fill="none"
            stroke="#f0fbff"
            strokeOpacity="0.82"
            strokeWidth="1.2"
            vectorEffect="non-scaling-stroke"
          />

          {/* 2. Frosted horizontal crystal fracture seam separating top shards from Middle Sparkline Chamber */}
          <polyline
            points="2,89 10,97 166,94 218,98 350,96 358,89"
            fill="none"
            stroke={`url(#${prismRimMobId})`}
            strokeOpacity="0.34"
            strokeWidth="5.5"
            filter={`url(#${blurFilterId})`}
          />
          <polyline
            points="2,89 10,97 166,94 218,98 350,96 358,89"
            fill="none"
            stroke={`url(#${prismRimMobId})`}
            strokeOpacity="0.82"
            strokeWidth="1.15"
            vectorEffect="non-scaling-stroke"
          />

          {/* 3. Lower subtle mineral cleavage shelf & organic corner fracture cracks */}
          <polyline
            points="2,105 14,164 136,166 148,160 254,166 348,164 358,105"
            fill="none"
            stroke="rgba(206, 242, 255, 0.36)"
            strokeWidth="0.9"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d="M 13 3 L 28 24 L 15 48 M 344 3 L 328 25 L 348 48 M 141 193 L 156 164 M 141 193 L 120 165 M 166 94 L 146 112 M 350 96 L 328 122"
            fill="none"
            stroke="rgba(240, 250, 255, 0.52)"
            strokeWidth="0.85"
            vectorEffect="non-scaling-stroke"
          />

          {/* Whisper-crisp prismatic specular edge rim (thin & radiant, never a chunky neon outline) */}
          <polygon
            points="3,15 13,2.5 65,1 175,2.5 189,10.5 204,1.8 344,3 357,17 358.5,89 350.5,97 358,105 356.5,188 345,201 157,200 141,193 125,202 12,201 2,187 2,105 9.5,97 1.5,89"
            fill="none"
            stroke={`url(#${prismRimMobId})`}
            strokeWidth="1.35"
            vectorEffect="non-scaling-stroke"
          />

          {/* 4-point optical crystal glints at fracture clefts */}
          <path d="M189 4 L190.5 9.5 L196 11 L190.5 12.5 L189 18 L187.5 12.5 L182 11 L187.5 9.5 Z" fill="#ffffff" fillOpacity="0.88" />
          <path d="M141 186 L142.2 191.8 L148 193 L142.2 194.2 L141 200 L139.8 194.2 L134 193 L139.8 191.8 Z" fill="#a5f3fc" fillOpacity="0.85" />
        </svg>

        {/* DESKTOP & LANDSCAPE (>=420px): Photorealistic Thick Frosted-Quartz 3-Region Broken Stone matching photo-3.jpg */}
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 600 132"
          preserveAspectRatio="none"
          data-testid="crystal-card-desktop-seams"
          className="sb-crystal-card-stone-desktop sb-crystal-card-seams w-full h-full"
        >
          <defs>
            <linearGradient id={prismRimId} x1="0" y1="0" x2="1" y2="0.35">
              <stop offset="0%" stopColor="#a5f3fc" stopOpacity="0.95" />
              <stop offset="18%" stopColor="#ffffff" stopOpacity="0.98" />
              <stop offset="34%" stopColor="#67e8f9" stopOpacity="0.92" />
              <stop offset="52%" stopColor="#c084fc" stopOpacity="0.88" />
              <stop offset="70%" stopColor="#ffffff" stopOpacity="0.96" />
              <stop offset="86%" stopColor="#fbbf24" stopOpacity="0.86" />
              <stop offset="100%" stopColor="#67e8f9" stopOpacity="0.92" />
            </linearGradient>
            <linearGradient id={frostWallId} x1="0" y1="0" x2="1" y2="0.6">
              <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.52" />
              <stop offset="28%" stopColor="#67e8f9" stopOpacity="0.48" />
              <stop offset="48%" stopColor="#34d399" stopOpacity="0.4" />
              <stop offset="68%" stopColor="#c084fc" stopOpacity="0.48" />
              <stop offset="88%" stopColor="#fbbf24" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#e0f2fe" stopOpacity="0.48" />
            </linearGradient>
            <linearGradient id={seamFrostId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.72" />
              <stop offset="25%" stopColor="#67e8f9" stopOpacity="0.45" />
              <stop offset="60%" stopColor="#c084fc" stopOpacity="0.42" />
              <stop offset="88%" stopColor="#34d399" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.78" />
            </linearGradient>
            <linearGradient id={specTopId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.62" />
              <stop offset="45%" stopColor="#bae6fd" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </linearGradient>
            <filter id={`cfDeskBlur-${uid}`} x="-12%" y="-18%" width="124%" height="136%">
              <feGaussianBlur stdDeviation="3.8" />
            </filter>
          </defs>

          {/* LAYER 1: Thick luminous frosted-quartz perimeter bezel mass (softly blurred mineral ice wall!) */}
          <polygon
            points="3,18.5 15.6,2.4 84,0.6 165.6,1.8 182.4,13 201,1 312,1.8 403.2,0.8 421.2,13.5 441,1 568.8,2.1 592.8,12.5 598.2,33 595.2,104.3 585,128.8 564,131.4 433.2,130.6 406.8,117.8 387.6,131.2 276,129.8 189.6,131.2 167.4,118.2 147.6,131.2 26.4,130.4 7.2,119.5 1.8,97.7"
            fill="none"
            stroke={`url(#${frostWallId})`}
            strokeWidth="15"
            filter={`url(#cfDeskBlur-${uid})`}
          />

          {/* LAYER 2: Thick frosted crystalline bevel slabs around each of the 3 shards */}
          {/* Top bright frosty crown bevels */}
          <polygon points="15.6,2.4 165.6,1.8 178,13 158,15 24,13 7,24" fill={`url(#${specTopId})`} />
          <polygon points="201,1 403.2,0.8 416,13 396,15 206,14 188,15" fill={`url(#${specTopId})`} />
          <polygon points="441,1 568.8,2.1 592.8,12.5 578,17 444,14 426,15" fill={`url(#${specTopId})`} />

          {/* Thick bottom frosty prismatic pavilion walls (icy cyan -> emerald -> violet -> quartz white) */}
          <polygon points="7.2,119.5 26.4,130.4 147.6,131.2 167.4,118.2 152,114 22,115" fill="rgba(103, 232, 249, 0.28)" />
          <polygon points="167.4,118.2 189.6,131.2 387.6,131.2 406.8,117.8 390,114 184,114" fill="rgba(167, 139, 250, 0.24)" />
          <polygon points="189.6,131.2 292,129.8 272,116 184,116" fill="rgba(52, 211, 153, 0.24)" />
          <polygon points="406.8,117.8 433.2,130.6 564,131.4 585,128.8 572,115 426,115" fill="rgba(186, 230, 253, 0.24)" />

          {/* LAYER 3: Overlapping translucent triangular mineral-glass shard facets across the 3 regions */}
          <polygon points="16,12 110,12 72,116 12,116" fill="rgba(165, 243, 252, 0.055)" />
          <polygon points="196,12 268,12 214,116 172,116" fill="rgba(224, 248, 255, 0.05)" />
          <polygon points="348,12 414,12 400,116 320,116" fill="rgba(192, 132, 252, 0.06)" />
          <polygon points="432,12 512,12 464,116 412,116" fill="rgba(224, 248, 255, 0.06)" />
          <polygon points="512,12 586,16 588,114 464,116" fill="rgba(56, 189, 248, 0.04)" />

          {/* LAYER 4: THICK LUMINOUS FROSTED-QUARTZ V-NOTCH FRACTURE JOINTS (the signature photo-3.jpg detail!) */}
          {/* Joint 1 (Left Ticker Shard <-> Middle Sparkline Pane) */}
          <polygon
            points="165,2 199,2 184,129 149,129"
            fill={`url(#${seamFrostId})`}
            opacity="0.34"
            filter={`url(#cfDeskBlur-${uid})`}
          />
          <polygon points="175,8 190,6 175,123 160,124" fill="rgba(224, 248, 255, 0.16)" />
          <polygon points="182.4,13 196,4 185,46 175,64" fill="rgba(255, 255, 255, 0.24)" />
          <polygon points="167.4,118.2 150,129 162,92 175,64" fill="rgba(103, 232, 249, 0.26)" />
          <polyline
            points="182.4,13 175,64 167.4,118.2"
            fill="none"
            stroke="#f4fcff"
            strokeOpacity="0.88"
            strokeWidth="1.45"
            vectorEffect="non-scaling-stroke"
          />

          {/* Joint 2 (Middle Sparkline Pane <-> Right Price Shard) */}
          <polygon
            points="404,2 438,2 423,129 389,129"
            fill={`url(#${seamFrostId})`}
            opacity="0.34"
            filter={`url(#cfDeskBlur-${uid})`}
          />
          <polygon points="414,8 429,6 414,123 399,124" fill="rgba(240, 224, 255, 0.16)" />
          <polygon points="421.2,13.5 438,4 426,48 414,66" fill="rgba(255, 255, 255, 0.26)" />
          <polygon points="406.8,117.8 390,129 402,92 414,66" fill="rgba(192, 132, 252, 0.28)" />
          <polyline
            points="421.2,13.5 414,66 406.8,117.8"
            fill="none"
            stroke="#f8f2ff"
            strokeOpacity="0.88"
            strokeWidth="1.45"
            vectorEffect="non-scaling-stroke"
          />

          {/* Organic branching quartz fracture cracks & beveled internal facets */}
          <path
            d="M 165.6 2 L 176 28 L 201 12 M 403.2 1 L 415 30 L 444 10 M 167.4 118.2 L 146 96 L 128 130 M 406.8 117.8 L 434 94 L 456 130 M 15.6 2.4 L 32 24 L 10 52 M 585 128.8 L 564 102 L 594 78"
            fill="none"
            stroke="rgba(240, 250, 255, 0.48)"
            strokeWidth="0.9"
            vectorEffect="non-scaling-stroke"
          />

          {/* Recessed lower crystal shelf rail */}
          <line x1="16" y1="100" x2="584" y2="100" stroke="rgba(186, 234, 255, 0.22)" strokeWidth="0.85" vectorEffect="non-scaling-stroke" />

          {/* Crisp razor-thin prismatic outer edge highlight (replaces flat thick neon wireframe) */}
          <polygon
            points="3,18.5 15.6,2.4 84,0.6 165.6,1.8 182.4,13 201,1 312,1.8 403.2,0.8 421.2,13.5 441,1 568.8,2.1 592.8,12.5 598.2,33 595.2,104.3 585,128.8 564,131.4 433.2,130.6 406.8,117.8 387.6,131.2 276,129.8 189.6,131.2 167.4,118.2 147.6,131.2 26.4,130.4 7.2,119.5 1.8,97.7"
            fill="none"
            stroke={`url(#${prismRimId})`}
            strokeWidth="1.35"
            vectorEffect="non-scaling-stroke"
          />

          {/* Optical 4-point crystal star flares at V-notch joints */}
          <path d="M182.4 5 L184 11.4 L190.4 13 L184 14.6 L182.4 21 L180.8 14.6 L174.4 13 L180.8 11.4 Z" fill="#ffffff" fillOpacity="0.92" />
          <path d="M421.2 5.5 L422.8 11.9 L429.2 13.5 L422.8 15.1 L421.2 21.5 L419.6 15.1 L413.2 13.5 L419.6 11.9 Z" fill="#fae8ff" fillOpacity="0.92" />
          <circle cx="167.4" cy="118.2" r="2.8" fill="#67e8f9" fillOpacity="0.82" />
          <circle cx="406.8" cy="117.8" r="2.8" fill="#fcd34d" fillOpacity="0.82" />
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
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.76" />
            <stop offset="55%" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={pavilionGradId} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="var(--crystal-pavilion-a, rgba(0,245,212,0.82))" />
            <stop offset="65%" stopColor="var(--crystal-pavilion-b, rgba(56,189,248,0.34))" />
            <stop offset="100%" stopColor="transparent" />
          </linearGradient>
          <radialGradient id={causticGlowId} cx="50%" cy="88%" r="58%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.52" />
            <stop offset="40%" stopColor="var(--crystal-pavilion-a, rgba(0,245,212,0.65))" />
            <stop offset="100%" stopColor="transparent" />
          </radialGradient>
        </defs>

        {/* Blazing internal jewel caustic fire */}
        <ellipse cx="60" cy="64" rx="48" ry="20" fill={`url(#${causticGlowId})`} />

        {/* Brilliant-cut 16-facet jewel crown, bezel & pavilion triangles */}
        {/* Top crown facets */}
        <polygon points="26,1 94,1 84,15 36,15" fill={`url(#${crownGradId})`} />
        <polygon points="26,1 36,15 16,25 1,26" fill="rgba(255,255,255,0.44)" />
        <polygon points="94,1 119,26 104,25 84,15" fill="rgba(255,255,255,0.24)" />
        {/* Side girdle bevel facets */}
        <polygon points="1,26 16,25 16,51 1,50" fill="var(--crystal-wall-a, rgba(224,244,255,0.34))" />
        <polygon points="119,26 104,25 104,51 119,50" fill="var(--crystal-wall-b, rgba(56,189,248,0.28))" />
        {/* Lower pavilion fire facets */}
        <polygon points="1,50 16,51 36,61 26,75" fill="var(--crystal-pavilion-b, rgba(56,189,248,0.46))" />
        <polygon points="119,50 104,51 84,61 94,75" fill="var(--crystal-pavilion-a, rgba(0,245,212,0.62))" />
        <polygon points="36,61 84,61 94,75 26,75" fill={`url(#${pavilionGradId})`} />
        {/* Internal diagonal cut-gemstone light refraction triangles */}
        <polygon points="36,15 72,15 50,61 22,52" fill="rgba(255,255,255,0.14)" />
        <polygon points="72,15 84,15 104,25 84,61 50,61" fill="var(--crystal-facet-tint, rgba(56,228,248,0.18))" />
        <polygon points="16,25 36,15 44,44 16,51" fill="rgba(255,255,255,0.08)" />

        {/* Crisp faceted jewel crease lines (delicate diamond reflections, NOT thick cartoon walls) */}
        <polygon
          points="36,15 84,15 104,25 104,51 84,61 36,61 16,51 16,25"
          fill="none"
          stroke="rgba(255,255,255,0.48)"
          strokeWidth="0.9"
          vectorEffect="non-scaling-stroke"
        />
        <line x1="26" y1="1" x2="36" y2="15" stroke="rgba(255,255,255,0.78)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1="94" y1="1" x2="84" y2="15" stroke="rgba(255,255,255,0.6)" strokeWidth="0.95" vectorEffect="non-scaling-stroke" />
        <line x1="1" y1="26" x2="16" y2="25" stroke="rgba(255,255,255,0.62)" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
        <line x1="119" y1="26" x2="104" y2="25" stroke="rgba(255,255,255,0.48)" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
        <line x1="1" y1="50" x2="16" y2="51" stroke="var(--crystal-glint, #ffffff)" strokeOpacity="0.58" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
        <line x1="119" y1="50" x2="104" y2="51" stroke="var(--crystal-glint, #ffffff)" strokeOpacity="0.55" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
        <line x1="26" y1="75" x2="36" y2="61" stroke="var(--crystal-glint, #ffffff)" strokeOpacity="0.72" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1="94" y1="75" x2="84" y2="61" stroke="var(--crystal-glint, #ffffff)" strokeOpacity="0.72" strokeWidth="1" vectorEffect="non-scaling-stroke" />

        {/* Outer thin diamond specular rim */}
        <polygon
          points="26,1 94,1 119,26 119,50 94,75 26,75 1,50 1,26"
          fill="none"
          stroke="var(--crystal-rim-strong, rgba(242,252,255,0.92))"
          strokeWidth="1.25"
          vectorEffect="non-scaling-stroke"
        />

        {/* Top-left brilliant diamond sparkle flare */}
        <path d="M27 5 L28.4 10.6 L34 12 L28.4 13.4 L27 19 L25.6 13.4 L20 12 L25.6 10.6 Z" fill="#ffffff" fillOpacity="0.92" />
      </svg>
    );
  }

  // Default: "slab" — Photorealistic tapered quartz crystal prism bar (Menu Drawer, Home CTAs, Header Search/COPILOT/MY BLOC)
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 260 64"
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
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.68" />
          <stop offset="48%" stopColor="#ffffff" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={pavilionGradId} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="var(--crystal-pavilion-a, rgba(0,245,212,0.74))" />
          <stop offset="65%" stopColor="var(--crystal-pavilion-b, rgba(56,189,248,0.28))" />
          <stop offset="100%" stopColor="transparent" />
        </linearGradient>
        <linearGradient id={leftWallGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.54" />
          <stop offset="100%" stopColor="var(--crystal-wall-b, rgba(56,189,248,0.24))" />
        </linearGradient>
        <linearGradient id={rightWallGradId} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--crystal-wall-a, rgba(224,244,255,0.44))" />
          <stop offset="100%" stopColor="var(--crystal-pavilion-a, rgba(0,245,212,0.34))" />
        </linearGradient>
        <radialGradient id={causticGlowId} cx="52%" cy="98%" r="54%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.46" />
          <stop offset="35%" stopColor="var(--crystal-pavilion-a, rgba(0,245,212,0.68))" />
          <stop offset="100%" stopColor="transparent" />
        </radialGradient>
      </defs>

      {/* Blazing bottom caustic pool refracting upward inside the quartz bar */}
      <ellipse cx="135" cy="60" rx="108" ry="18" fill={`url(#${causticGlowId})`} />

      {/* Thick beveled top crown & lower glowing pavilion walls */}
      <polygon points="16,1 244,1 232,11 28,11" fill={`url(#${crownGradId})`} />
      <polygon points="28,52 232,52 244,63 16,63" fill={`url(#${pavilionGradId})`} />

      {/* Tapered pointed left & right crystal prism bevel caps */}
      <polygon points="1,22 16,1 28,11 14,24 14,40 28,52 16,63 1,42" fill={`url(#${leftWallGradId})`} />
      <polygon points="259,22 244,1 232,11 246,24 246,40 232,52 244,63 259,42" fill={`url(#${rightWallGradId})`} />

      {/* 7 Overlapping internal fractured-quartz shard planes at contrasting light angles */}
      <polygon points="28,11 112,11 76,52 28,52" fill="rgba(255, 255, 255, 0.09)" />
      <polygon points="112,11 168,11 136,52 76,52" fill="rgba(255, 255, 255, 0.035)" />
      <polygon points="168,11 232,11 246,24 202,52 136,52" fill="var(--crystal-facet-tint, rgba(125,211,252,0.2))" />
      <polygon points="202,52 246,24 246,40 232,52" fill="rgba(255, 255, 255, 0.14)" />
      <polygon points="14,24 28,11 54,36 14,40" fill="rgba(255, 255, 255, 0.12)" />
      <polygon points="94,52 146,18 188,52" fill="var(--crystal-pavilion-b, rgba(56,189,248,0.14))" />

      {/* Subtle internal crystal cleavage ridge lines */}
      <line x1="112" y1="11" x2="76" y2="52" stroke="rgba(255,255,255,0.16)" strokeWidth="0.75" vectorEffect="non-scaling-stroke" />
      <line x1="168" y1="11" x2="202" y2="52" stroke="rgba(255,255,255,0.14)" strokeWidth="0.75" vectorEffect="non-scaling-stroke" />

      {/* Inner crystal table rim */}
      <polygon
        points="28,11 232,11 246,24 246,40 232,52 28,52 14,40 14,24"
        fill="none"
        stroke="rgba(255, 255, 255, 0.3)"
        strokeWidth="0.8"
        vectorEffect="non-scaling-stroke"
      />

      {/* Bevel corner crease ridges connecting outer crystal prism to inner table */}
      <line x1="16" y1="1" x2="28" y2="11" stroke="rgba(255, 255, 255, 0.78)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line x1="1" y1="22" x2="14" y2="24" stroke="rgba(255, 255, 255, 0.56)" strokeWidth="0.85" vectorEffect="non-scaling-stroke" />
      <line x1="244" y1="1" x2="232" y2="11" stroke="rgba(255, 255, 255, 0.68)" strokeWidth="0.95" vectorEffect="non-scaling-stroke" />
      <line x1="259" y1="22" x2="246" y2="24" stroke="rgba(255, 255, 255, 0.5)" strokeWidth="0.85" vectorEffect="non-scaling-stroke" />
      <line x1="16" y1="63" x2="28" y2="52" stroke="var(--crystal-glint, #e8feff)" strokeOpacity="0.68" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line x1="1" y1="42" x2="14" y2="40" stroke="var(--crystal-glint, #e8feff)" strokeOpacity="0.5" strokeWidth="0.85" vectorEffect="non-scaling-stroke" />
      <line x1="244" y1="63" x2="232" y2="52" stroke="var(--crystal-glint, #e8feff)" strokeOpacity="0.72" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line x1="259" y1="42" x2="246" y2="40" stroke="var(--crystal-glint, #e8feff)" strokeOpacity="0.52" strokeWidth="0.85" vectorEffect="non-scaling-stroke" />

      {/* Razor-thin bright top specular streak + bottom caustic edge glint (NO uniform heavy wireframe outline) */}
      <line x1="18" y1="1.5" x2="242" y2="1.5" stroke="#ffffff" strokeOpacity="0.86" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
      <line x1="22" y1="62.5" x2="238" y2="62.5" stroke="var(--crystal-glint, #e8feff)" strokeOpacity="0.84" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      <polygon
        points="16,1 244,1 259,22 259,42 244,63 16,63 1,42 1,22"
        fill="none"
        stroke="var(--crystal-rim-strong, rgba(242, 252, 255, 0.72))"
        strokeOpacity="0.62"
        strokeWidth="1.0"
        vectorEffect="non-scaling-stroke"
      />

      {/* Crisp 4-point optical specular star glint on top-left & right chamfer */}
      <path d="M22 4 L23.4 9.6 L29 11 L23.4 12.4 L22 18 L20.6 12.4 L15 11 L20.6 9.6 Z" fill="#ffffff" fillOpacity="0.86" />
      <circle cx="240" cy="32" r="3" fill="var(--crystal-glint, #ffffff)" fillOpacity="0.45" />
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
