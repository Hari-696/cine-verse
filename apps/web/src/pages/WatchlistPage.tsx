import { RANKS, RANK_DEFINITIONS, type Rank } from "@cine-verse/contracts";
import { useWatchlist } from "../hooks/useWatchlist";
import { WatchlistCard } from "../components/WatchlistCard";
import { WatchlistKanban } from "../components/WatchlistKanban";
import { RankBadge } from "../components/RankBadge";
import { useUiPreferences } from "../store/ui";
import { errorMessage } from "../lib/format";

const rankDescriptions: Record<Rank, string> = {
  1: "Your immediate, non-negotiable queue.",
  2: "Stories you are genuinely excited about.",
  3: "Solid choices for an open evening.",
  4: "Interesting, but not urgent.",
  5: "A pressure-free home for maybes.",
};

export function WatchlistPage() {
  const watchlist = useWatchlist();
  const compact = useUiPreferences((state) => state.compactWatchlist);
  const toggleCompact = useUiPreferences((state) => state.toggleCompactWatchlist);
  const view = useUiPreferences((state) => state.watchlistView);
  const setView = useUiPreferences((state) => state.setWatchlistView);
  const items = watchlist.data ?? [];
  const active = items.filter((item) => item.status === "active");
  const watched = items.filter((item) => item.status === "watched");

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-cyan">Your personal orbit</p>
          <h1 className="mt-2 text-3xl font-black tracking-[-0.04em] sm:text-4xl">Watchlist</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">Rank 1 is highest. When a deadline arrives, <span className="font-semibold text-soft">priority drops</span> one level—Rank 5 stays put.</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <span className="text-xs text-muted">{active.length} active · {watched.length} watched</span>
          <div className="flex rounded-lg border border-line bg-[#0d101b] p-1" role="group" aria-label="Watchlist view">
            <button
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${view === "list" ? "bg-accent/20 text-accent-bright" : "text-muted hover:text-white"}`}
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              List
            </button>
            <button
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${view === "kanban" ? "bg-accent/20 text-accent-bright" : "text-muted hover:text-white"}`}
              aria-pressed={view === "kanban"}
              onClick={() => setView("kanban")}
            >
              Kanban
            </button>
          </div>
          {view === "list" && (
            <button className="button-secondary text-xs" aria-pressed={compact} onClick={toggleCompact} title="Toggle compact cards">
              {compact ? "▦ Comfortable" : "▤ Compact"}
            </button>
          )}
        </div>
      </div>

      {watchlist.isLoading ? (
        <div className="grid gap-5 lg:grid-cols-2">{[1, 2, 3, 4].map((item) => <div key={item} className="panel h-56 animate-pulse bg-white/3" />)}</div>
      ) : watchlist.error ? (
        <div className="panel p-8 text-center"><p className="text-sm text-rose-300">{errorMessage(watchlist.error)}</p><button className="button-primary mt-4" onClick={() => void watchlist.refetch()}>Reload watchlist</button></div>
      ) : (
        <>
          {active.length === 0 && (
            <section className="panel mb-8 flex flex-col items-center px-6 py-10 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/25 bg-accent/10 text-2xl text-accent-bright">✦</span>
              <h2 className="mt-4 text-xl font-bold">Your next favorite is out there.</h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">Use the search bar above, then hover over or focus a result poster and select + to add it with its priority and watch details.</p>
            </section>
          )}

          <div className="space-y-10">
            {view === "kanban" ? (
              <WatchlistKanban items={active} compact={compact} />
            ) : (
              <>
                {RANKS.map((rank) => {
                  const rankItems = active.filter((item) => item.rank === rank);
                  const definition = RANK_DEFINITIONS.find((entry) => entry.rank === rank)!;
                  return (
                    <section key={rank} aria-labelledby={`rank-${rank}-heading`}>
                      <div className="mb-4 flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-3">
                          <RankBadge rank={rank} compact />
                          <div>
                            <h2 id={`rank-${rank}-heading`} className="font-bold">{definition.label}<span className="ml-2 text-xs font-medium text-muted">{rankItems.length}</span></h2>
                            <p className="mt-0.5 text-xs text-muted">{rankDescriptions[rank]}</p>
                          </div>
                        </div>
                        <span className="text-[11px] text-muted">{rank === 5 ? "No deadline" : `${definition.defaultDecayDays}-day default · priority drops`}</span>
                      </div>
                      {rankItems.length ? (
                        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                          {rankItems.map((item) => <WatchlistCard key={item.id} item={item} compact={compact} />)}
                        </div>
                      ) : (
                        <p className="rounded-xl border border-dashed border-line/70 px-4 py-5 text-center text-xs text-muted">No active titles at Rank {rank}.</p>
                      )}
                    </section>
                  );
                })}
              </>
            )}

            {watched.length > 0 && (
              <section aria-labelledby="watched-heading">
                <div className="mb-4 flex items-center gap-3 border-b border-line pb-4">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-400/10 text-sm text-emerald-300">✓</span>
                  <div><h2 id="watched-heading" className="font-bold">Watched</h2><p className="mt-0.5 text-xs text-muted">Finished stories. Restore any title to make it active again.</p></div>
                </div>
                <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                  {watched.map((item) => <WatchlistCard key={item.id} item={item} compact={compact} />)}
                </div>
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}
