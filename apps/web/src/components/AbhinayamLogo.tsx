import { cn } from "@/lib/utils";

/**
 * Abhinayam brand logo — Concept 2 dual-arc horizon emblem + Comfortaa wordmark.
 *
 * The emblem is a delicate, asymmetric dual-arc horizon (a wide shallow arc
 * under a narrower offset arc) with a single point of light — a quiet,
 * indie-cinema mark with no eyes, reels, clapperboards, or play triangles.
 * The wordmark sets "Abhinayam" in Comfortaa 600 (a softly rounded geometric
 * sans with open circular bowls, closest to Telugu script geometry), loaded as
 * a webfont in `index.html`.
 *
 * Theming: light mode deep charcoal-slate ink (#1A1D24) for warm alabaster
 * (#FAF8F5) surfaces; dark mode crisp off-white ink (#F1F5F9) with a subtle
 * electric-cyan (#22D3EE) accent on the emblem's point of light for dark
 * obsidian (#090B10) surfaces. Both variants stay crisp at 16px–32px (no
 * turbulence/displacement grain).
 *
 * Standalone equivalents live in `public/abhinayam-icon.svg` (favicon, emblem
 * only) and `public/abhinayam-logo.svg` (full lockup brand asset).
 */

/** Concept 2 dual-arc horizon emblem, drawn in a 64×64 box: two delicate,
 *  asymmetric quadratic arcs (a horizon beneath a widening sky) plus a single
 *  point of light. Stroke 2.8 with round caps; the dot carries the accent. */
const EMBLEM_ARCS = ["M7 43 Q32 34 57 43", "M21 29 Q37 22 53 29"] as const;
const EMBLEM_DOT = { cx: 25, cy: 20, r: 2.7 } as const;

/**
 * Full-lockup layout (wordmark font-size 100). Comfortaa 600 metrics: cap
 * height 78, x-height 55, descender 24; "Abhinayam" advances ≈605.5 at 0.02em
 * tracking. The emblem is scaled 1.9× so its ink height (~51) optically matches
 * the approved preview's emblem-to-wordmark balance, centered on the x-height
 * band (baseline y=92 → emblem ink center ≈ y=65).
 */
const LOCKUP = {
  viewBox: "0 0 764 130",
  emblemTransform: "translate(0 6.4) scale(1.9)",
  wordmarkX: 143,
  baselineY: 92,
  fontSize: 100,
  letterSpacing: 2,
} as const;

interface AbhinayamLogoProps {
  /** `"icon"` — standalone square emblem (favicon/navbar); `"full"` — emblem + wordmark lockup. */
  variant?: "full" | "icon";
  className?: string;
}

export function AbhinayamLogo({ variant = "full", className }: AbhinayamLogoProps) {
  if (variant === "icon") {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        focusable="false"
        className={cn("size-8 shrink-0", className)}
      >
        <g
          className="text-[#1A1D24] dark:text-[#F1F5F9]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        >
          {EMBLEM_ARCS.map((d) => (
            <path key={d} d={d} />
          ))}
          <circle
            cx={EMBLEM_DOT.cx}
            cy={EMBLEM_DOT.cy}
            r={EMBLEM_DOT.r}
            stroke="none"
            className="fill-[#1A1D24] dark:fill-[#22D3EE]"
          />
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox={LOCKUP.viewBox}
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn("h-7 w-auto shrink-0", className)}
    >
      <g className="text-[#1A1D24] dark:text-[#F1F5F9]">
        <g
          transform={LOCKUP.emblemTransform}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        >
          {EMBLEM_ARCS.map((d) => (
            <path key={d} d={d} />
          ))}
          {/* Point of light — the accent (cyan in dark mode), not ink. */}
          <circle
            cx={EMBLEM_DOT.cx}
            cy={EMBLEM_DOT.cy}
            r={EMBLEM_DOT.r}
            stroke="none"
            className="fill-[#1A1D24] dark:fill-[#22D3EE]"
          />
        </g>
        <text
          x={LOCKUP.wordmarkX}
          y={LOCKUP.baselineY}
          fontSize={LOCKUP.fontSize}
          letterSpacing={LOCKUP.letterSpacing}
          fontWeight="600"
          fontFamily="Comfortaa, cursive"
          fill="currentColor"
        >
          Abhinayam
        </text>
      </g>
    </svg>
  );
}
