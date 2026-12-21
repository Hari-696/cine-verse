import { cn } from "@/lib/utils";

/**
 * Abhinayam brand logo — bespoke emblem + hand-drawn monoline wordmark.
 *
 * The mark is an abstract almond gaze (two soft quadratic arcs meeting at
 * rounded canthi around a solid pupil): expressive gaze / storytelling /
 * cinema performance for *Abhinayam*, with none of the play-triangle,
 * film-reel, or clapperboard clichés. The wordmark is vector lettering
 * (no font dependency) in a minimalist poetic indie-cinema title-card style:
 * medium monoline stroke (9 units against a 100-unit cap height), softly
 * rounded terminals, single-story geometric "a", circular bowls, and
 * generous 14-unit tracking between glyph ink edges.
 *
 * Theming: light mode renders deep charcoal-slate ink (#1A1D24) for warm
 * alabaster (#FAF8F5) surfaces; dark mode renders crisp off-white ink
 * (#F1F5F9) with a subtle electric-cyan (#22D3EE) pupil accent for dark
 * obsidian (#090B10) surfaces. Both variants stay crisp at 16px–32px (no
 * turbulence/displacement grain anywhere).
 *
 * The standalone equivalents live in `public/abhinayam-icon.svg` (favicon)
 * and `public/abhinayam-logo.svg` (brand asset) and theme themselves via
 * `prefers-color-scheme` for non-app contexts.
 */

/** Emblem in the 64-unit icon box: closed almond gaze. Stroke 6 in this
 *  box renders at exactly the wordmark's stroke-9 when the lockup scales
 *  the emblem 1.5x — one shared monoline weight across mark and lettering. */
const EMBLEM_PATH = "M 8 32 Q 32 -10 56 32 Q 32 74 8 32 Z";

/**
 * "Abhinayam" glyph runs in wordmark-local coordinates: ink cap line y=20,
 * x-height y=48, baseline y=120, descender to y=145, stroke 9 with round
 * caps/joins. Each entry's `x` is the glyph's left ink edge; consecutive
 * glyphs sit exactly 14 units apart (verified by the path-geometry checks).
 */
const WORDMARK_GLYPHS: { x: number; d: string }[] = [
  { x: 0, d: "M 4.5 115.5 L 28.5 24.5 L 52.5 115.5 M 11.2 90 L 45.8 90" }, // A
  { x: 71, d: "M 4.5 24.5 L 4.5 115.5 M 4.5 84 A 31.5 31.5 0 0 1 67.5 84 A 31.5 31.5 0 0 1 4.5 84" }, // b
  { x: 157, d: "M 4.5 24.5 L 4.5 115.5 M 4.5 52.5 C 6 33 40.5 33 40.5 56.5 L 40.5 115.5" }, // h
  { x: 216, d: "M 5.5 52.5 L 5.5 115.5" }, // i stem (tittle rendered separately)
  { x: 241, d: "M 4.5 52.5 L 4.5 115.5 M 4.5 52.5 C 6 33 36 33 36 56.5 L 36 115.5" }, // n
  { x: 295.5, d: "M 4.5 84 A 31.5 31.5 0 0 1 67.5 84 A 31.5 31.5 0 0 1 4.5 84 M 67.5 52.5 L 67.5 115.5" }, // a
  { x: 381.5, d: "M 5.5 52.5 L 24 96.5 M 42 52.5 L 18.5 133 Q 16 140 4.5 140.5" }, // y
  { x: 442, d: "M 4.5 84 A 31.5 31.5 0 0 1 67.5 84 A 31.5 31.5 0 0 1 4.5 84 M 67.5 52.5 L 67.5 115.5" }, // a
  { x: 528, d: "M 4.5 52.5 L 4.5 115.5 M 4.5 52.5 C 6 33 33 33 33 56.5 L 33 115.5 M 33 52.5 C 34.5 33 61.5 33 61.5 56.5 L 61.5 115.5" }, // m
];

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
        <path
          d={EMBLEM_PATH}
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-[#1A1D24] dark:text-[#F1F5F9]"
        />
        <circle cx="32" cy="32" r="6" className="fill-[#1A1D24] dark:fill-[#22D3EE]" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 762 165"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn("h-7 w-auto shrink-0", className)}
    >
      {/* Ink group: emblem + wordmark strokes + the i tittle all share one
          charcoal/off-white currentColor; only the pupil carries the accent. */}
      <g className="text-[#1A1D24] dark:text-[#F1F5F9]">
        <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
          {/* Emblem at 1.5x — its stroke-6 renders at the wordmark's stroke-9. */}
          <path transform="translate(16 36) scale(1.5)" strokeWidth="6" d={EMBLEM_PATH} />
          {/* Wordmark */}
          <g strokeWidth="9" transform="translate(152 0)">
            {WORDMARK_GLYPHS.map((glyph) => (
              <path key={glyph.x} transform={`translate(${glyph.x} 0)`} d={glyph.d} />
            ))}
            {/* Tittle of the i — ink, not accent. */}
            <circle
              transform="translate(216 0)"
              cx="5.5"
              cy="30"
              r="5.5"
              fill="currentColor"
              stroke="none"
            />
          </g>
        </g>
      </g>
      {/* Pupil accent: charcoal in light mode, electric cyan in dark mode. */}
      <circle
        transform="translate(16 36) scale(1.5)"
        cx="32"
        cy="32"
        r="6"
        className="fill-[#1A1D24] dark:fill-[#22D3EE]"
      />
    </svg>
  );
}
