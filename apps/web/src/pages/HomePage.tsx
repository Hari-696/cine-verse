"use client";

import { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  parseMediaGlobeResponse,
  type MediaGlobeResponseDTO,
} from "@cine-verse/contracts";
import { Filter } from "lucide-react";
import { edgeGet } from "@/lib/edge";
import { cn } from "@/lib/utils";
import { CineGlobe } from "@/components/globe/CineGlobe";
import { AuroraBackdrop } from "@/components/AuthPrimitives";
import {
  GlobeFilterDrawer,
  filterDotsByGlobeFilters,
  useGlobeFilterParams,
} from "@/components/globe/GlobeFilterDrawer";
import { GlobeLiveBadge } from "@/components/ui/globe-live-badge";

const DOCK_CATEGORIES: { label: string; value: "all" | "movie" | "tv" | "anime" }[] = [
  { label: "All", value: "all" },
  { label: "Movies", value: "movie" },
  { label: "Series", value: "tv" },
  { label: "Anime", value: "anime" },
];

/** Shape of the nuqs-backed globe filters exported by GlobeFilterDrawer. */
interface GlobeFilters {
  yearMin: number | null;
  yearMax: number | null;
  ratingMin: number | null;
  ratingMax: number | null;
  country: string | null;
}

export function HomePage() {
  const [activeCategory, setActiveCategory] = useState<"all" | "movie" | "tv" | "anime">(
    "all",
  );
  const {
    data: globe,
    isLoading,
    isFetching,
    error,
  } = useQuery<MediaGlobeResponseDTO>({
    queryKey: ["media-globe", activeCategory],
    queryFn: ({ signal }) =>
      edgeGet<unknown>(
        "media-globe",
        { category: activeCategory },
        signal,
      ).then((body) => parseMediaGlobeResponse(body)),
    // Keep the previous category's dots on screen while a new category
    // fetches, so the globe and previous dots stay mounted
    // instead of flashing the full-screen loader on every category switch.
    placeholderData: keepPreviousData,
  });
  const dots = useMemo(() => globe?.dots ?? [], [globe]);

  // URL-synced globe filters (release year / rating / country) shared with
  // GlobeFilterDrawer through nuqs; the dock button surfaces the active count.
  const { filters, activeFilterCount } = useGlobeFilterParams();
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const starfieldRef = useRef<HTMLCanvasElement | null>(null);

  // Debounced filter fetch: pass nuqs filter params upstream to media-globe
  // (~300ms) while filtering cached dots optimistically in the meantime.
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendFiltersUpstream = useCallback(
    ({ yearMin, yearMax, ratingMin, ratingMax, country }: GlobeFilters) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(async () => {
        await edgeGet<unknown>("media-globe", {
          category: activeCategory,
          ...(yearMin !== null ? { yearMin } : {}),
          ...(yearMax !== null ? { yearMax } : {}),
          ...(ratingMin !== null ? { ratingMin } : {}),
          ...(ratingMax !== null ? { ratingMax } : {}),
          ...(country !== null ? { country } : {}),
        });
      }, 300);
    },
    [activeCategory],
  );

  useEffect(() => {
    sendFiltersUpstream(filters);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [filters, sendFiltersUpstream]);

  const filteredDots = useMemo(
    () => filterDotsByGlobeFilters(dots, filters),
    [dots, filters],
  );

  return (
    <>
      {/* Fixed background layer: always mounted (including during the loading
          gate) so the starfield canvas initializes against a real element.
          No wrapper stacking context around the controls, which keeps the
          AppShell footer (z-10) above the globe (z-0) but below the navbar
          (z-40) and bottom dock (z-50). */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--background)]"
        aria-hidden="true"
      >
        <canvas ref={starfieldRef} className="absolute inset-0" id="starfield" />
        <AuroraBackdrop />
      </div>

      {/* Globe LIVE badge — pinned below the navbar (z-40) and well above the
          bottom dock and AttributionFooter so it never collides or gets
          occluded at any viewport from 320×568 to 2560×1440. Wired to real
          live data: the uncapped media-globe totalCount falling back to the
          loaded dots length. Respects prefers-reduced-motion (pulse dot is
          opacity-only and globally neutralized in index.css). */}
      <GlobeLiveBadge
        count={globe?.totalCount ?? dots.length}
        loading={isLoading}
        className="fixed top-24 right-6 z-35 sm:top-28 sm:right-8"
      />

      {isLoading ? (
        <div className="fixed inset-0 z-20 bg-[var(--background)] flex items-center justify-center">
          <p className="text-sm text-muted-foreground">Loading the globe…</p>
        </div>
      ) : (
        <>
          <CineGlobe
            dots={filteredDots}
            activeCategory={activeCategory}
            externalOverlayOpen={filterDrawerOpen}
            inspectorLoading={isFetching}
          />

          {/* Bottom-center: Category dock with the filter trigger at its left
              end, separated from the category chips by a hairline divider.
              Kept to a single compact row so it never collides with the
              attribution footer on small screens. */}
          <div className="fixed bottom-10 left-1/2 z-50 flex w-full max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-3">
            <div
              className={cn(
                "panel flex max-w-full items-center justify-center gap-1 px-2 py-1 text-xs",
                // Single row on all viewports; shrinkable chips so nothing clips
                // even at 320px. Compact height keeps it above the footer.
                "flex-nowrap",
              )}
              aria-label="Category dock"
            >
              <button
                type="button"
                aria-label={
                  activeFilterCount > 0
                    ? `Filters (${activeFilterCount} active)`
                    : "Filters"
                }
                title="Filters"
                onClick={() => setFilterDrawerOpen(true)}
                className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                <Filter className="h-4 w-4" />
                {activeFilterCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 flex h-3 min-w-3 items-center justify-center rounded-full bg-primary px-0.5 text-[9px] font-bold text-primary-foreground"
                  >
                    {activeFilterCount}
                  </span>
                )}
              </button>
              {/* Hairline divider */}
              <span aria-hidden="true" className="h-5 w-px shrink-0 bg-[var(--border)]" />
              {DOCK_CATEGORIES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={activeCategory === item.value}
                  onClick={() => setActiveCategory(item.value)}
                  className={cn(
                    "inline-flex min-h-9 items-center justify-center rounded-lg border px-2 text-xs font-medium transition-colors shrink-0",
                    activeCategory === item.value
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Globe filter drawer: year histogram + rating dual-range + country
              facets, URL-synced via nuqs. Opening it pauses globe rotation
              (externalOverlayOpen on CineGlobe); closing resumes it. */}
          <GlobeFilterDrawer
            open={filterDrawerOpen}
            onOpenChange={setFilterDrawerOpen}
            dots={dots}
          />

          {error && (
            <div className="fixed bottom-6 left-6 z-50 panel p-4 text-sm text-destructive">
              Globe data unavailable: {(error as Error)?.message ?? "Unknown error"}
            </div>
          )}
        </>
      )}
    </>
  );
}
