import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

interface MediaSkeletonProps {
  className?: string;
}

/**
 * Vertical poster card placeholder: a 2:3 poster block with a title line and
 * a meta line beneath it. Matches the poster-card proportions used across
 * the globe popover, country drawer, and watchlist grids so real content can
 * swap in without layout shift.
 */
export function PosterCardSkeleton({ className }: MediaSkeletonProps) {
  return (
    <div className={cn("flex w-full flex-col", className)}>
      <Skeleton className="aspect-[2/3] w-full rounded-lg" />
      <div className="mt-2 flex w-full flex-col gap-1.5">
        <Skeleton className="h-3.5 w-3/4 rounded" />
        <Skeleton className="h-3 w-1/2 rounded" />
      </div>
    </div>
  );
}

/**
 * Poster grid placeholder for the Country Inspector drawer body: six compact
 * poster cards laid out in the drawer's responsive 2/3/4-column grid.
 */
export function CountryDrawerSkeleton({ className }: MediaSkeletonProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4",
        className,
      )}
    >
      {Array.from({ length: 6 }, (_, index) => (
        <PosterCardSkeleton key={index} />
      ))}
    </div>
  );
}

/**
 * Full-page placeholder for /media/:id that mirrors the real TitlePage
 * layout: a horizontal hero banner, a poster column overlapping its bottom
 * edge, and a title/meta/tab-content column beside it. Rendered directly in
 * the page's normal scroll flow while the detail query is loading.
 */
export function TitleDetailSkeleton({ className }: MediaSkeletonProps) {
  return (
    <div className={cn("pb-12", className)} role="status" aria-busy="true">
      <span className="sr-only">Loading title…</span>
      <Skeleton className="h-56 w-full rounded-none sm:h-72 md:h-80" />
      <div className="mx-auto grid max-w-[1480px] gap-8 px-4 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12 lg:px-8">
        <Skeleton className="-mt-20 aspect-[2/3] w-full max-w-[260px] rounded-2xl lg:-mt-24" />
        <div className="min-w-0 pt-4 sm:pt-5">
          <Skeleton className="h-10 w-2/3 max-w-2xl rounded-xl" />
          <Skeleton className="mt-3 h-4 w-1/2 rounded" />
          <Skeleton className="mt-5 h-64 rounded-2xl sm:h-80" />
        </div>
      </div>
    </div>
  );
}
