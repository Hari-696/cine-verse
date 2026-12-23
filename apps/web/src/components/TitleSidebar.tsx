import { useState } from "react";
import {
  parseRank,
  RANKS,
  RANK_LABELS,
  type Rank,
  type MediaDetailDTO,
} from "@cine-verse/contracts";
import { useWatchlist, useWatchlistAction } from "../hooks/useWatchlist";
import { useWatchlistEntryEditor } from "../hooks/useWatchlistEntryEditor";
import { Poster } from "./Poster";
import { AppCombobox } from "./ui/combobox";
import { editorMediaFromDetail } from "../lib/watchlist-entry";
import { LiquidButton } from "./ui/liquid-glass-button";
import {
  errorMessage,
  formatDate,
  formatMediaTypeLabel,
  formatRuntime,
} from "../lib/format";

interface TitleSidebarProps {
  item: MediaDetailDTO;
  onWatchNow: () => void;
}

function statusLabel(status: string | null): string | null {
  if (!status) return null;
  const labels: Record<string, string> = {
    RELEASING: "Airing",
    FINISHED: "Finished",
    NOT_YET_RELEASED: "Upcoming",
    PAUSED: "Paused",
    CANCELLED: "Cancelled",
    HIATUS: "Hiatus",
  };
  return labels[status] ?? status.replaceAll("_", " ").toLowerCase();
}

export function TitleSidebar({ item, onWatchNow }: TitleSidebarProps) {
  const watchlist = useWatchlist();
  const action = useWatchlistAction();
  const editor = useWatchlistEntryEditor();
  const [rankError, setRankError] = useState<string | null>(null);

  const watchlistItem = watchlist.data?.find((entry) => entry.mediaId === item.id);
  const membership = editor.membership(item.id);
  const currentRank = watchlistItem?.rank ?? 3;
  const runtime = formatRuntime(item.runtimeMinutes);
  const totalEpisodes = item.totalEpisodes;
  const airingStatus = statusLabel(item.status);
  const editorMedia = editorMediaFromDetail(item);

  async function changeRank(nextRank: Rank) {
    setRankError(null);
    if (!watchlistItem) return;
    try {
      await action.mutateAsync({
        type: "rank",
        mediaId: watchlistItem.mediaId,
        rank: nextRank,
      });
    } catch (reason) {
      setRankError(errorMessage(reason));
    }
  }

  const tmdbLink = item.tmdbId
    ? `https://www.themoviedb.org/${item.tmdbMediaKind ?? "movie"}/${item.tmdbId}`
    : null;
  const anilistLink = item.anilistId
    ? `https://anilist.co/anime/${item.anilistId}`
    : null;

  return (
    <aside className="min-w-0 lg:w-[260px] lg:self-start lg:sticky lg:top-24">
      <div className="mx-auto w-full max-w-[260px] lg:mx-0">
        <div className="poster-action-host relative overflow-hidden rounded-2xl bg-muted shadow-2xl shadow-black/45">
          <Poster
            title={item.title}
            url={item.posterUrl}
            className="aspect-[2/3] w-full"
          />
        </div>

        <div className="mt-4 flex gap-2">
          <button type="button" className="button-primary flex-1" onClick={onWatchNow}>
            ▶ Watch Now
          </button>
          <LiquidButton
            variant="default"
            size="icon"
            className="h-10 w-10 shrink-0"
            aria-label={
              membership === "unknown"
                ? "Watchlist status unavailable"
                : `Add ${item.title} to watchlist`
            }
            disabled={membership === "unknown"}
            onClick={() => void editor.openEntry(editorMedia)}
          >
            +
          </LiquidButton>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {tmdbLink && (
            <a
              href={tmdbLink}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-border bg-muted px-3 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
            >
              TMDB
            </a>
          )}
          {anilistLink && (
            <a
              href={anilistLink}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-border bg-muted px-3 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
            >
              AL
            </a>
          )}
        </div>

        <section className="mt-5 rounded-2xl border border-border bg-muted p-4">
          <h2 className="text-sm font-bold text-muted-foreground mb-4">Info</h2>
          <dl className="space-y-3">
            {watchlistItem && (
              <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-sm">
                <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  Priority Rank
                </dt>
                <dd className="col-span-2">
                  <AppCombobox
                    items={RANKS.map((rank) => ({
                      label: `R${rank} ${RANK_LABELS[rank]}`,
                      value: String(rank),
                    }))}
                    value={String(currentRank)}
                    onValueChange={(next) =>
                      changeRank(parseRank(Number(next)))
                    }
                    searchable={false}
                    aria-label="Watchlist priority"
                    disabled={action.isPending}
                  />
                </dd>
              </div>
            )}
            <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-sm">
              <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Type
              </dt>
              <dd className="col-span-2 text-sm text-zinc-500 dark:text-zinc-400">
                {formatMediaTypeLabel(
                  item.kind,
                  item.is_anime_movie,
                  item.originCountries,
                  item.originalLanguage,
                  item.genres,
                )}
              </dd>
              <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                {item.kind === "movie" ? "Runtime" : "Episodes"}
              </dt>
              <dd className="col-span-2 text-sm text-zinc-500 dark:text-zinc-400">
                {item.kind === "movie"
                  ? runtime ?? "Not listed"
                  : totalEpisodes ?? "Not listed"}
              </dd>
              <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Status
              </dt>
              <dd className="col-span-2 text-sm text-zinc-500 dark:text-zinc-400">
                {airingStatus ?? "Not listed"}
              </dd>
              <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Release Date
              </dt>
              <dd className="col-span-2 text-sm text-zinc-500 dark:text-zinc-400">
                {formatDate(item.releaseDate)}
              </dd>
              {watchlistItem?.startDate && (
                <>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Start Date
                  </dt>
                  <dd className="col-span-2 text-sm text-zinc-500 dark:text-zinc-400">
                    {formatDate(watchlistItem.startDate)}
                  </dd>
                </>
              )}
              {watchlistItem?.endDate && (
                <>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    End Date
                  </dt>
                  <dd className="col-span-2 text-sm text-zinc-500 dark:text-zinc-400">
                    {formatDate(watchlistItem.endDate)}
                  </dd>
                </>
              )}
              <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Country / Language
              </dt>
              <dd className="col-span-2 text-sm text-zinc-500 dark:text-zinc-400">
                {[
                  ...item.originCountries,
                  item.originalLanguage
                    ? item.originalLanguage.toUpperCase()
                    : null,
                ]
                  .filter(Boolean)
                  .join(" / ") || "Not listed"}
              </dd>
              <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Studios / Directors
              </dt>
              <dd className="col-span-2 text-sm text-zinc-500 dark:text-zinc-400 line-clamp-2">
                {item.studios.join(", ") || "Not listed"}
              </dd>
              <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Genres
              </dt>
              <dd className="col-span-2 text-sm text-zinc-500 dark:text-zinc-400">
                {item.genres.join(", ") || "Not listed"}
              </dd>
            </div>
          </dl>
        </section>

        {rankError && (
          <p className="mt-3 text-xs leading-relaxed text-destructive" role="alert">
            {rankError}
          </p>
        )}
      </div>
    </aside>
  );
}
