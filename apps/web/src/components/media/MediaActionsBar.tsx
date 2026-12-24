import { useState } from "react";
import { ArrowUpRight, Play } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollProgress } from "@/components/ui/scroll-progress";
import { ShimmerButton } from "@/components/ui/shimmer-button";

export interface MediaActionsBarProps {
  /** Media title, used for aria labels and the trailer dialog title. */
  title: string;
  /** Opens the WatchNowDialog (wired by the page/lead). */
  onWatchNow: () => void;
  /** YouTube trailer id; null/undefined when no trailer exists. */
  trailerYoutubeId?: string | null;
}

/**
 * Action bar for a media detail page: a primary "Watch Now" shimmer CTA plus
 * an optional secondary "Watch Trailer" button that opens a self-contained
 * 16:9 YouTube trailer dialog (privacy-enhanced youtube-nocookie embed).
 *
 * Pure presentation — no data fetching. Lays out fine inside the ~260px
 * TitleSidebar column and goes full-width on mobile without overflowing at
 * 375px. Watch Now always renders first and stays primary.
 */
export function MediaActionsBar({
  title,
  onWatchNow,
  trailerYoutubeId,
}: MediaActionsBarProps) {
  const [trailerOpen, setTrailerOpen] = useState(false);

  // Only a non-empty string is a valid trailer id; null/undefined/"" hides
  // the secondary CTA entirely.
  const trailerId =
    typeof trailerYoutubeId === "string" && trailerYoutubeId.length > 0
      ? trailerYoutubeId
      : null;

  return (
    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
      {/*
        Primary CTA. ShimmerButton ships as a 100px pill on pure black, so we
        theme it deliberately:
        - background #0B0E14 (obsidian, a hair lifted from the #090B10 page)
          keeps the high-contrast dark CTA intentional in dark mode and reads
          as a strong near-black control on the #FAF8F5 alabaster light theme.
        - shimmerColor is the brand electric cyan #22D3EE (same accent as the
          globe HUD and the Abhinayam logo point of light) so the spark
          animation feels on-brand in both themes instead of generic white.
        - borderRadius 0.75rem matches the app's rounded-lg / button-primary
          controls (NOT the default 100px pill).
        Sparks are CSS-driven and already hidden under motion-reduce.
      */}
      <ShimmerButton
        type="button"
        onClick={onWatchNow}
        aria-label={`Watch now: ${title}`}
        shimmerColor="#22D3EE"
        background="var(--primary)"
        borderRadius="0.75rem"
        className="h-11 w-full gap-2 px-5 py-0 text-sm font-semibold text-primary-foreground shadow-lg shadow-black/10 ring-1 ring-inset ring-primary/20 transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto"
      >
        <Play
          className="size-4"
          fill="currentColor"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        Watch Now
      </ShimmerButton>

      {trailerId !== null && (
        <Dialog open={trailerOpen} onOpenChange={setTrailerOpen}>
          <button
            type="button"
            // Reuses the app's .button-secondary look (theme-token
            // background/border/foreground, 0.7rem radius). That class is
            // unlayered CSS, so it wins for padding/radius/weight; the
            // height, width and text-size utilities below are the ones it
            // does NOT set, giving an h-10 control beside Watch Now.
            className={cn(
              "button-secondary h-11 w-full text-sm sm:w-auto"
            )}
            onClick={() => setTrailerOpen(true)}
            aria-label={`Watch trailer for ${title}`}
          >
            Watch Trailer
          </button>
          <DialogContent className="max-w-2xl gap-3 p-4 sm:p-6">
            <DialogHeader className="pr-8 text-left">
              <DialogTitle className="text-base">
                {title} — Trailer
              </DialogTitle>
              <DialogDescription>
                Watch the official trailer for {title}.
              </DialogDescription>
            </DialogHeader>
            <div className="overflow-hidden rounded-lg border border-border bg-black">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${trailerId}?rel=0`}
                title={`${title} official trailer`}
                className="aspect-video w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
            <a
              href={`https://www.youtube.com/watch?v=${encodeURIComponent(trailerId)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Open on YouTube
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/**
 * Thin brand-gradient page scroll progress bar.
 *
 * Zero-props wrapper around Magic UI's ScrollProgress, which is window-scroll
 * driven (motion's useScroll()). Mount once per scrolling page (TitlePage
 * now, /browse later); on non-scrolling pages it safely renders a zero-width
 * bar (scaleX stays 0).
 *
 * Theming: overrides the default purple/pink/orange gradient with the app's
 * electric-cyan accent family (cyan → sky → emerald). tailwind-merge inside
 * cn lets the from/via/to gradient-stop and height utilities below win over
 * the component defaults; the bg-linear-to-r utility family is kept as-is.
 *
 * - pointer-events-none: the fixed 2px bar must never intercept clicks on the
 *   top HUD row.
 * - z-50 is intentionally NOT raised: app rule — overlay/modal layers stay at
 *   z-50, never higher.
 */
export function PageScrollProgress() {
  return (
    <ScrollProgress className="pointer-events-none h-0.5 bg-linear-to-r from-cyan-400 via-sky-400 to-emerald-400" />
  );
}