import { RANKS, RANK_DEFINITIONS, type Rank } from "@cine-verse/contracts";
import type { WatchlistItemWithAliases } from "../lib/mappers";
import { RankBadge } from "./RankBadge";
import { WatchlistPosterCard } from "./WatchlistPosterCard";

const rankDescriptions: Record<Rank, string> = {
  1: "Your immediate, non-negotiable queue.",
  2: "Stories you are genuinely excited about.",
  3: "Solid choices for an open evening.",
  4: "Interesting, but not urgent.",
  5: "A pressure-free home for maybes.",
};

interface WatchlistPosterGridProps {
  items: WatchlistItemWithAliases[];
}

export function WatchlistPosterGrid({ items }: WatchlistPosterGridProps) {
  const active = items.filter((item) => item.status === "active");
  const watched = items.filter((item) => item.status === "watched");

  return (
    <div className="space-y-12">
      {RANKS.map((rank) => {
        const rankItems = active.filter((item) => item.rank === rank);
        if (rankItems.length === 0) return null;
        const definition = RANK_DEFINITIONS.find((entry) => entry.rank === rank)!;

        return (
          <section key={rank} aria-labelledby={`poster-rank-${rank}-heading`}>
            <div className="mb-4 flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <RankBadge rank={rank} compact />
                <div className="min-w-0">
                  <h2
                    id={`poster-rank-${rank}-heading`}
                    className="text-sm font-bold tracking-[-0.01em] text-foreground"
                  >
                    {definition.label}
                    <span className="ml-2 text-xs font-medium text-muted-foreground">
                      {rankItems.length}
                    </span>
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">{rankDescriptions[rank]}</p>
                </div>
              </div>
              <p className="shrink-0 text-[10px] font-medium uppercase tracking-[0.09em] text-muted-foreground">
                {rank === 5
                  ? "Never decays"
                  : `${definition.defaultDecayDays}-day default · priority drops`}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 sm:gap-x-3.5 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 justify-items-center">
              {rankItems.map((item) => (
                <WatchlistPosterCard key={item.id} item={item} />
              ))}
            </div>
          </section>
        );
      })}

      {watched.length > 0 && (
        <section aria-labelledby="poster-watched-heading">
          <div className="mb-4 flex items-center gap-3 border-b border-border pb-4">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-400/10 text-sm text-emerald-300">
              ✓
            </span>
            <div>
              <h2 id="poster-watched-heading" className="text-sm font-bold text-foreground">
                Watched
                <span className="ml-2 text-xs font-medium text-muted-foreground">{watched.length}</span>
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Finished stories. Restore any title to make it active again.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 sm:gap-x-3.5 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 justify-items-center">
            {watched.map((item) => (
              <WatchlistPosterCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
