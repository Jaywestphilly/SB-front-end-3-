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
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");

  if (variant === "card") {
    const mPlaneCyan = `sb-m-pc-${uid}`;
    const mPlaneEmerald = `sb-m-pe-${uid}`;
    const mPlaneSapphire = `sb-m-ps-${uid}`;
    const mPlaneTeal = `sb-m-pt-${uid}`;
    const mCrackCyan = `sb-m-cc-${uid}`;
    const mCrackEmerald = `sb-m-ce-${uid}`;
    const wPlaneCyan = `sb-w-pc-${uid}`;
    const wPlaneEmerald = `sb-w-pe-${uid}`;
    const wPlaneSapphire = `sb-w-ps-${uid}`;
    const wCrackA = `sb-w-ca-${uid}`;
    const wCrackB = `sb-w-cb-${uid}`;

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

        {/* Phone (<420px): Organic jagged internal quartz fractures & stepped cleavage planes inside ONE connected obsidian slab */}
        <svg
          aria-hidden="true"
          viewBox="0 0 780 420"
          preserveAspectRatio="none"
          data-testid="crystal-card-fracture-mobile"
          className="sb-crystal-card-fracture sb-crystal-card-fracture--mobile"
        >
          <defs>
            <linearGradient id={mPlaneCyan} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.24" />
              <stop offset="48%" stopColor="#0891b2" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#020b16" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={mPlaneEmerald} x1="100%" y1="0%" x2="18%" y2="100%">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.22" />
              <stop offset="46%" stopColor="#0f766e" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#020b16" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={mPlaneSapphire} x1="0%" y1="100%" x2="88%" y2="12%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.22" />
              <stop offset="45%" stopColor="#1d4ed8" stopOpacity="0.09" />
              <stop offset="100%" stopColor="#020b16" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={mPlaneTeal} x1="100%" y1="100%" x2="22%" y2="18%">
              <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.22" />
              <stop offset="50%" stopColor="#0d9488" stopOpacity="0.07" />
              <stop offset="100%" stopColor="#020b16" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={mCrackCyan} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ecfeff" stopOpacity="0.78" />
              <stop offset="32%" stopColor="#00f5d4" stopOpacity="0.54" />
              <stop offset="68%" stopColor="#38bdf8" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.52" />
            </linearGradient>
            <linearGradient id={mCrackEmerald} x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#d1fae5" stopOpacity="0.72" />
              <stop offset="38%" stopColor="#34d399" stopOpacity="0.48" />
              <stop offset="72%" stopColor="#2dd4bf" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.56" />
            </linearGradient>
          </defs>

          {/* Stepped dark-obsidian internal crystal cleavage facets (keep center deep dark for text & sparkline) */}
          <polygon points="18,12 226,12 184,58 148,108 86,154 14,192 14,34" fill={`url(#${mPlaneCyan})`} />
          <polygon points="558,12 762,12 768,36 768,188 686,156 624,104 584,54" fill={`url(#${mPlaneEmerald})`} />
          <polygon points="14,228 82,258 138,314 196,368 238,408 32,408 14,386" fill={`url(#${mPlaneSapphire})`} />
          <polygon points="598,408 632,356 688,302 768,256 768,386 746,408" fill={`url(#${mPlaneTeal})`} />
          <polygon points="226,12 418,12 374,56 302,84 218,74 184,58" fill="rgba(56,189,248,0.08)" />
          <polygon points="348,408 424,358 518,342 598,408" fill="rgba(20,184,166,0.085)" />

          {/* Carved 3D shadow offset behind organic jagged quartz veins */}
          <g fill="none" stroke="rgba(1, 5, 12, 0.85)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="228,14 202,42 186,60 156,92 150,110 112,134 88,156 46,174 16,194" />
            <polyline points="560,14 574,38 586,56 614,82 626,106 664,132 688,158 732,174 766,190" />
            <polyline points="16,230 52,244 84,260 116,292 140,316 174,348 198,370 240,406" />
            <polyline points="766,258 724,282 690,304 658,334 634,358 616,386 600,406" />
            <polyline points="186,60 220,76 266,72 304,86 346,72 376,58 418,14" />
            <polyline points="140,316 196,334 252,326 306,352 350,406" />
            <polyline points="634,358 566,348 520,344 468,354 426,360 350,406" />
            <polyline points="304,86 342,118 398,108 456,126 518,104 586,56" opacity="0.58" />
          </g>

          {/* Subtle chromatic crystal refraction halo catching cyan, teal, emerald & sapphire */}
          <g fill="none" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.28">
            <polyline points="226,12 200,40 184,58 154,90 148,108 110,132 86,154 44,172 14,192" stroke="#00f5d4" />
            <polyline points="558,12 572,36 584,54 612,80 624,104 662,130 686,156 730,172 768,188" stroke="#34d399" />
            <polyline points="14,228 50,242 82,258 114,290 138,314 172,346 196,368 238,408" stroke="#38bdf8" />
            <polyline points="768,256 722,280 688,302 656,332 632,356 614,384 598,408" stroke="#2dd4bf" />
            <polyline points="184,58 218,74 264,70 302,84 344,70 374,56 418,12" stroke="#60a5fa" />
            <polyline points="632,356 564,346 518,342 466,352 424,358 348,408" stroke="#00f5d4" />
          </g>

          {/* Crisp specular quartz crack hairlines */}
          <g fill="none" strokeWidth="1.05" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="226,12 200,40 184,58 154,90 148,108 110,132 86,154 44,172 14,192" stroke={`url(#${mCrackCyan})`} />
            <polyline points="558,12 572,36 584,54 612,80 624,104 662,130 686,156 730,172 768,188" stroke={`url(#${mCrackEmerald})`} />
            <polyline points="14,228 50,242 82,258 114,290 138,314 172,346 196,368 238,408" stroke={`url(#${mCrackCyan})`} />
            <polyline points="768,256 722,280 688,302 656,332 632,356 614,384 598,408" stroke={`url(#${mCrackEmerald})`} />
            <polyline points="184,58 218,74 264,70 302,84 344,70 374,56 418,12" stroke="rgba(165, 243, 252, 0.56)" />
            <polyline points="138,314 194,332 250,324 304,350 348,408" stroke="rgba(110, 231, 183, 0.46)" />
            <polyline points="632,356 564,346 518,342 466,352 424,358 348,408" stroke="rgba(125, 211, 252, 0.5)" />
            <polyline points="302,84 340,116 396,106 454,124 516,102 584,54" stroke="rgba(165, 243, 252, 0.3)" />
          </g>

          {/* Fine branching crystal micro-fractures & glints near facets */}
          <g fill="none" strokeWidth="0.68" strokeLinecap="round" strokeLinejoin="round" opacity="0.52">
            <polyline points="148,108 116,74 96,52 68,24" stroke="#cffafe" />
            <polyline points="148,108 182,146 218,158 242,182" stroke="#38bdf8" opacity="0.55" />
            <polyline points="624,104 662,72 694,54 736,24" stroke="#a7f3d0" />
            <polyline points="624,104 584,142 548,156 522,186" stroke="#2dd4bf" opacity="0.52" />
            <polyline points="138,314 96,336 66,364 40,392" stroke="#99f6e4" />
            <polyline points="688,302 714,338 746,374" stroke="#67e8f9" />
            <polyline points="304,350 326,318 362,310" stroke="#60a5fa" opacity="0.45" />
            <polyline points="518,342 496,312 464,302" stroke="#34d399" opacity="0.45" />
          </g>
        </svg>

        {/* Desktop (>=420px): Matching organic jagged internal crystal fractures across all 3 connected crystal zones */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 220"
          preserveAspectRatio="none"
          data-testid="crystal-card-fracture-wide"
          className="sb-crystal-card-fracture sb-crystal-card-fracture--wide"
        >
          <defs>
            <linearGradient id={wPlaneCyan} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.22" />
              <stop offset="50%" stopColor="#0891b2" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#020b16" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={wPlaneEmerald} x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.2" />
              <stop offset="52%" stopColor="#0f766e" stopOpacity="0.07" />
              <stop offset="100%" stopColor="#020b16" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={wPlaneSapphire} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.19" />
              <stop offset="50%" stopColor="#1d4ed8" stopOpacity="0.07" />
              <stop offset="100%" stopColor="#020b16" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={wCrackA} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ecfeff" stopOpacity="0.72" />
              <stop offset="36%" stopColor="#00f5d4" stopOpacity="0.5" />
              <stop offset="72%" stopColor="#38bdf8" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#34d399" stopOpacity="0.52" />
            </linearGradient>
            <linearGradient id={wCrackB} x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#d1fae5" stopOpacity="0.68" />
              <stop offset="45%" stopColor="#2dd4bf" stopOpacity="0.46" />
              <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.48" />
            </linearGradient>
          </defs>

          {/* Left Zone (Ticker), Center Zone (Sparkline), Right Zone (Price) stepped cleavage planes */}
          <polygon points="18,8 206,8 172,56 124,104 64,132 14,154" fill={`url(#${wPlaneCyan})`} />
          <polygon points="124,104 202,126 306,88 326,144 276,210 22,210" fill={`url(#${wPlaneSapphire})`} />
          <polygon points="376,10 564,10 514,68 438,94 352,124" fill="rgba(56,189,248,0.065)" />
          <polygon points="642,10 834,12 802,94 764,154 686,210 612,158" fill={`url(#${wPlaneEmerald})`} />
          <polygon points="884,10 1178,10 1188,124 1114,92 1044,76 968,104 868,136" fill={`url(#${wPlaneCyan})`} />
          <polygon points="868,136 968,104 1044,76 1188,124 1174,212 832,212" fill={`url(#${wPlaneSapphire})`} />

          {/* Carved 3D shadow offset behind organic jagged quartz veins */}
          <g fill="none" stroke="rgba(1, 5, 12, 0.84)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="208,10 186,38 174,58 144,86 126,106 86,122 16,156" />
            <polyline points="126,106 168,118 204,128 258,108 308,90 324,146 278,208" />
            <polyline points="424,10 458,42 516,70 554,116 614,160 688,208" />
            <polyline points="566,10 538,44 516,70 468,86 440,96 354,126" />
            <polyline points="804,96 782,128 766,156 724,184 688,208" />
            <polyline points="966,10 994,46 1046,78 1116,94 1186,126" />
            <polyline points="1046,78 1002,94 970,106 914,122 868,138 928,210" />
          </g>

          {/* Soft chromatic refraction glow */}
          <g fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.26">
            <polyline points="206,8 184,36 172,56 142,84 124,104 84,120 14,154" stroke="#00f5d4" />
            <polyline points="124,104 166,116 202,126 256,106 306,88 322,144 276,210" stroke="#38bdf8" />
            <polyline points="422,8 456,40 514,68 552,114 612,158 686,210" stroke="#2dd4bf" />
            <polyline points="564,8 536,42 514,68 466,84 438,94 352,124" stroke="#34d399" />
            <polyline points="802,94 780,126 764,154 722,182 686,210" stroke="#60a5fa" />
            <polyline points="964,8 992,44 1044,76 1114,92 1188,124" stroke="#00f5d4" />
            <polyline points="1044,76 1000,92 968,104 912,120 866,136 926,212" stroke="#34d399" />
          </g>

          {/* Crisp specular quartz crack hairlines */}
          <g fill="none" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="206,8 184,36 172,56 142,84 124,104 84,120 14,154" stroke={`url(#${wCrackA})`} />
            <polyline points="124,104 166,116 202,126 256,106 306,88 322,144 276,210" stroke={`url(#${wCrackB})`} />
            <polyline points="422,8 456,40 514,68 552,114 612,158 686,210" stroke={`url(#${wCrackA})`} />
            <polyline points="564,8 536,42 514,68 466,84 438,94 352,124" stroke={`url(#${wCrackB})`} />
            <polyline points="802,94 780,126 764,154 722,182 686,210" stroke="rgba(165, 243, 252, 0.5)" />
            <polyline points="964,8 992,44 1044,76 1114,92 1188,124" stroke={`url(#${wCrackA})`} />
            <polyline points="1044,76 1000,92 968,104 912,120 866,136 926,212" stroke={`url(#${wCrackB})`} />
          </g>

          {/* Fine secondary crystal micro-splinters */}
          <g fill="none" strokeWidth="0.65" strokeLinecap="round" strokeLinejoin="round" opacity="0.48">
            <polyline points="124,104 92,66 64,42 42,22" stroke="#cffafe" />
            <polyline points="514,68 486,128 456,166 432,202" stroke="#6ee7b7" />
            <polyline points="764,154 736,104 758,62 796,24" stroke="#67e8f9" />
            <polyline points="1044,76 1094,48 1134,34 1164,20" stroke="#99f6e4" />
            <polyline points="1044,76 1068,136 1102,168 1138,202" stroke="#60a5fa" />
          </g>
        </svg>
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
