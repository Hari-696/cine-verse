"use client";

import NumberFlow from "@number-flow/react";
import { cn } from "@/lib/utils";

interface GlobeLiveBadgeProps {
  /**
   * Live title count for the active category. The page passes the uncapped
   * `media-globe` totalCount (falling back to the loaded dots length), so the
   * rolling digits reflect the true catalog size, not the WebGL dot cap.
   */
  count: number;
  /** Shows a subtle placeholder metric while the globe query has no data yet. */
  loading?: boolean;
  className?: string;
}

/**
 * Pulsing "LIVE" status pill for the CineGlobe HUD — the 21st.dev Cobe
 * globe-live badge aesthetic extracted without the cobe canvas. The dot's
 * `live-pulse` keyframes and glow live in index.css; everything else is
 * theme-aware Tailwind: crisp translucent alabaster in light mode, a dark
 * glass gradient in dark mode. The title count rolls between values through
 * `NumberFlow` (tabular-nums keeps the pill width stable mid-animation).
 */
export function GlobeLiveBadge({
  count,
  loading = false,
  className,
}: GlobeLiveBadgeProps) {
  const showPlaceholder = loading && count === 0;

  return (
    <div
      role="status"
      aria-label={
        showPlaceholder
          ? "Loading globe titles"
          : `${count.toLocaleString()} titles live`
      }
      className={cn(
        "pointer-events-none inline-flex select-none items-center gap-1.5 rounded-full border px-2.5 py-1.5 whitespace-nowrap backdrop-blur-md",
        "border-zinc-900/10 bg-[#FAF8F5]/90 text-zinc-800 shadow-sm",
        "dark:border-white/10 dark:bg-[linear-gradient(135deg,#1a1a1a_0%,#2d2d2d_100%)] dark:text-zinc-200 dark:shadow-black/40",
        "sm:gap-2 sm:px-3",
        className,
      )}
    >
      <span aria-hidden="true" className="globe-live-dot" />
      <span className="font-mono text-[10px] font-semibold uppercase leading-none tracking-[0.1em] text-[#ff3b30] sm:text-[11px]">
        LIVE
      </span>
      <span
        aria-hidden="true"
        className="h-4 w-px bg-zinc-900/15 dark:bg-white/15"
      />
      <span className="text-[10px] font-medium leading-none tabular-nums text-zinc-600 dark:text-zinc-400 sm:text-[11px]">
        {showPlaceholder ? (
          "…"
        ) : (
          <>
            <NumberFlow value={count} className="tabular-nums" /> titles
          </>
        )}
      </span>
    </div>
  );
}
