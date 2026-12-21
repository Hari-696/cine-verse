import { CanvasRevealEffect } from "@/components/ui/canvas-reveal-effect";
import { cn } from "@/lib/utils";
import { ArrowRight, Crown, Star } from "lucide-react";
import { motion, useMotionTemplate, useMotionValue, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { Link } from "react-router-dom";

export interface SpotlightHeroItem {
  id: string;
  title: string;
  posterUrl: string | null;
  backdropUrl?: string | null;
  synopsis?: string | null;
  rating: number | null;
  year: number | null;
  kind: "movie" | "tv" | "anime";
  country: string | null;
}

const KIND_LABELS: Record<SpotlightHeroItem["kind"], string> = {
  movie: "Movie",
  tv: "Series",
  anime: "Anime",
};

/**
 * Bright cyan/violet dot-matrix colors for the CanvasRevealEffect shimmer.
 * Module-level so the WebGL uniform memo inside CanvasRevealEffect keeps a
 * stable reference across re-renders. The dots render with additive blending
 * inside the cursor mask: in dark mode they glow over the obsidian surface,
 * in light mode they glow over the darkened slate tint of the cursor patch,
 * so the same colors stay visible in both themes.
 */
const DOT_COLORS: number[][] = [
  [34, 211, 238],
  [139, 92, 246],
];

/**
 * Full-width "#1 GLOBAL" featured hero for the /browse page, adapted from the
 * aceternity CardSpotlight registry component. Reimplements the
 * useMotionValue/useMotionTemplate cursor-following radial mask inline (the
 * registry's `bg-black border-neutral-800` base and hard-coded dot colors are
 * dark-only) so the hero reads correctly on both the alabaster and obsidian
 * surfaces:
 *
 * - Background: horizontal backdrop image + theme-token scrim, or a heavily
 *   blurred poster ambient layer, or a theme-aware gradient wash. Failed
 *   images degrade to the next layer via per-URL error tracking.
 * - Cursor spotlight: masked radial tint (electric cyan in dark, deep slate
 *   in light) with a CanvasRevealEffect dot shimmer, both pointer-events-none
 *   and skipped under `prefers-reduced-motion`.
 * - Content: accent eyebrow pill, balanced display title, meta pills
 *   (rating/year/kind/country), optional 3-line synopsis, primary CTA link,
 *   and a crisp 2:3 poster card on md+ screens.
 *
 * Purely presentational: no fetching, no skeletons — the page owns those.
 */
export function SpotlightHero({
  item,
  className,
}: {
  item: SpotlightHeroItem;
  className?: string;
}) {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const [isHovering, setIsHovering] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  // Per-URL failure tracking: if the featured item swaps, the new URL is
  // compared against the stale failed URL and renders normally again.
  const [failedBackdropUrl, setFailedBackdropUrl] = useState<string | null>(null);
  const [failedPosterUrl, setFailedPosterUrl] = useState<string | null>(null);

  const hasBackdrop = item.backdropUrl != null && failedBackdropUrl !== item.backdropUrl;
  const hasPoster = item.posterUrl != null && failedPosterUrl !== item.posterUrl;

  const spotlightMask = useMotionTemplate`radial-gradient(340px circle at ${mouseX}px ${mouseY}px, white, transparent 80%)`;

  function handleMouseMove(event: ReactMouseEvent<HTMLElement>) {
    const { left, top } = event.currentTarget.getBoundingClientRect();
    mouseX.set(event.clientX - left);
    mouseY.set(event.clientY - top);
  }

  const metaPill =
    "inline-flex items-center gap-1 rounded-full border border-border bg-background/60 px-2.5 py-1 text-xs font-medium";

  return (
    <section
      className={cn(
        "group/spotlight relative isolate flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-border bg-card md:min-h-[480px]",
        className,
      )}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >
      {/* ---------- Background layers (decorative, pointer-events-none) ---------- */}
      {hasBackdrop ? (
        <>
          <img
            src={item.backdropUrl ?? undefined}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
            onError={() => setFailedBackdropUrl(item.backdropUrl ?? null)}
          />
          {/* Theme-token scrim keeps foreground text readable in both themes. */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-background via-background/70 to-background/10" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background/70 via-transparent to-transparent" />
        </>
      ) : hasPoster ? (
        <>
          {/* Ambient-only layer: heavily blurred + scaled poster color bleed. */}
          <img
            src={item.posterUrl ?? undefined}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl"
            onError={() => setFailedPosterUrl(item.posterUrl ?? null)}
          />
          <div className="pointer-events-none absolute inset-0 bg-background/40" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-background via-background/70 to-background/10" />
        </>
      ) : (
        <>
          {/* No artwork: theme-aware gradient wash with a dark-only cyan brand glow. */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-secondary/60 via-background to-background dark:from-secondary/40" />
          <div className="pointer-events-none absolute inset-0 hidden bg-[radial-gradient(55%_70%_at_78%_22%,rgb(34_211_238/0.10),transparent_70%)] dark:block" />
        </>
      )}

      {/* ---------- Cursor spotlight (CardSpotlight mask + dot shimmer) ---------- */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] opacity-0 transition-opacity duration-300 group-hover/spotlight:opacity-100"
        style={{ maskImage: spotlightMask, WebkitMaskImage: spotlightMask }}
      >
        {/* Masked radial tint: cyan glow on obsidian, deep slate lens on alabaster
            (the darker patch also gives the additive dot shimmer contrast). */}
        <div className="absolute inset-0 bg-slate-950/30 dark:bg-cyan-400/20" />
        {isHovering && prefersReducedMotion !== true && (
          <CanvasRevealEffect
            animationSpeed={4}
            colors={DOT_COLORS}
            containerClassName="pointer-events-none absolute inset-0 bg-transparent"
            dotSize={3}
            showGradient={false}
          />
        )}
      </motion.div>

      {/* ---------- Content ---------- */}
      <div className="relative z-10 flex flex-1 flex-col gap-8 p-6 sm:p-8 md:flex-row md:items-center md:gap-10 md:p-10 lg:gap-14 lg:p-12">
        <div className="min-w-0 flex-1">
          {/* Eyebrow row */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-cyan-700 dark:border-cyan-400/25 dark:bg-cyan-400/10 dark:text-cyan-300">
              <Crown className="size-3.5" aria-hidden="true" />
              #1 Global
            </span>
            <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
              Featured Pick
            </span>
          </div>

          <h2 className="mt-4 text-balance text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl">
            {item.title}
          </h2>

          {/* Meta badges */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span
              className={cn(
                metaPill,
                item.rating != null ? "text-foreground" : "text-muted-foreground",
              )}
            >
              <Star
                className={cn(
                  "size-3.5",
                  item.rating != null ? "fill-amber-400 text-amber-400" : "text-muted-foreground",
                )}
                aria-hidden="true"
              />
              {item.rating != null ? item.rating.toFixed(1) : "Unrated"}
            </span>
            <span className={cn(metaPill, "text-foreground")}>{KIND_LABELS[item.kind]}</span>
            {item.year != null && (
              <span className={cn(metaPill, "text-muted-foreground")}>{item.year}</span>
            )}
            {item.country ? (
              <span
                className={cn(metaPill, "uppercase tracking-wide text-muted-foreground")}
              >
                {item.country.toUpperCase()}
              </span>
            ) : null}
          </div>

          {item.synopsis ? (
            <p className="mt-4 line-clamp-3 max-w-prose text-sm leading-relaxed text-muted-foreground sm:text-base">
              {item.synopsis}
            </p>
          ) : null}

          <Link
            to={`/media/${item.id}`}
            className="group/cta mt-6 inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            View details
            <ArrowRight
              className="size-4 transition-transform motion-safe:group-hover/cta:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>

        {/* Foreground poster card (md+ only) */}
        {hasPoster ? (
          <div className="hidden shrink-0 md:block">
            <Link
              to={`/media/${item.id}`}
              aria-label={`View details for ${item.title}`}
              className="block overflow-hidden rounded-xl border border-border bg-card shadow-xl shadow-black/10 ring-1 ring-black/5 transition-transform motion-safe:hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:shadow-black/50 dark:ring-white/10"
            >
              <img
                src={item.posterUrl ?? undefined}
                alt=""
                aria-hidden="true"
                className="aspect-[2/3] w-40 object-cover lg:w-48"
                onError={() => setFailedPosterUrl(item.posterUrl ?? null)}
              />
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}
