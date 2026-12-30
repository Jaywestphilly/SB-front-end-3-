# Stock Bloc Crystal Design System

> **Status:** LOCKED — Dec 30, 2026 by Jay.  
> **Rule:** Read this document before making any visual, layout, theme, or component styling change in the Stock Bloc repository.

---

## 1. Reference Surface & Source of Truth

The canonical visual reference for every UI surface in Stock Bloc is the **Watchlist cracked dark-obsidian crystal card**:

- **Phone (`<420px`) reference frame:** `/public/assets/crystal/card-single.webp` (single connected emerald-cut smoked-obsidian slab forged from `card-mobile.webp` with the split gap closed).
- **Desktop (`>=420px`) reference frame:** `/public/assets/crystal/card-wide.webp` (3-zone thick-fractured smoked-obsidian crystal slab).
- **Shared bar & gem frames:** `/public/assets/crystal/bar-base.webp` (slabs/bars/chips) and `/public/assets/crystal/gem-base.webp` (brilliant-cut floating gemstones).
- **Code source of truth:**
  - `src/components/ui/CrystalSlab.tsx` (`CrystalSlab`, `CrystalFacetsOverlay`, `CRYSTAL_FRAME_ASSETS`)
  - `src/styles/crystalTheme.css` (`.sb-crystal-card*`, `.sb-crystal-slab*`, `.sb-crystal-gem-pill`, `.sb-crystal-dock-*`, `.sb-command-space-bg`)
  - `src/components/ui/OpticalHudBackdrop.tsx` (recessed command-space depth backdrop)
  - `src/components/ui/LaserSparkline.tsx` (real-core laser sparkline)

---

## 2. Core Material & Geometry Rules

Every surface follows the locked Watchlist crystal material:

1. **Emerald-Cut Octagonal Slab:** Chamfered octagonal silhouette with crisp prism bevel edges and lifted multi-layer drop shadow (`filter: drop-shadow(...)`). No generic rounded pill bubbles or flat rectangular boxes.
2. **Dark Smoked Obsidian Interior:** Deep smoked mineral core (`#030a14`–`#071724`) behind all typography, numbers, and charts so foreground content stays razor-sharp with zero fog or washed-out glass.
3. **Thick Quartz Fracture Ridge & Cleavage Planes (One Connected Slab):** Photorealistic 3D quartz fracture shelves, corner crystal chunks, and stepped internal cleavage planes live inside **one continuous connected slab**—never a split two-slab gap and **never invented thin geometric SVG fracture lines**.
4. **Prism Bevel Edge & Lifted Shadow:** Bright prismatic bevel highlights along outer cuts and a grounded lifted shadow separating every crystal slab clearly in front of the recessed command-space backdrop.
5. **Typography & Contrast:** Pure readable white text (`#ffffff`) with crisp dark micro-shadow on crystal surfaces, `Orbitron` / `Oxanium` display headers, and `JetBrains Mono` (`tabular-nums`) for prices, percentages, volumes, and scores.
6. **Laser Sparkline Hierarchy:** In `LaserSparkline.tsx`, the exact real price core (`laser-sparkline-real-core`) and real beam (`laser-sparkline-real-beam`) are strictly brightest and widest; decorative refraction filaments are strictly dimmer and thinner (`aria-hidden`, `data-decorative="true"`).
7. **Pointed Lozenge Micro-Badges:** In-card score and delta badges (`SB` score, `1D %`) use sleek `22px` pointed diamond-lozenge gems (`.sb-crystal-gem-pill`) clipped cleanly on both ends.

---

## 3. Strict Gemstone Palette

Only the following crystal tones are permitted:

| Role / Tone | Token | Usage |
| --- | --- | --- |
| **Clear Diamond** | `diamond` | Neutral slabs, More gem, secondary buttons, metadata rows |
| **Ice Cyan** | `cyan` | Primary brand highlights, Arena gem, live accents |
| **Glacial Teal** | `teal` | My Bloc, secondary navigation, telemetry highlights |
| **Emerald** | `emerald` | Markets gem, positive 1D gains, signed-in account chip, export |
| **Sapphire** | `sapphire` | Copilot, Developers / Devs gem, Menu jewel, data status |
| **Amethyst Rim ONLY** | `amethyst-edge` | **Shop ONLY** — dark smoked diamond core with luminous amethyst outer rim (zero solid purple fill) |
| **True Negative Red** | Rose / Red (`#f43f5e`) | **Strictly negative price deltas, bearish sparklines, and genuine low/negative alerts ONLY** |

**Prohibited:** No pink, solid purple, orange, or amber blocks/fills/badges anywhere in the UI (including no amber SB badges, no solid purple Shop/Copilot fills, and no orange More/My Bloc blocks).

---

## 4. Chrome, Navigation, Viewport & Depth Rules

1. **Compact Header:** Single-row `40px` equal-height crystal controls (`--sb-x-header: 40px`), fully visible unclipped `STOCK BLOC.` emblem, compact SEC data status slab, translucent frosted command-space gradient (no solid black bar), and desktop top navigation row removed (navigation lives in the bottom crystal dock and menu drawer).
2. **Transparent Floating Dock:** Transparent dock tray (`background: transparent`, zero black bars, zero dark square boxes behind gems) over a subtle curved crystal plinth. Five equal chunky brilliant-cut dock gems floating above the bottom safe area (`bottom: max(0.75rem, env(safe-area-inset-bottom, 0.75rem))`).
3. **Full-Viewport Safe-Area Fit & Bottom Scroll Clearance:**
   - The deep navy-teal command-space background extends edge-to-edge into both top (`env(safe-area-inset-top)`) and bottom (`env(safe-area-inset-bottom)`) safe areas with zero empty black space above the header or below the dock.
   - Page containers and lists reserve generous bottom padding so the final card and footer clear the floating dock completely when scrolled to the bottom on both phone (`390x844`) and desktop (`1440x900`), with `0px` horizontal overflow.
4. **Recessed Command-Space Depth Layer:**
   - Deep navy-teal base (`#030a14`–`#051322`) sits noticeably farther back behind foreground crystal slabs.
   - Distant optical calibration rings and left/right vertical depth tick rails are smaller and dimmer (`OpticalHudBackdrop.tsx`, pure SVG geometry, zero fake telemetry labels or `<feGaussianBlur>`).
   - Soft diffused cyan/teal/emerald caustic glows sit softly behind foreground cards (never washing out card text) framed by a subtle outer vignette.
   - Gentle multi-plane parallax responds to **desktop fine pointer only**, and is strictly disabled on phone/touch coarse pointers (`(pointer: coarse)`) and when `prefers-reduced-motion: reduce` is active.
5. **Day Mode:** `html.day-mode` renders a calm bright glacial canvas while double-inverting crystal slabs, cards, sheets, menus, header, and dock back to crisp dark crystal with readable white text.
6. **Reduced Motion:** All transitions, glow sweeps, and parallax transforms respect `@media (prefers-reduced-motion: reduce)`.

---

## 5. Rollout Scope & Legacy Replacement Policy

Apply this locked crystal material uniformly across **all** surfaces:

- **Primitives:** bubbles, boxes, buttons, chips, badges, cards, panels, modals, sheets, and menus.
- **Product surfaces:** Watchlist, Home, Menu Drawer, Bottom Dock & Sheets, **The Arena**, **YouTube**, **My Bloc**, **Ticker Dossier**, **Education**, **Labs**, **Developers**, **Credit**, **Real Estate**, **Community**, **Benchmark**, **Books & Store**, **About**, and **`/build`**.
- **Legacy elements:** Old rounded pills (`rounded-full` bubbles), flat dark boxes, translucent washed-out glass cards, and unframed rectangular containers are **legacy** and must be migrated to emerald-cut crystal slabs (`CrystalSlab` / `.sb-crystal-slab` / `.sb-crystal-cut` / `.sb-crystal-gem-pill`) whenever touched.
- **Do not alter locked Watchlist card material, sizing, compact header, or dock gems** unless explicitly approved by Jay.
