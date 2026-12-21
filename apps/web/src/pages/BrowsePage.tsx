import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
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
import { PageScrollProgress } from "../components/media/MediaActionsBar";
import { PosterCardSkeleton } from "../components/ui/media-skeletons";
import { Skeleton } from "../components/ui/skeleton";
import { edgeGet } from "../lib/edge";
import { errorMessage } from "../lib/format";

/** Deterministic "trending" ordering across the globe catalog: rating desc
 *  (titles without a rating sink to the bottom), then year desc, then title
 *  asc as a stable tie-breaker. Mirrors the app's relevance-first ranking
 *  discipline without inventing new engagement data. */
function sortDotsForTrending(dots: MediaGlobeDotDTO[]): MediaGlobeDotDTO[] {
  return [...dots].sort((a, b) => {
    const ratingA = a.rating ?? -1;
    const ratingB = b.rating ?? -1;
    if (ratingA !== ratingB) return ratingB - ratingA;
    const yearA = a.year ?? 0;
    const yearB = b.year ?? 0;
    if (yearA !== yearB) return yearB - yearA;
    return a.title.localeCompare(b.title);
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
    rating: dot.rating,
    year: dot.year,
    kind: dot.category,
    country: dot.countryCode,
  };
}

const RAIL_LIMIT = 60;

function BrowseSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1480px] px-4 pb-16 sm:px-6 lg:px-8" role="status" aria-busy="true">
      <span className="sr-only">Loading browse…</span>
      <Skeleton className="mt-6 h-[420px] w-full rounded-2xl md:h-[480px]" />
      <div className="mt-10 flex flex-col gap-3">
        <Skeleton className="h-4 w-32 rounded" />
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-10 w-40 shrink-0 rounded-full" />
          ))}
        </div>
      </div>
      <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }, (_, index) => (
          <PosterCardSkeleton key={index} />
        ))}
      </div>
    </div>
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

  const ranked = useMemo(() => sortDotsForTrending(globe?.dots ?? []), [globe]);
  const featured = ranked[0];
  const railItems = useMemo(
    () => ranked.slice(0, RAIL_LIMIT).map(toTrendingItem),
    [ranked],
  );

  return (
    <div className="app-background min-h-screen w-full">
      <PageScrollProgress />
      {/* Public discovery header: brand links home, profile menu on the right.
          Mirrors the AppShell brand pattern (icon below 420px, full lockup above). */}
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
        <BrowseSkeleton />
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
          <SpotlightHero item={toSpotlightItem(featured)} className="mt-6" />
          <section aria-label="Streaming platforms" className="mt-12">
            <h2 className="mb-3 text-sm font-medium text-muted-foreground">
              Streaming platforms in your catalog
            </h2>
            <PlatformMarquee />
          </section>
          <section aria-label="Trending titles" className="mt-12">
            <TrendingCarousel
              items={railItems}
              heading="Trending Now"
              subheading={`Top ${railItems.length} titles across movies, series, and anime`}
            />
          </section>
        </main>
      )}
    </div>
  );
}