"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Film } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Horizontal trending-poster rail for the /browse page, adapted from the
 * aceternity `apple-cards-carousel` registry component (scroll container +
 * edge state tracking + arrow buttons) and reshaped into a clean portrait
 * 2:3 poster rail. Purely presentational: the page passes items in and owns
 * loading skeletons; nothing is fetched here.
 */

export interface TrendingCarouselItem {
  id: string;
  title: string;
  posterUrl: string | null;
  year: number | null;
  rating: number | null;
  kind: "movie" | "tv" | "anime";
  country: string | null;
}

/** Kind badge labels, matching the globe's category vocabulary (Movie/Series/Anime). */
const KIND_LABELS: Readonly<Record<TrendingCarouselItem["kind"], string>> = Object.freeze({
  movie: "Movie",
  tv: "Series",
  anime: "Anime",
});

/** Round theme-aware arrow buttons used by the rail header. */
const ARROW_BUTTON_CLASSES =
  "flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** First one-to-two title words as uppercase initials, e.g. "Dune Part Two" -> "DP". */
function titleInitials(title: string): string {
  return title
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

/**
 * A single trending poster card: portrait 2:3 artwork linking to
 * /media/:id, with a bottom gradient overlay carrying the title, year,
 * rating, and kind badge. Self-contained and presentational — this is the
 * seam where a future 21st.dev 3D Tilt Card can be dropped in later.
 */
export function TrendingPosterCard({
  item,
  className,
}: {
  item: TrendingCarouselItem;
  className?: string;
}) {
  const initials = titleInitials(item.title);

  return (
    <Link
      to={`/media/${item.id}`}
      className={cn(
        "group relative block aspect-[2/3] w-full overflow-hidden rounded-xl border border-border bg-card shadow-sm",
        "transition-[transform,box-shadow] duration-300 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        "hover:-translate-y-0.5 hover:shadow-lg hover:ring-1 hover:ring-foreground/15",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      {item.posterUrl !== null ? (
        <img
          src={item.posterUrl}
          alt={item.title}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-muted via-background to-muted">
          {initials !== "" ? (
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card text-sm font-semibold text-muted-foreground">
              {initials}
            </span>
          ) : (
            <Film className="h-7 w-7 text-muted-foreground/60" aria-hidden="true" />
          )}
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-2.5 pt-8">
        <span className="line-clamp-2 text-xs font-semibold leading-snug text-white">
          {item.title}
        </span>
        <span className="flex items-center gap-1.5 text-[10px] font-medium">
          {item.year !== null ? (
            <span className="tabular-nums text-zinc-300">{item.year}</span>
          ) : null}
          <span
            className={cn(
              "tabular-nums",
              item.rating !== null ? "text-amber-300" : "text-zinc-500",
            )}
          >
            ★ {item.rating !== null ? item.rating.toFixed(1) : "—"}
          </span>
          <span className="ml-auto inline-flex items-center rounded-md border border-border bg-background/80 px-1.5 py-0.5 text-[9px] font-semibold text-foreground backdrop-blur-sm">
            {KIND_LABELS[item.kind]}
          </span>
        </span>
      </div>
    </Link>
  );
}

interface TrendingCarouselProps {
  items: TrendingCarouselItem[];
  heading?: string;
  subheading?: string;
  className?: string;
  /**
   * Optional per-card render seam: when provided, the rail renders
   * `renderCard(item)` instead of `<TrendingPosterCard item={item} />`.
   * This is where a future 21st.dev 3D Tilt Card port plugs in without
   * touching the rail, arrows, or data flow. The returned node should fill
   * the slot (the wrapping <li> fixes the width; let the card own height).
   */
  renderCard?: (item: TrendingCarouselItem) => ReactNode;
}

/**
 * Trending-now poster rail: a section header (heading, optional subheading,
 * item count, and left/right scroll arrows) above a native overflow-x
 * scroll container with CSS scroll-snap, hidden scrollbars, momentum
 * scrolling, and edge fades that appear only while more content exists in
 * that direction. Renders nothing when `items` is empty.
 */
export function TrendingCarousel({
  items,
  heading = "Trending Now",
  subheading,
  className,
  renderCard,
}: TrendingCarouselProps) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const prefersReducedMotion = useReducedMotion();

  const syncScrollButtons = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    const { scrollLeft, scrollWidth, clientWidth } = rail;
    // 1px epsilon absorbs sub-pixel rounding from zoom/scroll-snap settling.
    setCanScrollLeft(scrollLeft > 1);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 1);
  }, []);

  useEffect(() => {
    syncScrollButtons();
    window.addEventListener("resize", syncScrollButtons);
    return () => window.removeEventListener("resize", syncScrollButtons);
  }, [items.length, syncScrollButtons]);

  if (items.length === 0) return null;

  const scrollRail = (direction: 1 | -1) => {
    const rail = railRef.current;
    if (!rail) return;
    // Roughly one viewport of cards per press, with a floor for narrow rails.
    const distance = Math.max(rail.clientWidth * 0.85, 240);
    rail.scrollBy({ left: distance * direction, behavior: "smooth" });
  };

  return (
    <section className={cn("w-full py-4 sm:py-6", className)}>
      <div className="mx-auto w-full max-w-[1480px] px-4 sm:px-6 lg:px-8">
        <div className="mb-4 flex items-end justify-between gap-4 sm:mb-5">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold tracking-tight text-foreground sm:text-xl">
              {heading}
            </h2>
            {subheading ? (
              <p className="mt-0.5 truncate text-sm text-muted-foreground">{subheading}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
              {items.length} {items.length === 1 ? "title" : "titles"}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Scroll left"
                disabled={!canScrollLeft}
                onClick={() => scrollRail(-1)}
                className={ARROW_BUTTON_CLASSES}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Scroll right"
                disabled={!canScrollRight}
                onClick={() => scrollRail(1)}
                className={ARROW_BUTTON_CLASSES}
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div className="relative">
          <div
            ref={railRef}
            onScroll={syncScrollButtons}
            className="touch-pan-x snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth scroll-p-1 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <ul className="flex w-max gap-3 px-1 py-1 sm:gap-4">
              {items.map((item, index) => (
                <motion.li
                  key={item.id}
                  className="w-32 shrink-0 snap-start sm:w-40 md:w-44 lg:w-48"
                  {...(prefersReducedMotion
                    ? {}
                    : {
                        initial: { opacity: 0, y: 16 },
                        animate: { opacity: 1, y: 0 },
                        transition: {
                          duration: 0.45,
                          // Capped stagger: later cards share the last delay slot.
                          delay: Math.min(index, 7) * 0.06,
                          ease: "easeOut" as const,
                        },
                      })}
                >
                  {/* renderCard is the future 3D-Tilt-Card seam (see TrendingCarouselProps). */}
                  {renderCard ? renderCard(item) : <TrendingPosterCard item={item} />}
                </motion.li>
              ))}
            </ul>
          </div>

          {canScrollLeft ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-background via-background/70 to-transparent"
            />
          ) : null}
          {canScrollRight ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-background via-background/70 to-transparent"
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}