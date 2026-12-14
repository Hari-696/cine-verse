import React from "react";

export function CineVerseLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`size-7 ${className ?? ""}`}
      fill="none"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <defs>
        <linearGradient id="cineGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="0.5" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>
      </defs>
      {/* Outer ring — C shape opening on the right */}
      <path
        d="M46.3 16.3c-6.9 0-13.5 2.2-18.4 6.5-4.9 4.3-7.6 10.1-7.5 16.2s1.2 12.1 6.1 16.8c5.3 4.9 12.3 7.5 19.2 7.5s13.9-2.6 18.8-6.7c5-4.1 7.7-9.5 7.7-15.4s-2.7-11.2-7.7-15.3c-4.9-4.2-11.3-6.4-18.3-6.4z"
        stroke="url(#cineGradient)"
        strokeWidth="3.5"
        fill="none"
      />
      {/* Upper shutter strut */}
      <path
        d="M33 22h22"
        stroke="url(#cineGradient)"
        strokeWidth="3.5"
      />
      {/* Lower shutter strut */}
      <path
        d="M43 46h14"
        stroke="url(#cineGradient)"
        strokeWidth="3.5"
      />
    </svg>
  );
}
