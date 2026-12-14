import React from "react";

export function CineVerseLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`size-7 ${className ?? ""}`}
    >
      <defs>
        <linearGradient id="cv-cyan-grad" x1="6" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="70%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#34D399" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id="cv-accent-grad" x1="35" y1="39" x2="55" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      {/* Outer ring — C shape opening on the right */}
      <path
        d="M 54.5 45 A 26 26 0 1 1 54.5 19 L 44 25 L 19 9.5"
        stroke="url(#cv-cyan-grad)"
        strokeWidth="3.6"
        fill="none"
      />
      {/* Upper-left aperture strut */}
      <path
        d="M 6.5 32 L 28 19.3"
        stroke="url(#cv-cyan-grad)"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      {/* Left vertical aperture strut */}
      <path
        d="M 18.5 29.5 L 18.5 54.2"
        stroke="url(#cv-cyan-grad)"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      {/* Lower-left diagonal aperture strut */}
      <path
        d="M 22.5 41.5 L 45 54.5"
        stroke="url(#cv-cyan-grad)"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      {/* Lower-right indigo-to-cyan chevron accent */}
      <path
        d="M 35.5 44 L 44 39 L 54.5 45"
        stroke="url(#cv-accent-grad)"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
