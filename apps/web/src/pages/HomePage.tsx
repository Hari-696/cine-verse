"use client";

import { useMemo, useState, useEffect } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  parseMediaGlobeResponse,
  type MediaGlobeResponseDTO,
} from "@cine-verse/contracts";
import { Menu, Filter, Search } from "lucide-react";
import { edgeGet } from "@/lib/edge";
import { cn } from "@/lib/utils";
import { AbhinayamLogo } from "@/components/AbhinayamLogo";
import { CineGlobe } from "@/components/globe/CineGlobe";
import { AuroraBackdrop } from "@/components/AuthPrimitives";
import { GlobeLiveBadge } from "@/components/ui/globe-live-badge";
import { ProfileDropdown } from "@/components/hud/ProfileDropdown";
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

function iconButton(children: React.ReactNode, ariaLabel: string) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
    >
      {children}
    </button>
  );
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
        { category: activeCategory, limit: 300 },
        signal,
      ).then((body) => parseMediaGlobeResponse(body)),
    // Keep the previous category's dots on screen while a new category
    // fetches, so the globe and the LIVE badge's rolling digits stay visible
    // instead of flashing the full-screen loader on every category switch.
    placeholderData: keepPreviousData,
  });
  const dots = useMemo(() => globe?.dots ?? [], [globe]);

  // URL-synced globe filters (release year / rating / country) shared with
  // GlobeFilterDrawer through nuqs; the dock button surfaces the active count.
  const { filters, activeFilterCount } = useGlobeFilterParams();
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  // Render a subtle starfield canvas behind the globe
  useEffect(() => {
    const canvasEl = document.getElementById("starfield");
    if (!canvasEl) return;
    const canvas = canvasEl as HTMLCanvasElement;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const stars: { x: number; y: number; radius: number; brightness: number; speed: number }[] = [];
    const starCount = 120;
    for (let i = 0; i < starCount; i++) {
      stars.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        radius: Math.random() * 1.5 + 0.5,
        brightness: Math.random() * 0.5 + 0.5,
        speed: Math.random() * 0.02 + 0.005,
      });
    }

    const ctx2d = ctx!; // guaranteed non-null by the check above
    function draw() {
      ctx2d.clearRect(0, 0, canvas.width, canvas.height);
      ctx2d.fillStyle = "rgba(255, 255, 255, 0.8)";
      stars.forEach((s) => {
        ctx2d.beginPath();
        ctx2d.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx2d.fill();
        s.y -= s.speed;
        if (s.y < 0) {
          s.y = canvas.height + s.radius;
          s.x = Math.random() * canvas.width;
        }
      });
      requestAnimationFrame(draw);
    }

    draw();

    return () => {
      window.removeEventListener("resize", resize);
    };
  }, []);

  const filteredDots = useMemo(
    () => filterDotsByGlobeFilters(dots, filters),
    [dots, filters],
  );

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-10 bg-[var(--background)] flex items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading the globe…</p>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-0 bg-[var(--background)]">
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <canvas
          className="absolute inset-0"
          id="starfield"
          aria-hidden="true"
        />
      </div>
      <AuroraBackdrop />
      <CineGlobe
        dots={filteredDots}
        activeCategory={activeCategory}
        externalOverlayOpen={filterDrawerOpen}
        inspectorLoading={isFetching}
      />

      {/* Top HUD row: corner triggers flank the top-center LIVE badge. One
          flex row keeps the badge aligned with the corner buttons and
          guarantees zero overlap at narrow and desktop viewports alike. */}
      <div className="pointer-events-none fixed inset-x-0 top-6 z-50 flex items-center justify-between gap-3 px-6">
        {/* Top-left: Sidebar trigger + Abhinayam brand slot linking home.
            Only the emblem renders below `sm` — on narrower viewports the
            centered LIVE badge needs the clearance, so the full lockup
            (emblem + wordmark) only appears from `sm` up (mirrors AppShell's
            brand pattern). */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          {iconButton(<Menu className="w-5 h-5" />, "aria-label=Open menu")}
          <Link
            to="/"
            aria-label="Abhinayam home"
            className="flex items-center rounded-lg transition-opacity hover:opacity-80"
          >
            <AbhinayamLogo variant="icon" className="h-7 w-7 sm:hidden" />
            <AbhinayamLogo variant="full" className="hidden h-7 w-auto sm:block" />
          </Link>
        </div>

        <GlobeLiveBadge
          className="shrink-0"
          count={globe?.totalCount ?? dots.length}
          loading={isFetching}
        />

        {/* Top-right: Search + Profile corner triggers */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          {iconButton(<Search className="w-5 h-5" />, "aria-label=Search")}
          <ProfileDropdown />
        </div>
      </div>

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
            className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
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
                "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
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
    </div>
  );
}
