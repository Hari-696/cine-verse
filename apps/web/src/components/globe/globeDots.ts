/**
 * Globe dot payload and per-category styling.
 *
 * Dots are color-coded by media category so the globe reads at a glance:
 * movies are amber/gold, series are cyan/blue, anime are rose/magenta.
 */

export interface GlobeDot {
  id: string;
  title: string;
  category: "movie" | "tv" | "anime";
  posterUrl: string | null;
  countryCode: string;
  lat: number;
  lng: number;
  rating: number | null;
  year: number | null;
}

export type GlobeCategory = "all" | "movie" | "tv" | "anime";

export const GLOBE_CATEGORY_COLORS: Readonly<Record<GlobeDot["category"], string>> = Object.freeze({
  movie: "#f59e0b",
  tv: "#22d3ee",
  anime: "#f472b6",
});

export const GLOBE_CATEGORY_LABELS: Readonly<Record<GlobeDot["category"], string>> = Object.freeze({
  movie: "Movie",
  tv: "Series",
  anime: "Anime",
});

/** Tailwind category-badge classes: light mode deep text on soft fill, dark mode bright text on translucent fill. */
export function GLOBE_CATEGORY_BADGE(category: GlobeDot["category"]): string {
  switch (category) {
    case "movie":
      return "bg-amber-500/10 text-amber-800 border border-amber-500/20 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/30";
    case "tv":
      return "bg-cyan-500/10 text-cyan-800 border border-cyan-500/20 dark:bg-cyan-500/20 dark:text-cyan-400 dark:border-cyan-500/30";
    case "anime":
      return "bg-rose-500/10 text-rose-800 border border-rose-500/20 dark:bg-rose-500/20 dark:text-rose-400 dark:border-rose-500/30";
  }
}
