"use client";

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { countryCoordsForCode } from "@/data/countryCoords";
import type { GlobeDot } from "./globeDots";
import { GLOBE_CATEGORY_BADGE, GLOBE_CATEGORY_LABELS } from "./globeDots";
import {
  Drawer,
  DrawerDescription,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
} from "@/components/ui/drawer";
import { CountryDrawerSkeleton } from "@/components/ui/media-skeletons";

const INSPECTOR_CATEGORIES: {
  label: string;
  value: "all" | GlobeDot["category"];
}[] = [
  { label: "All", value: "all" },
  { label: "Movies", value: "movie" },
  { label: "Series", value: "tv" },
  { label: "Anime", value: "anime" },
];

interface CountryInspectorDrawerProps {
  open: boolean;
  /** ISO-3166 alpha-2 code of the inspected country, or null when closed. */
  countryCode: string | null;
  /** All dots loaded for the globe's active category. */
  dots: GlobeDot[];
  /** When true, the drawer body renders a skeleton grid while titles load. */
  loading?: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Country Inspector — a bottom drawer that opens when a country polygon is
 * clicked on the globe or when "More from {country}" is pressed inside a
 * PosterPopover. Peeks at 340px (snapPoints) with sequential snap so users
 * can drag/swipe up to full height, then browse that country's loaded titles
 * through compact category filter pills into a poster grid that links
 * straight to /media/:id.
 */
export function CountryInspectorDrawer({
  open,
  countryCode,
  dots,
  loading = false,
  onOpenChange,
}: CountryInspectorDrawerProps) {
  const [category, setCategory] = useState<"all" | GlobeDot["category"]>("all");

  const country = countryCode ? countryCoordsForCode(countryCode) : null;

  const countryDots = useMemo(() => {
    if (!countryCode) return [] as GlobeDot[];
    const code = countryCode.trim().toUpperCase();
    return dots.filter(
      (dot) => dot.countryCode.trim().toUpperCase() === code,
    );
  }, [dots, countryCode]);

  const visibleDots = useMemo(
    () =>
      category === "all"
        ? countryDots
        : countryDots.filter((dot) => dot.category === category),
    [countryDots, category],
  );

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      position="bottom"
      snapPoints={["340px", 1]}
      snapToSequentialPoints
    >
      <DrawerPopup showBar showCloseButton>
        <DrawerHeader>
          <DrawerTitle>
            {country?.name ?? countryCode?.toUpperCase() ?? "Country"}
          </DrawerTitle>
          <DrawerDescription>
            {visibleDots.length}{" "}
            {visibleDots.length === 1 ? "title" : "titles"}
          </DrawerDescription>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {INSPECTOR_CATEGORIES.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={category === item.value}
                onClick={() => setCategory(item.value)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                  category === item.value
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </DrawerHeader>
        <DrawerPanel>
          {loading ? (
            <CountryDrawerSkeleton />
          ) : visibleDots.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No titles from this country in the current filter.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {visibleDots.map((dot) => (
                <Link
                  key={dot.id}
                  to={`/media/${dot.id}`}
                  className="group flex flex-col overflow-hidden rounded-lg border border-zinc-900/10 bg-white/60 transition-colors hover:border-zinc-900/30 dark:border-white/10 dark:bg-white/5 dark:hover:border-white/30"
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden bg-zinc-900/5 dark:bg-zinc-50/5">
                    {dot.posterUrl ? (
                      <img
                        src={dot.posterUrl}
                        alt={dot.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-zinc-500 dark:text-zinc-400">
                        No poster
                      </div>
                    )}
                    <span
                      className={cn(
                        "absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold shadow-sm",
                        GLOBE_CATEGORY_BADGE(dot.category),
                      )}
                    >
                      <span aria-hidden="true">•</span>
                      {GLOBE_CATEGORY_LABELS[dot.category]}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5 p-2">
                    <span className="line-clamp-1 text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {dot.title}
                    </span>
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                      {dot.year ?? "—"}
                      {dot.rating !== null && ` · ${dot.rating.toFixed(1)}`}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </DrawerPanel>
      </DrawerPopup>
    </Drawer>
  );
}
