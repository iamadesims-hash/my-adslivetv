import React from "react";
import { navigateToPath } from "../utils/navigation";

export interface BrandLogoProps {
  /** 'full' = stacked/complete logo image, 'horizontal' = icon + styled wordmark, 'icon' = icon mark only */
  variant?: "full" | "horizontal" | "icon";
  size?: "sm" | "md" | "lg";
  /** Enable subtle gold/blue glow on hover */
  interactiveGlow?: boolean;
  /** Wrap in a link to '/' (disable if used inside an existing button/link) */
  asLink?: boolean;
  /** Temporary fallback if your PNG still has a solid black background */
  blendOnDark?: boolean;
  /** Optional handler invoked before navigating home */
  onClick?: () => void;
  className?: string;
}

const sizeMap = {
  sm: { img: "h-7 w-auto", icon: "h-7 w-7", text: "text-base" },
  md: { img: "h-9 w-auto", icon: "h-8 w-8", text: "text-lg" },
  lg: { img: "h-12 w-auto", icon: "h-11 w-11", text: "text-2xl" },
} as const;

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = "horizontal",
  size = "md",
  interactiveGlow = true,
  asLink = true,
  blendOnDark = false,
  onClick,
  className = "",
}) => {
  const s = sizeMap[size];
  const blendClass = blendOnDark ? "mix-blend-lighten" : "";
  const glowClass = interactiveGlow
    ? "transition-all duration-200 group-hover:drop-shadow-[0_0_10px_rgba(245,184,0,0.45)]"
    : "";

  const content = (
    <span className={`group inline-flex items-center gap-2 select-none ${className}`}>
      {variant === "full" ? (
        <img
          src="/assets/adslivetv-logo.png"
          alt="AdSLiveTv Logo"
          width={180}
          height={48}
          className={`${s.img} object-contain ${blendClass} ${glowClass}`}
        />
      ) : variant === "icon" ? (
        <img
          src="/assets/adslivetv-icon.png"
          alt="AdSLiveTv"
          width={40}
          height={40}
          className={`${s.icon} object-contain ${blendClass} ${glowClass}`}
        />
      ) : (
        <>
          <img
            src="/assets/adslivetv-icon.png"
            alt=""
            aria-hidden="true"
            width={36}
            height={36}
            className={`${s.icon} shrink-0 object-contain ${blendClass} ${glowClass}`}
          />
          <span
            className={`${s.text} font-extrabold tracking-tight leading-none whitespace-nowrap`}
          >
            <span className="text-[#1A73E8]">AdS</span>
            <span className="text-[#F5B800]">Live</span>
            <span className="text-[#1A73E8]">Tv</span>
          </span>
        </>
      )}
    </span>
  );

  if (!asLink) return content;

  return (
    <a
      href="/"
      onClick={(e) => {
        e.preventDefault();
        if (onClick) onClick();
        navigateToPath("/");
      }}
      aria-label="AdSLiveTv Home"
      className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B800]/70 rounded-lg"
    >
      {content}
    </a>
  );
};
