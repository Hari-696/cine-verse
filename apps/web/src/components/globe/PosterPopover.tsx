"use client";

import {
  forwardRef,
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import type { GlobeDot } from "./globeDots";
import { GLOBE_CATEGORY_BADGE, GLOBE_CATEGORY_LABELS } from "./globeDots";

interface PosterPopoverProps {
  dot: GlobeDot;
  /** Anchor screen coordinate (from Globe.getScreenCoords), in px. */
  x: number;
  y: number;
  onClose: () => void;
}

export const PosterPopover = forwardRef<HTMLDivElement, PosterPopoverProps>(
  function PosterPopover({ dot, x, y, onClose }, ref) {
    const cardRef = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState({ x, y });
    const [measured, setMeasured] = useState(false);

    // Measure the card once and clamp it inside the viewport, centered
    // horizontally above the dot's anchor point.
    useLayoutEffect(() => {
      const card = cardRef.current;
      if (!card) return;
      const rect = card.getBoundingClientRect();
      const nextX = Math.min(
        Math.max(x - rect.width / 2, 8),
        window.innerWidth - rect.width - 8,
      );
      const nextY = Math.max(y - rect.height - 14, 8);
      setPos({ x: nextX, y: nextY });
      setMeasured(true);
    }, [x, y]);

    useEffect(() => {
      const handleKey = (event: KeyboardEvent) => {
        if (event.key === "Escape") onClose();
      };
      document.addEventListener("keydown", handleKey);
      return () => document.removeEventListener("keydown", handleKey);
    }, [onClose]);

    const badgeClass = GLOBE_CATEGORY_BADGE(dot.category);

    const handleCardClick = useCallback(
      (event: ReactMouseEvent<HTMLDivElement>) => {
        event.stopPropagation();
      },
      [],
    );

    return (
      <div
        ref={ref}
        className="fixed z-50 pointer-events-none"
        style={{ left: pos.x, top: pos.y }}
      >
        <div
          ref={cardRef}
          className={cn(
            "pointer-events-auto panel w-[200px] border border-[var(--border)] shadow-2xl overflow-hidden outline-none",
          )}
          onClick={handleCardClick}
          tabIndex={-1}
        >
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onClose();
            }}
            className="absolute top-2 right-2 z-10 flex h-6 w-6 items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            aria-label="Close"
          >
            <span className="[&>svg]:shrink-0">×</span>
            <span className="sr-only">Close</span>
          </button>

          <Link to={`/media/${dot.id}`} className="block">
            <div className="relative aspect-[2/3] w-full bg-border overflow-hidden">
              {dot.posterUrl ? (
                <img
                  src={dot.posterUrl}
                  alt={dot.title}
                  className="h-full w-full object-cover"
                  loading="eager"
                  decoding="async"
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-xs text-muted-foreground">
                  No poster
                </div>
              )}
              <span
                className={cn(
                  "absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border shadow-sm",
                  badgeClass,
                )}
              >
                <span aria-hidden="true">•</span>
                {GLOBE_CATEGORY_LABELS[dot.category]}
              </span>
            </div>
            <div className="px-2 pt-2 pb-3">
              <h3 className="font-semibold text-foreground leading-none line-clamp-2">
                {dot.title}
              </h3>
              <div className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                {dot.year && <span>{dot.year}</span>}
                {dot.year && dot.rating !== null && <span>·</span>}
                {dot.rating !== null && <span>{dot.rating.toFixed(1)} / 10</span>}
              </div>
            </div>
          </Link>
        </div>
        {!measured && <span className="sr-only">Media details</span>}
      </div>
    );
  },
);

PosterPopover.displayName = "PosterPopover";
