"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Menu, Filter, Search, User } from "lucide-react";
import { edgeGet } from "@/lib/edge";
import { cn } from "@/lib/utils";
import type { GlobeDot } from "@/components/globe/globeDots";
import { CineGlobe } from "@/components/globe/CineGlobe";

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
  const { data: dots = [], isLoading, error } = useQuery<GlobeDot[]>({
    queryKey: ["media-globe", activeCategory],
    queryFn: ({ signal }) =>
      edgeGet<{ dots: GlobeDot[] }>(
        "media-globe",
        { category: activeCategory, limit: 300 },
        signal,
      ).then((body) => body.dots ?? []),
  });

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-10 bg-[var(--background)] flex items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading the globe…</p>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-0 bg-[var(--background)]">
      <CineGlobe dots={dots} activeCategory={activeCategory} />

      {/* Top-left: Menu + Filter corner triggers */}
      <div className="fixed top-6 left-6 z-50 flex items-center gap-2">
        {iconButton(<Menu className="w-5 h-5" />, "aria-label=Open menu")}
        {iconButton(<Filter className="w-5 h-5" />, "aria-label=Filters")}
      </div>

      {/* Top-right: Search + Profile corner triggers */}
      <div className="fixed top-6 right-6 z-50 flex items-center gap-2">
        {iconButton(<Search className="w-5 h-5" />, "aria-label=Search")}
        {iconButton(<User className="w-5 h-5" />, "aria-label=Profile")}
      </div>

      {/* Bottom-center: Category Dock (interim chips until the 21st.dev dock lands) */}
      <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-3">
        <div
          className="panel px-3 py-2 flex flex-wrap items-center gap-1.5 text-xs"
          aria-label="Category dock"
        >
          <span className="text-muted-foreground">Category:</span>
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

      {error && (
        <div className="fixed bottom-6 left-6 z-50 panel p-4 text-sm text-destructive">
          Globe data unavailable: {(error as Error)?.message ?? "Unknown error"}
        </div>
      )}
    </div>
  );
}
