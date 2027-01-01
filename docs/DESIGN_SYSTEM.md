# Stock Bloc Crystal Design System

> **Status:** LOCKED — Dec 30, 2026 by Jay (updated with Crystal Hologram Mockup Target Rules).  
> **Rule:** Read this document before making any visual, layout, theme, or component styling change in the Stock Bloc repository.

---

## 1. Reference Surface & Source of Truth

The canonical visual reference for every UI surface in Stock Bloc is the **Watchlist cracked dark-obsidian crystal card**:

- **Phone (`<640px`, covering `390x844`, `412x915`, `430x932`, `440x956`) reference frame:** `/public/assets/crystal/card-single.webp` (single connected emerald-cut smoked-obsidian slab with thick quartz fracture ridge and cleavage planes inside one continuous frame).
- **Tablet & Desktop (`>=640px`, including `1440x900`) reference frame:** `/public/assets/crystal/card-wide.webp` (3-zone thick-fractured smoked-obsidian crystal slab).
- **Shared bar & gem frames:** `/public/assets/crystal/bar-base.webp` (slabs/bars/chips) and `/public/assets/crystal/gem-base.webp` (brilliant-cut floating gemstones).
- **Code source of truth:**
  - `src/components/ui/CrystalSlab.tsx` (`CrystalSlab`, `CrystalFacetsOverlay`, `CRYSTAL_FRAME_ASSETS`)
  - `src/styles/crystalTheme.css` (`.sb-crystal-card*`, `.sb-crystal-slab*`, `.sb-crystal-gem-pill`, `.sb-crystal-dock-*`, `.sb-command-space-bg`)
  - `src/components/ui/OpticalHudBackdrop.tsx` (recessed command-space depth backdrop)
  - `src/components/ui/LaserSparkline.tsx` (real-core laser sparkline)
  - `src/components/Header.tsx` (transparent floating crystal gem header)
  - `src/components/BottomNav.tsx` (transparent floating 5-gem dock over hologram projector base)

---

## 2. Optical Illusion Depth & Material Geometry Rules

Every surface follows the locked Watchlist crystal material and future mockup depth architecture:

1. **Optical Illusion Depth & Spatial Layers:**
   - **Foreground slabs:** Watchlist cards and primary interactive slabs sit clearly in the foreground with subtle perspective-stacked slab depth (`perspective` + subtle resting elevation tilt + multi-layer lifted shadow separating stacked cards cleanly; strictly flattened under `prefers-reduced-motion: reduce`).
   - **Floating dock & hologram projector:** Five equal brilliant-cut dock gems float above a subtle circular holographic projector ring/base SVG with faint upward cyan/teal light beams (`aria-hidden`, `pointer-events-none`, zero fake text).
   - **Recessed background:** Deep navy-teal command space sits noticeably farther back behind slabs, with smaller/dimmer distant concentric rings, vertical edge depth tick rails, soft diffused caustics behind cards, and a subtle outer vignette.
2. **Emerald-Cut Octagonal Slab:** Chamfered octagonal silhouette with crisp prism bevel edges and lifted multi-layer drop shadow (`filter: drop-shadow(...)`). No generic rounded pill bubbles or flat rectangular boxes.
3. **Dark Smoked Obsidian Interior:** Deep smoked mineral core (`#030a14`–`#071724`) behind all typography, numbers, and charts so foreground content stays razor-sharp with zero fog or washed-out glass.
4. **Thick Quartz Fracture Ridge & Cleavage Planes (One Connected Slab):** Photorealistic 3D quartz fracture shelves, corner crystal chunks, and stepped internal cleavage planes live inside **one continuous connected slab**—never a split two-slab gap and **never invented thin geometric SVG fracture lines**.
5. **Prism Bevel Edge & Specular Ridge:** Bright prismatic bevel highlights along outer cuts, crisp white top specular ridge, and grounded lifted shadow separating every crystal slab from the command-space backdrop.
6. **Typography & Contrast:** Pure readable white text (`#ffffff`) with crisp dark micro-shadow on crystal surfaces, `Orbitron` / `Oxanium` display headers, `JetBrains Mono` (`tabular-nums`) for prices, percentages, volumes, and scores, and luminous ice-cyan volume telemetry (`VOL`).
7. **Laser Sparkline Hierarchy:** In `LaserSparkline.tsx`, the exact real price curve is the brightest white-hot core (`laser-sparkline-real-core`) + coherent beam (`laser-sparkline-real-beam`) terminating in a glowing photonic end orb (`laser-sparkline-end-orb`). Positive curves glow cyan/teal/emerald; negative curves glow true red (`#f43f5e`); `$GLD` may carry restrained gold identity highlights only when positive. Decorative refraction filaments (`aria-hidden="true"`, `data-decorative="true"`) are never data and are strictly dimmer and thinner than the real beam/core.
8. **Pointed Lozenge Micro-Badges:** In-card score and delta badges (`SB` score, `1D %`) use sleek `22px` pointed diamond-lozenge gems (`.sb-crystal-gem-pill`) clipped cleanly on both ends.

---

## 3. Strict Gemstone Palette

Only the following crystal tones are permitted:

| Role / Tone | Token | Usage |
| --- | --- | --- |
| **Clear Diamond** | `diamond` | Neutral slabs, More gem, secondary buttons, metadata rows |
| **Ice Cyan** | `cyan` | Primary brand highlights, Arena gem, **Simulation badge (`90s SIM`)**, live accents, volume telemetry |
| **Glacial Teal** | `teal` | My Bloc, secondary navigation, neutral SB badges, telemetry highlights |
| **Emerald** | `emerald` | Markets gem, positive 1D gains, signed-in account chip, bullish SB badges, export |
| **Sapphire** | `sapphire` | Copilot, Developers / Devs gem, Menu jewel, data status pill |
| **Amethyst Rim ONLY** | `amethyst-edge` | **Shop ONLY** — dark smoked diamond core with luminous amethyst outer rim (zero solid purple block) |
| **True Negative Red** | Rose / Red (`#f43f5e`) | **Strictly negative market signal ONLY** (negative 1D%, bearish sparklines, genuine bearish alerts) |
| **Gold Identity ONLY** | Gold (`#facc15` / `#eab308`) | **Strictly `SB` brand logo and `$GLD` identity ONLY** (restrained prism highlight; never amber fills or blocks elsewhere) |

**Prohibited:** No pink, solid purple, orange, or amber blocks/fills/badges anywhere in the UI (including no amber SB badges, no solid purple Shop/Copilot fills, and no orange More/My Bloc blocks).

---

## 4. Chrome, Navigation, Viewport & Depth Rules

1. **Solid Seamless Header & One-Screen Arena Header:**
   - Single-row `40px` (`--sb-x-header: 40px`) equal-height crystal controls on general routes: unclipped `STOCK BLOC.` emblem, Search jewel, Account/Sign In crystal chip, and Menu jewel (plus Copilot & My Bloc on desktop; desktop `TERMINAL` front-door gem removed).
   - Solid `#041120` header matching `html`/`body` background so iOS Safari top chrome blends seamlessly.
   - Compact truthful data-status slab (`SEC data updated` / `SEC data delayed` / `News feed delayed`) sits directly underneath row 1 on phone or inline on desktop.
   - On `/the-arena`, the Arena renders its own dedicated `56px` single-row rank header (diamond hex + rank + equity + trophy + compact `Sign In` when signed out + Search & Menu hex gems) without stacking the global header above it.
2. **Transparent Floating Dock & Hologram Projector Base:**
   - Transparent dock tray (`background: transparent`, zero black bars, zero dark square boxes behind gems).
   - Five equal chunky brilliant-cut dock gems (`ARENA`, `BUILD`, `SHOP` sapphire-rim, `DEVS`, `MORE` — with `MARKETS` / Watchlist demoted inside the `MORE` sheet) float cleanly above a subtle pure-SVG **hologram projector ring/base** with faint upward cyan/teal light beams (`aria-hidden`, `pointer-events-none`, zero fake text).
   - Crisp readable white labels, aligned `>= 44px` tap targets, positioned above the bottom safe area (`bottom: max(0.75rem, env(safe-area-inset-bottom, 0.75rem))`).
3. **Full-Viewport Safe-Area Fit & Large Phone Targets:**
   - Verified across **`390x844`**, **`412x915`**, **`430x932`**, **`440x956`**, **`1366x768`**, and **`1920x1080`**.
   - Deep navy-teal command-space background fills top (`env(safe-area-inset-top)`) and bottom (`env(safe-area-inset-bottom)`) safe areas (`viewport-fit=cover`, `theme-color="#041120"`, `100dvh`) with zero black bars.
   - `0px` horizontal overflow on every viewport, consistent card horizontal margins across all portrait phone sizes, and generous bottom padding so the final card and footer clear the floating dock completely when scrolled to the bottom.
4. **Recessed Command-Space Depth Layer:**
   - Deep navy-teal base (`#030a14`–`#051322`) sits farther back behind foreground crystal slabs.
   - Distant optical calibration rings, edge vertical depth tick rails, soft diffused cyan/teal/emerald caustics, and outer vignette (`OpticalHudBackdrop.tsx`, pure SVG geometry, `aria-hidden="true"`, `pointer-events-none`, zero `<feGaussianBlur>`).
   - **Zero fake sensor labels** (no `+40cm`, `+25cm`, `+10cm`, `63.4%`, head-tracking, or synthetic telemetry copy).
   - Gentle multi-plane parallax responds to **desktop fine pointer only**, and is strictly disabled on phone/touch coarse pointers (`(pointer: coarse)`) and when `prefers-reduced-motion: reduce` is active.
5. **Dark Crystal Only (Day Mode Removed):** Stock Bloc renders exclusively in dark smoked-obsidian crystal (`#041120` command space). Day Mode toggles, `html.day-mode` inversion CSS, and stored light-mode preferences (`sb_theme_pref` / `stockbloc_day_mode`) have been permanently removed and cleared on startup.
6. **Reduced Motion:** All transitions, perspective tilts, glow sweeps, and parallax transforms respect `@media (prefers-reduced-motion: reduce)`.

---

## 5. Rollout Scope & Legacy Replacement Policy

Apply this locked crystal material and depth system uniformly across **all** surfaces:

- **Primitives:** bubbles, boxes, buttons, chips, badges, cards, panels, modals, sheets, and menus.
- **Product surfaces:** Watchlist, Home, Menu Drawer, Bottom Dock & Sheets, **The Arena**, **YouTube**, **My Bloc**, **Ticker Dossier**, **Education**, **Labs**, **Developers**, **Credit**, **Real Estate**, **Community**, **Benchmark**, **Books & Store**, **About**, and **`/build`**.
- **Legacy elements:** Old rounded pills (`rounded-full` bubbles), flat dark boxes, translucent washed-out glass cards, and unframed rectangular containers are **legacy** and must be migrated to emerald-cut crystal slabs (`CrystalSlab` / `.sb-crystal-slab` / `.sb-crystal-cut` / `.sb-crystal-gem-pill`) whenever touched.
- **Do not alter locked Watchlist card material, sizing, compact floating header, or hologram dock gems** unless explicitly approved by Jay.
