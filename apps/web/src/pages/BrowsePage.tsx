import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Star, ArrowRight, Plus } from "lucide-react";
import {
  parseMediaGlobeResponse,
  type MediaGlobeDotDTO,
  type MediaGlobeResponseDTO,
} from "@cine-verse/contracts";
import { AbhinayamLogo } from "../components/AbhinayamLogo";
import { ProfileDropdown } from "../components/hud/ProfileDropdown";
import { SpotlightHero, type SpotlightHeroItem } from "../components/browse/SpotlightHero";
import { PlatformMarquee } from "../components/browse/PlatformMarquee";
import {
  TrendingCarousel,
  type TrendingCarouselItem,
} from "../components/browse/TrendingCarousel";
import { PosterCardSkeleton } from "../components/ui/media-skeletons";
import { Skeleton } from "../components/ui/skeleton";
import { edgeGet } from "../lib/edge";
import { errorMessage } from "../lib/format";

/** Deterministic "trending" ordering: prioritize higher rating, then newer
 * titles, then alphabetical title as a stable tie-breaker. The deduplication
 * below prevents the same poster from appearing twice. */
function sortDotsForTrending(dots: MediaGlobeDotDTO[]): MediaGlobeDotDTO[] {
  const sorted = [...dots].sort((a, b) => {
    // Prioritize higher rating
    const ratingA = a.rating ?? -1;
    const ratingB = b.rating ?? -1;
    if (ratingA !== ratingB) return ratingB - ratingA;
    // Then newer year
    const yearA = a.year ?? 0;
    const yearB = b.year ?? 0;
    if (yearA !== yearB) return yearB - yearA;
    // Then title asc as stable tie-breaker
    return a.title.localeCompare(b.title);
  });

  // Deduplicate by normalized title (case-insensitive) keeping first occurrence
  const seen = new Set<string>();
  return sorted.filter((dot) => {
    const normalized = dot.title.toLowerCase().trim();
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
}

function toTrendingItem(dot: MediaGlobeDotDTO): TrendingCarouselItem {
  return {
    id: dot.id,
    title: dot.title,
    posterUrl: dot.posterUrl,
    year: dot.year,
    rating: dot.rating,
    kind: dot.category,
    country: dot.countryCode,
  };
}

function toSpotlightItem(dot: MediaGlobeDotDTO): SpotlightHeroItem {
  return {
    id: dot.id,
    title: dot.title,
    posterUrl: dot.posterUrl,
    // Globe dots carry no backdrop/synopsis; SpotlightHero degrades to a
    // blurred ambient poster layer until a backdrop-aware endpoint lands.
    backdropUrl: null,
    synopsis: null,
    rating: dot.rating,
    year: dot.year,
    kind: dot.category,
    country: dot.countryCode,
  };
}

const RAIL_LIMIT = 60;

function groupByKind(dots: TrendingCarouselItem[]): {
  movies: TrendingCarouselItem[];
  series: TrendingCarouselItem[];
  anime: TrendingCarouselItem[];
} {
  return dots.reduce(
    (acc, dot) => {
      if (dot.kind === "movie") acc.movies.push(dot);
      else if (dot.kind === "tv") acc.series.push(dot);
      else if (dot.kind === "anime") acc.anime.push(dot);
      return acc;
    },
    {
      movies: [] as TrendingCarouselItem[],
      series: [] as TrendingCarouselItem[],
      anime: [] as TrendingCarouselItem[],
    },
  );
}

export function BrowsePage() {
  const {
    data: globe,
    isLoading,
    error,
  } = useQuery<MediaGlobeResponseDTO>({
    // Shares HomePage's ["media-globe", "all"] cache entry so navigating
    // between the globe and /browse is instant on a warm cache.
    queryKey: ["media-globe", "all"],
    queryFn: ({ signal }) =>
      edgeGet<unknown>("media-globe", { category: "all", limit: 300 }, signal).then(
        (body) => parseMediaGlobeResponse(body),
      ),
    placeholderData: keepPreviousData,
  });

  const [activeProvider, setActiveProvider] = useState<string | null>(null);

  const ranked = useMemo(() => sortDotsForTrending(globe?.dots ?? []), [globe]);
  const featured = ranked[0];
  const railItems = useMemo(
    () => ranked.slice(0, RAIL_LIMIT).map(toTrendingItem),
    [ranked],
  );
  const grouped = useMemo(() => groupByKind(railItems), [railItems]);

  // Filter rail items by selected provider (placeholder: show all when no provider selected)
  const filteredRailItems = useMemo(() => {
    if (!activeProvider) return railItems;
    // TODO: filter by provider when provider data is available
    return railItems;
  }, [railItems, activeProvider]);

  return (
    <div className="app-background min-h-screen w-full">
      {/* Public discovery header: brand links home, profile menu on the right. */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-[var(--glass-bg)] backdrop-blur-md">
        <div className="mx-auto flex h-[72px] w-full max-w-[1480px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/" className="flex shrink-0 items-center" aria-label="Abhinayam home">
              <span className="min-[420px]:hidden">
                <AbhinayamLogo variant="icon" className="h-8 w-8" />
              </span>
              <span className="hidden min-[420px]:block">
                <AbhinayamLogo variant="full" className="h-7 w-auto" />
              </span>
            </Link>
            <span aria-hidden="true" className="h-5 w-px shrink-0 bg-[var(--border)]" />
            <Link
              to="/"
              className="truncate rounded-lg px-2 py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Globe
            </Link>
          </div>
          <ProfileDropdown />
        </div>
      </header>

      {isLoading ? (
        <div className="mx-auto w-full max-w-[1480px] px-4 pb-16 sm:px-6 lg:px-8" role="status" aria-busy="true">
          <span className="sr-only">Loading browse…</span>
          <Skeleton className="mt-6 h-[420px] w-full rounded-2xl md:h-[480px]" />
        </div>
      ) : error || !featured ? (
        <div className="panel mx-auto mt-16 max-w-xl p-8 text-center">
          <p className="text-destructive">
            {error ? errorMessage(error) : "The catalog is empty right now."}
          </p>
          <Link to="/" className="button-secondary mt-5">
            ← Back to the globe
          </Link>
        </div>
      ) : (
        <main className="mx-auto w-full max-w-[1480px] px-4 pb-20 sm:px-6 lg:px-8">
          {/* --- Full-bleed cinematic hero banner --- */}
          {featured && (
            <section className="relative mb-8 rounded-2xl overflow-hidden md:rounded-none md:mx-0 md:w-full md:h-[420px] lg:h-[520px]">
              {/* Background backlot backdrop (use poster since globe dots have no backdropUrl) */}
              {featured.posterUrl ? (
                <img
                  src={featured.posterUrl}
                  alt=""
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
                  onError={() => {}}
                />
              ) : (
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-br from-secondary/60 via-background to-background dark:from-secondary/40"
                />
              )}

              {/* Dark gradient scrims for text readability */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-l from-black/40 via-transparent to-transparent" />

              {/* Hero content overlay */}
              <div className="relative z-10 inset-0 flex flex-col md:flex-row md:items-center md:gap-10 md:p-10 lg:gap-14 lg:p-12">
                <div className="flex-1">
                  <h2 className="mt-4 text-3xl font-bold tracking-tight text-foreground md:text-5xl lg:text-6xl">
                    {featured.title}
                  </h2>

                  {/* Meta pills: rating, year, kind, country */}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {featured.rating != null && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background/60 px-2.5 py-1 text-xs font-medium">
                        <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />{featured.rating.toFixed(1)}
                      </span>
                    )}
                    {featured.year != null && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background/60 px-2.5 py-1 text-xs font-medium">
                        {featured.year}
                      </span>
                    )}
                    {featured.category && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background/60 px-2.5 py-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {featured.category}
                      </span>
                    )}
                    {featured.countryCode ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background/60 px-2.5 py-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {featured.countryCode.toUpperCase()}
                      </span>
                    ) : null}
                  </div>

                  {featured.posterUrl && (
                    <p className="mt-4 line-clamp-3 max-w-prose text-sm leading-relaxed text-muted-foreground sm:text-base">
                      {featured.title}
                    </p>
                  )}

                  <div className="mt-6 flex flex-wrap gap-2">
                    <Link
                      to={`/media/${featured.id}`}
                      className="group inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      View details
                      <ArrowRight className="size-4 transition-transform motion-safe:group-hover/cta:translate-x-0.5" aria-hidden="true" />
                    </Link>
                    <button
                      onClick={() => {}}
                      className="group inline-flex items-center gap-2 rounded-lg border border-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                      aria-label="Add to watchlist">
                      <Plus className="size-4 transition-transform motion-safe:group-hover/cta:translate-x-0.5" aria-hidden="true" /> Watchlist
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Streaming platform pills */}
          <section aria-label="Streaming platforms" className="mt-8">
            <h2 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wider">
              Streaming platforms in your catalog
            </h2>
            <PlatformMarquee
              activeProvider={activeProvider}
              onSelectProvider={setActiveProvider}
            />
          </section>

          {/* --- Horizontal content rails --- */}
          <section aria-label="Content rails" className="space-y-12">
            {/* Trending Now rail - Movies */}
            <div>
              <h2 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wider">
                Trending Now
              </h2>
              <TrendingCarousel
                items={grouped.movies}
                heading="Trending Now"
                subheading={`Top ${grouped.movies.length} movies`}
              />
            </div>

            {/* Top Series rail */}
            <div>
              <h2 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wider">
                Top Series
              </h2>
              <TrendingCarousel
                items={grouped.series}
                heading="Top Series"
                subheading={`Top ${grouped.series.length} series`}
              />
            </div>

            {/* Top Anime rail */}
            <div>
              <h2 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wider">
                Top Anime
              </h2>
              <TrendingCarousel
                items={grouped.anime}
                heading="Top Anime"
                subheading={`Top ${grouped.anime.length} anime`}
              />
            </div>
          </section>
        </main>
      )}
    </div>
  );
}