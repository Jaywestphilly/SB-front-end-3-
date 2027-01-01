import React from "react";

/**
 * Lightweight bespoke pure-SVG 3D faceted crystal emblems for The Arena (/the-arena).
 * Strict gemstone palette: clear diamond, ice cyan, teal, emerald, sapphire;
 * crimson/ruby strictly for YOLO / SELL / negative signals; ZERO pink/purple/orange/amber.
 */

export const ArenaDiamondHexEmblem: React.FC<{ className?: string }> = ({
  className = "w-10 h-10",
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <defs>
      <linearGradient id="sbHexRim" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#e0f9ff" />
        <stop offset="48%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#00f5d4" />
      </linearGradient>
      <linearGradient id="sbHexCore" x1="24" y1="4" x2="24" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0c2d4d" />
        <stop offset="55%" stopColor="#05172c" />
        <stop offset="100%" stopColor="#030c1a" />
      </linearGradient>
      <linearGradient id="sbGemTop" x1="14" y1="13" x2="34" y2="23" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#f0faff" />
        <stop offset="55%" stopColor="#7dd3fc" />
        <stop offset="100%" stopColor="#0ea5e9" />
      </linearGradient>
      <linearGradient id="sbGemBody" x1="24" y1="20" x2="24" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="55%" stopColor="#0284c7" />
        <stop offset="100%" stopColor="#082f49" />
      </linearGradient>
    </defs>
    {/* Outer beveled hex crystal shell */}
    <polygon
      points="24,2.5 43,13.5 43,34.5 24,45.5 5,34.5 5,13.5"
      fill="url(#sbHexCore)"
      stroke="url(#sbHexRim)"
      strokeWidth="2.4"
    />
    <polygon
      points="24,6 39.5,15 39.5,33 24,42 8.5,33 8.5,15"
      fill="none"
      stroke="rgba(186,230,253,0.45)"
      strokeWidth="1"
    />
    {/* Faceted 3D sapphire/diamond centerpiece */}
    <polygon points="16.5,15 31.5,15 36.5,21.5 24,35.5 11.5,21.5" fill="url(#sbGemBody)" stroke="#bae6fd" strokeWidth="1.15" />
    <polygon points="16.5,15 31.5,15 28.5,21.5 19.5,21.5" fill="url(#sbGemTop)" />
    <polygon points="16.5,15 19.5,21.5 11.5,21.5" fill="#e0f2fe" fillOpacity="0.88" />
    <polygon points="31.5,15 36.5,21.5 28.5,21.5" fill="#7dd3fc" fillOpacity="0.72" />
    <polygon points="19.5,21.5 28.5,21.5 24,35.5" fill="#38bdf8" fillOpacity="0.75" />
    <line x1="11.5" y1="21.5" x2="36.5" y2="21.5" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="0.9" />
  </svg>
);

export const ArenaShieldEmblem: React.FC<{ className?: string }> = ({
  className = "w-11 h-11 sm:w-12 sm:h-12",
}) => (
  <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
    <defs>
      <radialGradient id="sbSafeGlow" cx="50%" cy="46%" r="50%">
        <stop offset="0%" stopColor="#5efce8" stopOpacity="0.45" />
        <stop offset="62%" stopColor="#10b981" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="sbShieldRim" x1="12" y1="6" x2="52" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ecfdf5" />
        <stop offset="45%" stopColor="#5efce8" />
        <stop offset="100%" stopColor="#059669" />
      </linearGradient>
      <linearGradient id="sbShieldL" x1="14" y1="10" x2="32" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#a7f3d0" />
        <stop offset="42%" stopColor="#10b981" />
        <stop offset="100%" stopColor="#064e3b" />
      </linearGradient>
      <linearGradient id="sbShieldR" x1="50" y1="12" x2="32" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#34d399" />
        <stop offset="55%" stopColor="#059669" />
        <stop offset="100%" stopColor="#022c22" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="29" fill="url(#sbSafeGlow)" />
    {/* Subtle emerald energy wing wisps flanking shield */}
    <path d="M11 35 C7 29 9 21 15 17 C12 24 12 31 16 38 Z" fill="#34d399" fillOpacity="0.52" />
    <path d="M53 35 C57 29 55 21 49 17 C52 24 52 31 48 38 Z" fill="#00f5d4" fillOpacity="0.45" />
    {/* Faceted 3D emerald shield body */}
    <path
      d="M32 7 L51 14 V30 C51 44.5 42.5 53 32 57.5 C21.5 53 13 44.5 13 30 V14 Z"
      fill="url(#sbShieldR)"
      stroke="url(#sbShieldRim)"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    {/* Left bright crystal cleavage half */}
    <path
      d="M32 9.5 L15.5 15.6 V30 C15.5 42.6 22.8 50.2 32 54.4 Z"
      fill="url(#sbShieldL)"
    />
    {/* Inner diamond facet reflections */}
    <polygon points="32,12 46,17.5 32,33" fill="#6ee7b7" fillOpacity="0.34" />
    <polygon points="32,12 18,17.5 32,27" fill="#ecfdf5" fillOpacity="0.42" />
    <polygon points="32,33 44,31 32,52" fill="#047857" fillOpacity="0.45" />
    <line x1="32" y1="9" x2="32" y2="55" stroke="#d1fae5" strokeOpacity="0.72" strokeWidth="1.2" />
  </svg>
);

export const ArenaScalesEmblem: React.FC<{ className?: string }> = ({
  className = "w-11 h-11 sm:w-12 sm:h-12",
}) => (
  <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
    <defs>
      <radialGradient id="sbBalGlow" cx="50%" cy="46%" r="50%">
        <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.42" />
        <stop offset="65%" stopColor="#0ea5e9" stopOpacity="0.14" />
        <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="sbScaleMetal" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#f0f9ff" />
        <stop offset="48%" stopColor="#7dd3fc" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="29" fill="url(#sbBalGlow)" />
    {/* Center pillar & base */}
    <path d="M32 10 V51" stroke="url(#sbScaleMetal)" strokeWidth="3.2" strokeLinecap="round" />
    <circle cx="32" cy="11" r="3.4" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.4" />
    <path d="M21 53 C23 48.5 41 48.5 43 53 Z" fill="url(#sbScaleMetal)" stroke="#e0f2fe" strokeWidth="1.1" />
    {/* Balance cross-beam */}
    <path d="M12 20 Q32 15 52 20" stroke="url(#sbScaleMetal)" strokeWidth="3" strokeLinecap="round" fill="none" />
    <circle cx="13" cy="20" r="2.2" fill="#e0f2fe" />
    <circle cx="51" cy="20" r="2.2" fill="#e0f2fe" />
    {/* Left chains & dish */}
    <line x1="13" y1="22" x2="8.5" y2="37" stroke="#bae6fd" strokeWidth="1.35" strokeOpacity="0.9" />
    <line x1="13" y1="22" x2="21.5" y2="37" stroke="#bae6fd" strokeWidth="1.35" strokeOpacity="0.9" />
    <path d="M7.5 37 H22.5 C21.5 42.2 18.2 44.5 15 44.5 C11.8 44.5 8.5 42.2 7.5 37 Z" fill="url(#sbScaleMetal)" stroke="#f0f9ff" strokeWidth="1.1" />
    {/* Right chains & dish */}
    <line x1="51" y1="22" x2="42.5" y2="37" stroke="#bae6fd" strokeWidth="1.35" strokeOpacity="0.9" />
    <line x1="51" y1="22" x2="55.5" y2="37" stroke="#bae6fd" strokeWidth="1.35" strokeOpacity="0.9" />
    <path d="M41.5 37 H56.5 C55.5 42.2 52.2 44.5 49 44.5 C45.8 44.5 42.5 42.2 41.5 37 Z" fill="url(#sbScaleMetal)" stroke="#f0f9ff" strokeWidth="1.1" />
  </svg>
);

export const ArenaRocketEmblem: React.FC<{ className?: string }> = ({
  className = "w-11 h-11 sm:w-12 sm:h-12",
}) => (
  <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
    <defs>
      <radialGradient id="sbYoloGlow" cx="48%" cy="52%" r="50%">
        <stop offset="0%" stopColor="#fb7185" stopOpacity="0.52" />
        <stop offset="60%" stopColor="#e11d48" stopOpacity="0.20" />
        <stop offset="100%" stopColor="#e11d48" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="sbRocketHull" x1="20" y1="12" x2="52" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="52%" stopColor="#dbeafe" />
        <stop offset="100%" stopColor="#94a3b8" />
      </linearGradient>
      <linearGradient id="sbRocketCrimson" x1="16" y1="36" x2="48" y2="14" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#be123c" />
        <stop offset="52%" stopColor="#f43f5e" />
        <stop offset="100%" stopColor="#fda4af" />
      </linearGradient>
      {/* Pure ruby/crimson + white-hot flame core — ZERO orange/amber */}
      <linearGradient id="sbRocketFlame" x1="24" y1="40" x2="10" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="40%" stopColor="#fda4af" />
        <stop offset="100%" stopColor="#e11d48" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="29" fill="url(#sbYoloGlow)" />
    {/* Ruby flame plumes (strictly red/white-hot, zero amber/orange) */}
    <path d="M22 41 C13 43 9 50 8 56 C15 55 21 51 24 43 Z" fill="url(#sbRocketFlame)" />
    <path d="M20 36 C12 37 10 42 10 46 C14 44 17 42 20 39 Z" fill="#f43f5e" fillOpacity="0.82" />
    <path d="M28 44 C26 50 22 54 18 55 C22 52 24 48 25 44 Z" fill="#fb7185" fillOpacity="0.82" />
    {/* Fins */}
    <path d="M26 24 L15 26 L21 34 Z" fill="url(#sbRocketCrimson)" stroke="#fecdd3" strokeWidth="1" />
    <path d="M40 38 L38 49 L30 43 Z" fill="url(#sbRocketCrimson)" stroke="#fecdd3" strokeWidth="1" />
    {/* Rocket fuselage */}
    <path
      d="M52 12 C42 12 32 17 24 27 L20 35 L29 44 L37 40 C47 32 52 22 52 12 Z"
      fill="url(#sbRocketHull)"
      stroke="#ffffff"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    {/* Nosecone crimson tip */}
    <path d="M52 12 C47.5 12.2 43.2 13.6 39.5 15.8 L48.2 24.5 C50.4 20.8 51.8 16.5 52 12 Z" fill="url(#sbRocketCrimson)" />
    {/* Sapphire crystal porthole */}
    <circle cx="37" cy="27" r="4.6" fill="#0369a1" stroke="#e0f2fe" strokeWidth="1.8" />
    <circle cx="35.8" cy="25.6" r="1.4" fill="#ffffff" />
  </svg>
);

export const ArenaGaugeEmblem: React.FC<{ className?: string }> = ({
  className = "w-9 h-9 sm:w-10 sm:h-10",
}) => (
  <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
    <defs>
      <linearGradient id="sbGaugeArc" x1="8" y1="28" x2="40" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#00f5d4" />
        <stop offset="52%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#f43f5e" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="20" fill="#041528" stroke="rgba(125,211,252,0.45)" strokeWidth="1.6" />
    <path
      d="M11 31 A 15 15 0 1 1 37 31"
      stroke="rgba(148,197,232,0.18)"
      strokeWidth="4.2"
      strokeLinecap="round"
    />
    <path
      d="M11 31 A 15 15 0 1 1 37 31"
      stroke="url(#sbGaugeArc)"
      strokeWidth="3.6"
      strokeLinecap="round"
    />
    {/* Crisp needle */}
    <line x1="24" y1="26" x2="32.5" y2="16.5" stroke="#e0f9ff" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="24" cy="26" r="3.2" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.2" />
  </svg>
);

export const ArenaUpTrendIcon: React.FC<{ className?: string }> = ({
  className = "w-7 h-5 sm:w-8 sm:h-6",
}) => (
  <svg viewBox="0 0 36 22" fill="none" aria-hidden="true" className={className}>
    <path
      d="M3 18 L12 10 L18.5 14 L32 4"
      stroke="currentColor"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M23.5 3.5 H32.5 V12.5"
      stroke="currentColor"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const ArenaDownTrendIcon: React.FC<{ className?: string }> = ({
  className = "w-7 h-5 sm:w-8 sm:h-6",
}) => (
  <svg viewBox="0 0 36 22" fill="none" aria-hidden="true" className={className}>
    <path
      d="M3 4 L12 12 L18.5 8 L32 18"
      stroke="currentColor"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M23.5 18.5 H32.5 V9.5"
      stroke="currentColor"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
