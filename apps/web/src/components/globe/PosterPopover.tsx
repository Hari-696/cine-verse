"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type Ref,
} from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { countryCoordsForCode } from "@/data/countryCoords";
import {
  MorphingPopover,
  MorphingPopoverContent,
  MorphingPopoverTrigger,
} from "@/components/ui/morphing-popover";
import type { GlobeDot } from "./globeDots";
import { GLOBE_CATEGORY_BADGE, GLOBE_CATEGORY_LABELS } from "./globeDots";

interface PosterPopoverProps {
  dot: GlobeDot;
  /** Anchor screen coordinate (from Globe.getScreenCoords), in px. */
  x: number;
  y: number;
  onClose: () => void;
  /**
   * Opens the Country Inspector Drawer for this title's country. When
   * omitted, the "More from {country}" action is not rendered.
   */
  onInspectCountry?: (countryCode: string) => void;
  ref?: Ref<HTMLDivElement>;
}

export function PosterPopover({
  dot,
  x,
  y,
  onClose,
  onInspectCountry,
  ref,
}: PosterPopoverProps) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ x, y });
  const [measured, setMeasured] = useState(false);

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      innerRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  // Measure the morphed card once and clamp it inside the viewport, centered
  // horizontally above the dot's anchor point.
  useLayoutEffect(() => {
    const card = innerRef.current?.querySelector<HTMLElement>(
      '[role="dialog"]',
    );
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

  // Escape and click-outside dismissal live inside MorphingPopoverContent;
  // both funnel through here so the globe can resume rotation.
  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) onClose();
    },
    [onClose],
  );

  const badgeClass = GLOBE_CATEGORY_BADGE(dot.category);
  const countryName =
    countryCoordsForCode(dot.countryCode)?.name ??
    dot.countryCode.trim().toUpperCase();

  const handleCardClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      event.stopPropagation();
    },
    [],
  );

  const handleInspectCountry = useCallback(() => {
    if (!onInspectCountry) return;
    onInspectCountry(dot.countryCode.trim().toUpperCase());
  }, [onInspectCountry, dot.countryCode]);

  return (
    <div ref={setRefs} className="pointer-events-none">
      <MorphingPopover
        open
        onOpenChange={handleOpenChange}
        className="pointer-events-none"
        style={{ position: "fixed", left: x, top: y, zIndex: 50 }}
      >
        {/* Invisible anchor at the dot: the morph origin for the popover card. */}
        <MorphingPopoverTrigger
          className="pointer-events-none absolute opacity-0"
          tabIndex={-1}
          aria-hidden="true"
        >
          <span className="sr-only">{dot.title}</span>
        </MorphingPopoverTrigger>

        <MorphingPopoverContent
          style={{ position: "fixed", left: pos.x, top: pos.y }}
          className={cn(
            "pointer-events-auto w-[210px] rounded-xl border p-0 shadow-2xl backdrop-blur-md",
            "border-zinc-900/10 bg-[#FAF8F5]/95 text-zinc-900",
            "dark:border-cyan-400/25 dark:bg-[#090B10]/90 dark:text-zinc-100 dark:shadow-cyan-950/40",
          )}
          onClick={handleCardClick}
        >
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onClose();
            }}
            className="absolute top-2 right-2 z-10 flex h-6 w-6 items-center justify-center rounded-md border border-zinc-900/10 bg-white/80 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-cyan-400/20 dark:bg-zinc-900/70 dark:text-zinc-300 dark:hover:border-cyan-400/40 dark:hover:text-cyan-300"
            aria-label="Close"
          >
            <span className="[&>svg]:shrink-0">×</span>
            <span className="sr-only">Close</span>
          </button>

          <Link to={`/media/${dot.id}`} className="block">
            <div className="relative aspect-[2/3] w-full overflow-hidden bg-zinc-900/5 dark:bg-zinc-50/5">
              {dot.posterUrl ? (
                <img
                  src={dot.posterUrl}
                  alt={dot.title}
                  className="h-full w-full object-cover"
                  loading="eager"
                  decoding="async"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-zinc-500 dark:text-zinc-400">
                  No poster
                </div>
              )}
              <span
                className={cn(
                  "absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold shadow-sm",
                  badgeClass,
                )}
              >
                <span aria-hidden="true">•</span>
                {GLOBE_CATEGORY_LABELS[dot.category]}
              </span>
            </div>
            <div className="px-2.5 pt-2 pb-3">
              <h3 className="line-clamp-2 font-semibold leading-none">
                {dot.title}
              </h3>
              <div className="mt-1 flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                {dot.year && <span>{dot.year}</span>}
                {dot.year && dot.rating !== null && <span>·</span>}
                {dot.rating !== null && <span>{dot.rating.toFixed(1)} / 10</span>}
              </div>
            </div>
          </Link>
          {onInspectCountry && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                handleInspectCountry();
              }}
              className={cn(
                "flex w-full items-center justify-center border-t px-2.5 py-2 text-[11px] font-medium transition-colors",
                "border-zinc-900/10 text-zinc-600 hover:bg-zinc-900/5",
                "dark:border-cyan-400/15 dark:text-zinc-300 dark:hover:bg-cyan-400/10",
              )}
            >
              More from {countryName}
            </button>
          )}
        </MorphingPopoverContent>
      </MorphingPopover>
      {!measured && <span className="sr-only">Media details</span>}
    </div>
  );
}
