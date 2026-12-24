"use client";

import { useMemo, useState, useEffect, useRef } from "react";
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

const DOCK_CATEGORIES: { label: string; value: "all" | "movie" | "tv" | "anime" }[] = [
  { label: "All", value: "all" },
  { label: "Movies", value: "movie" },
  { label: "Series", value: "tv" },
  { label: "Anime", value: "anime" },
];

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

  // Render a subtle starfield canvas behind the globe. The canvas stays
  // mounted while the globe loads, so the effect always finds it; sizing
  // accounts for devicePixelRatio so the bitmap never stays at the 300x150
  // default or renders blurry on HiDPI displays.
  useEffect(() => {
    const canvas = starfieldRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let stars: {
      x: number;
      y: number;
      radius: number;
      speed: number;
    }[] = [];

    const createStars = () => {
      const count = 120;
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: Math.random() * 1.5 + 0.5,
        speed: Math.random() * 0.02 + 0.005,
      }));
    };

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      createStars();
    };

    resize();
    window.addEventListener("resize", resize);

    let rafId = 0;
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
      for (const star of stars) {
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.fill();
        star.y -= star.speed;
        if (star.y < 0) {
          star.y = height + star.radius;
          star.x = Math.random() * width;
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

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
              end, separated from the category chips by a hairline divider. All
              five items stay on one row (no clipping) from 375px up. */}
          <div className="fixed bottom-10 left-1/2 z-50 flex w-full max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-3">
            <div
              className="panel flex max-w-full flex-wrap items-center justify-center gap-1.5 px-2.5 py-2 text-xs"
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
                className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                <Filter className="h-4 w-4" />
                {activeFilterCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-0.5 text-[9px] font-bold text-primary-foreground"
                  >
                    {activeFilterCount}
                  </span>
                )}
              </button>
              {/* Hairline divider: bg-[var(--border)] rather than bg-border —
                  bare @theme tokens generate no Tailwind v4 color utilities in
                  this app (same var() pattern AppShell uses for --glass-bg). */}
              <span aria-hidden="true" className="h-5 w-px shrink-0 bg-[var(--border)]" />
              {DOCK_CATEGORIES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={activeCategory === item.value}
                  onClick={() => setActiveCategory(item.value)}
                  className={cn(
                    "inline-flex min-h-11 items-center justify-center rounded-xl border px-3 text-xs font-medium transition-colors",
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
