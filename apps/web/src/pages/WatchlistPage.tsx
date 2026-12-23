import { useWatchlist } from "../hooks/useWatchlist";
import { WatchlistKanban } from "../components/WatchlistKanban";
import { WatchlistPosterGrid } from "../components/WatchlistPosterGrid";
import { AppEmptyState } from "../components/app-empty-state";
import { useUiPreferences } from "../store/ui";
import { errorMessage } from "../lib/format";
import { MotionBreadcrumb } from "../components/ui/motion-breadcrumb";
import { Bookmark } from "lucide-react";

export function WatchlistPage() {
  const watchlist = useWatchlist();
  const view = useUiPreferences((state) => state.watchlistView);
  const setView = useUiPreferences((state) => state.setWatchlistView);
  const items = watchlist.data ?? [];
  const active = items.filter((item) => item.status === "active");
  const watched = items.filter((item) => item.status === "watched");

  const breadcrumbItems = [
    {
      label: "Watchlist",
      href: "/watchlist",
      icon: <Bookmark className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div>
      {/* Motion Breadcrumb */}
      <div className="mx-auto max-w-[1480px] px-4 sm:px-6 lg:px-8 pb-4">
        <MotionBreadcrumb items={breadcrumbItems} maxVisibleItems={5} />
      </div>

      <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Your personal orbit</p>
          <h1 className="mt-2 text-3xl font-black tracking-[-0.04em] sm:text-4xl">Watchlist</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Rank 1 is highest. When a deadline arrives, <span className="font-semibold text-muted-foreground">priority drops</span> one level—Rank 5 stays put.</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <span className="text-xs text-muted-foreground">{active.length} active · {watched.length} watched</span>
          <div className="flex rounded-lg border border-border bg-card p-1" role="group" aria-label="Watchlist view">
            <button
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${view === "grid" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"}`}
              aria-pressed={view === "grid"}
              onClick={() => setView("grid")}
            >
              Grid
            </button>
            <button
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${view === "kanban" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"}`}
              aria-pressed={view === "kanban"}
              onClick={() => setView("kanban")}
            >
              Kanban
            </button>
          </div>
        </div>
      </div>

      {watchlist.isLoading ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 sm:gap-x-3.5 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 justify-items-center">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((item) => (
            <div key={item} className="max-w-[175px]">
              <div className="aspect-[2/3] w-full animate-pulse rounded-lg bg-muted" />
              <div className="mt-3 h-3 w-4/5 animate-pulse rounded bg-border" />
              <div className="mt-2 h-2 w-3/5 animate-pulse rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : watchlist.error ? (
        <div className="panel p-8 text-center"><p className="text-sm text-destructive">{errorMessage(watchlist.error)}</p><button className="button-primary mt-4" onClick={() => void watchlist.refetch()}>Reload watchlist</button></div>
      ) : (
        <>
          {active.length === 0 && watched.length === 0 && (
            <AppEmptyState
              title="Your watchlist is empty"
              description="Use the search bar above, then hover over or focus a result poster and select + to add it with its priority and watch details."
              onRetry={() => {}}
            />
          )}

          <div className="space-y-10">
            {view === "kanban" ? (
              <WatchlistKanban items={active} />
            ) : (
              <WatchlistPosterGrid items={items} />
            )}
          </div>
        </>
      )}
    </div>
  );
}