import React from "react";

interface OriginalGameArtProps {
  gameId: string;
  title: string;
  primaryColor?: string;
  secondaryColor?: string;
  surfaceColor?: string;
}

/**
 * 100% original procedural SVG emblem & card artwork pipeline for all 12 AdSGamOn Originals.
 * Zero third-party raster assets, zero unlicensed provider badges.
 */
export const OriginalGameArt: React.FC<OriginalGameArtProps> = ({
  gameId,
  title,
  primaryColor = "#FACC15",
  secondaryColor = "#1D4ED8",
  surfaceColor = "#0F172A",
}) => {
  const uid = `art_${gameId}`;

  const renderEmblem = () => {
    switch (gameId) {
      case "crazy_777":
        return (
          <g transform="translate(100,104)">
            <circle r="54" fill={secondaryColor} opacity="0.28" />
            <circle r="44" fill="#0B122A" stroke={primaryColor} strokeWidth="3.5" />
            <text
              x="0"
              y="14"
              textAnchor="middle"
              fill={primaryColor}
              fontSize="40"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
            >
              777
            </text>
            <polygon points="0,-54 5,-44 -5,-44" fill={primaryColor} />
          </g>
        );
      case "fortune_rabbit":
        return (
          <g transform="translate(100,108)">
            <ellipse cx="-16" cy="-40" rx="10" ry="26" transform="rotate(-12 -16 -40)" fill={primaryColor} />
            <ellipse cx="16" cy="-40" rx="10" ry="26" transform="rotate(12 16 -40)" fill={primaryColor} />
            <ellipse cx="-16" cy="-40" rx="4.5" ry="16" transform="rotate(-12 -16 -40)" fill="#DC2626" />
            <ellipse cx="16" cy="-40" rx="4.5" ry="16" transform="rotate(12 16 -40)" fill="#DC2626" />
            <circle cx="0" cy="-2" r="30" fill={primaryColor} stroke="#FEF08A" strokeWidth="2.5" />
            <circle cx="-11" cy="-8" r="4" fill="#1E1B4B" />
            <circle cx="11" cy="-8" r="4" fill="#1E1B4B" />
            <path d="M-7,8 Q0,16 7,8" stroke="#991B1B" strokeWidth="3" fill="none" strokeLinecap="round" />
            <rect x="-18" y="24" width="36" height="12" rx="6" fill="#DC2626" stroke={primaryColor} strokeWidth="2" />
          </g>
        );
      case "fortune_gems":
        return (
          <g transform="translate(100,104)">
            <polygon points="0,-52 40,-18 28,36 -28,36 -40,-18" fill={secondaryColor} stroke={primaryColor} strokeWidth="3" />
            <polygon points="0,-38 26,-10 0,24 -26,-10" fill={primaryColor} opacity="0.92" />
            <polygon points="0,-38 14,-10 0,0 -14,-10" fill="#E0F2FE" opacity="0.85" />
            <circle cx="0" cy="-54" r="5" fill="#FEF08A" />
          </g>
        );
      case "mahjong_ways":
        return (
          <g transform="translate(100,104)">
            <rect x="-42" y="-36" width="36" height="50" rx="6" fill="#065F46" stroke={primaryColor} strokeWidth="2.5" transform="rotate(-10 -24 -11)" />
            <rect x="-16" y="-44" width="44" height="58" rx="7" fill="#FEF3C7" stroke={primaryColor} strokeWidth="3" />
            <rect x="-8" y="-34" width="28" height="38" rx="4" fill="none" stroke="#059669" strokeWidth="2.5" />
            <circle cx="6" cy="-15" r="9" fill="#DC2626" />
            <circle cx="6" cy="-15" r="4" fill="#FACC15" />
          </g>
        );
      case "fortune_dragon":
        return (
          <g transform="translate(100,106)">
            <path d="M-42,26 Q-10,-48 38,-14 Q18,8 -8,4 Q12,32 -28,40 Z" fill={secondaryColor} stroke={primaryColor} strokeWidth="3" />
            <circle cx="14" cy="-12" r="5.5" fill="#FEF08A" />
            <polygon points="28,-32 42,-42 36,-22" fill={primaryColor} />
            <circle cx="-18" cy="18" r="14" fill={primaryColor} opacity="0.9" />
            <text x="-18" y="23" textAnchor="middle" fill="#450A0A" fontSize="14" fontWeight="900">10x</text>
          </g>
        );
      case "fortune_mouse":
        return (
          <g transform="translate(100,108)">
            <circle cx="-26" cy="-26" r="17" fill={primaryColor} stroke="#FEF08A" strokeWidth="2.5" />
            <circle cx="26" cy="-26" r="17" fill={primaryColor} stroke="#FEF08A" strokeWidth="2.5" />
            <circle cx="-26" cy="-26" r="8" fill="#EF4444" />
            <circle cx="26" cy="-26" r="8" fill="#EF4444" />
            <circle cx="0" cy="4" r="28" fill="#FDE047" stroke="#DC2626" strokeWidth="2.5" />
            <circle cx="-9" cy="-2" r="3.5" fill="#1E1B4B" />
            <circle cx="9" cy="-2" r="3.5" fill="#1E1B4B" />
            <circle cx="0" cy="8" r="4" fill="#DC2626" />
          </g>
        );
      case "fortune_ox":
        return (
          <g transform="translate(100,108)">
            <path d="M-24,-18 Q-44,-46 -18,-48 Q-12,-34 -10,-22" fill="#FEF08A" stroke={primaryColor} strokeWidth="2" />
            <path d="M24,-18 Q44,-46 18,-48 Q12,-34 10,-22" fill="#FEF08A" stroke={primaryColor} strokeWidth="2" />
            <rect x="-28" y="-22" width="56" height="52" rx="22" fill={primaryColor} stroke="#B91C1C" strokeWidth="3" />
            <ellipse cx="0" cy="14" rx="18" ry="11" fill="#FDE68A" />
            <circle cx="-7" cy="14" r="3" fill="#451A03" />
            <circle cx="7" cy="14" r="3" fill="#451A03" />
            <circle cx="0" cy="28" r="8" fill="none" stroke="#FEF08A" strokeWidth="3" />
          </g>
        );
      case "fortune_horse":
        return (
          <g transform="translate(100,106)">
            <path
              d="M-30,28 L-30,-10 A30,30 0 1,1 30,-10 L30,28 L16,28 L16,-8 A16,16 0 1,0 -16,-8 L-16,28 Z"
              fill={primaryColor}
              stroke="#FEF08A"
              strokeWidth="2.5"
            />
            <polygon points="0,-16 5,-2 20,-2 8,7 12,21 0,12 -12,21 -8,7 -20,-2 -5,-2" fill={secondaryColor} />
          </g>
        );
      case "fortune_tiger":
        return (
          <g transform="translate(100,108)">
            <circle cx="-24" cy="-24" r="12" fill={primaryColor} stroke="#431407" strokeWidth="3" />
            <circle cx="24" cy="-24" r="12" fill={primaryColor} stroke="#431407" strokeWidth="3" />
            <circle cx="0" cy="2" r="32" fill={primaryColor} stroke="#FEF08A" strokeWidth="3" />
            <path d="M-12,-22 L0,-10 L12,-22" stroke="#431407" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M-30,0 L-16,0 M16,0 L30,0" stroke="#431407" strokeWidth="4" strokeLinecap="round" />
            <circle cx="-11" cy="-3" r="4" fill="#1C1917" />
            <circle cx="11" cy="-3" r="4" fill="#1C1917" />
            <polygon points="0,6 -6,14 6,14" fill="#431407" />
          </g>
        );
      case "treasures_of_aztec":
        return (
          <g transform="translate(100,110)">
            <polygon points="-46,34 46,34 32,-6 -32,-6" fill="#0F766E" stroke={primaryColor} strokeWidth="2.5" />
            <polygon points="-32,-6 32,-6 20,-32 -20,-32" fill="#14B8A6" stroke={primaryColor} strokeWidth="2.5" />
            <circle cx="0" cy="-38" r="14" fill={primaryColor} stroke="#FEF08A" strokeWidth="2.5" />
            <rect x="-10" y="-12" width="20" height="46" fill="#042F2E" stroke={primaryColor} strokeWidth="1.5" />
            <circle cx="0" cy="-38" r="6" fill="#0F766E" />
          </g>
        );
      case "fortune_snake":
        return (
          <g transform="translate(100,108)">
            <path
              d="M-34,26 C-34,0 32,4 32,-20 C32,-40 -10,-46 -12,-22"
              stroke={primaryColor}
              strokeWidth="18"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M-34,26 C-34,0 32,4 32,-20 C32,-40 -10,-46 -12,-22"
              stroke="#FEF08A"
              strokeWidth="3"
              strokeDasharray="6 6"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx="-12" cy="-28" r="10" fill={secondaryColor} stroke="#FEF08A" strokeWidth="2" />
            <circle cx="-15" cy="-30" r="2.5" fill="#052E16" />
          </g>
        );
      case "money_coming":
      default:
        return (
          <g transform="translate(100,106)">
            <rect x="-46" y="-32" width="92" height="60" rx="12" fill="#14532D" stroke={primaryColor} strokeWidth="3.5" />
            <circle cx="0" cy="-2" r="22" fill={primaryColor} />
            <text
              x="0"
              y="7"
              textAnchor="middle"
              fill="#052E16"
              fontSize="24"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
            >
              ₦
            </text>
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 200 220"
      className="w-full h-full block select-none"
      role="img"
      aria-label={title}
    >
      <defs>
        <linearGradient id={`${uid}_bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={surfaceColor} />
          <stop offset="55%" stopColor="#070D1F" />
          <stop offset="100%" stopColor={secondaryColor} stopOpacity="0.65" />
        </linearGradient>
        <radialGradient id={`${uid}_glow`} cx="50%" cy="46%" r="52%">
          <stop offset="0%" stopColor={primaryColor} stopOpacity="0.45" />
          <stop offset="100%" stopColor={primaryColor} stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="200" height="220" fill={`url(#${uid}_bg)`} />
      <circle cx="100" cy="100" r="88" fill={`url(#${uid}_glow)`} />

      {/* Decorative starburst rays */}
      <g opacity="0.14" stroke={primaryColor} strokeWidth="1.5">
        <line x1="100" y1="0" x2="100" y2="220" />
        <line x1="0" y1="104" x2="200" y2="104" />
        <line x1="15" y1="20" x2="185" y2="188" />
        <line x1="185" y1="20" x2="15" y2="188" />
      </g>

      {/* Corner border accents */}
      <rect
        x="6"
        y="6"
        width="188"
        height="208"
        rx="14"
        fill="none"
        stroke={primaryColor}
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />

      {renderEmblem()}
    </svg>
  );
};
