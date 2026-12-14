import { formatDate, mediaKindLabel, errorMessage } from "../lib/format";
import { parseRank, RANKS, type Rank, type WatchlistItemDTO } from "@cine-verse/contracts";
import {
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import { useWatchlistAction, type WatchlistAction } from "../hooks/useWatchlist";
import { useWatchlistEntryEditor } from "../hooks/useWatchlistEntryEditor";
import { EpisodeProgressStrip } from "./EpisodeProgressStrip";
import { Poster } from "./Poster";
import { RankBadge } from "./RankBadge";
import { WatchlistPosterAction } from "./WatchlistPosterAction";
import { WatchNowModal } from "./WatchNowModal";

interface WatchlistCardProps {
  item: WatchlistItemDTO;
  compact: boolean;
  dragHandle?: ReactNode;
  overlay?: boolean;
}

function stopInteractiveEvent(
  event: ReactPointerEvent<HTMLElement> | ReactKeyboardEvent<HTMLElement>,
): void {
  const target = event.target;
  if (
    target instanceof Element &&
    target.closest("button, select, a, input")
  ) {
    event.stopPropagation();
  }
}

export function WatchlistCard({ item, compact, dragHandle, overlay = false }: WatchlistCardProps) {
  const action = useWatchlistAction();
  const editor = useWatchlistEntryEditor();
  const [error, setError] = useState<string | null>(null);
  const [watchNowOpen, setWatchNowOpen] = useState(false);
  const editorMedia = {
    id: item.mediaId,
    title: item.media.title,
    posterUrl: item.media.posterUrl,
    kind: item.media.kind,
    year: item.media.year,
    episodeCount: null,
    totalEpisodes: null,
    // Refresh series metadata so editing an older entry uses the aggregate
    // episode total across every main season rather than a stale single-season
    // value. Movies do not need a detail refresh.
    detailResolved: item.media.kind === "movie",
  };

  async function run(next: WatchlistAction) {
    setError(null);
    try {
      await action.mutateAsync(next);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return (
    <article
      className={`panel relative overflow-hidden ${compact ? "p-3" : "p-4"}`}
      onPointerDown={stopInteractiveEvent}
      onKeyDownCapture={stopInteractiveEvent}
    >
      <div className={`absolute inset-x-0 top-0 h-0.5 rank-stripe-${item.rank}`} />
      <div className="flex gap-4">
        <div className="poster-action-host relative shrink-0">
          <Link
            to={`/title/${item.mediaId}`}
            className="block"
            onPointerDown={stopInteractiveEvent}
          >
            <Poster title={item.media.title} url={item.media.posterUrl} className={`${compact ? "h-[104px] w-[72px]" : "h-[148px] w-[102px]"} rounded-xl`} />
          </Link>
          <WatchlistPosterAction
            media={editorMedia}
            disabled={overlay}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start justify-between gap-2">
            <RankBadge rank={item.rank} compact={compact} />
            <div className="flex items-center gap-1">
              {dragHandle}
              <button
                className="-mr-1 -mt-1 rounded-md px-1.5 py-0.5 text-lg leading-none text-muted-foreground-foreground hover:bg-muted hover:text-foreground"
                title="Dismiss and remove from watchlist"
                aria-label={`Dismiss ${item.media.title}`}
                disabled={action.isPending || overlay}
                onPointerDown={stopInteractiveEvent}
                onClick={() => void run({ type: "dismiss", mediaId: item.mediaId })}
              >×</button>
            </div>
          </div>
          <Link
            to={`/title/${item.mediaId}`}
            className={`${compact ? "mt-2 text-sm" : "mt-3 text-base"} line-clamp-2 font-bold leading-snug hover:text-accent-bright`}
            onPointerDown={stopInteractiveEvent}
          >
            {item.media.title}
          </Link>
          <p className="mt-1 text-xs text-muted-foreground">{mediaKindLabel(item.media.kind)}{item.media.year ? ` · ${item.media.year}` : ""}</p>
          {!compact && item.media.overview && <p className="line-clamp-2 mt-2 text-xs leading-relaxed text-muted-foreground">{item.media.overview}</p>}
          {(item.media.kind === "tv" || item.media.kind === "anime") && !overlay && (
            <EpisodeProgressStrip
              watchedEpisodes={item.watchedEpisodes}
              totalEpisodes={item.totalEpisodes}
              compact
            />
          )}
          <div className="mt-auto pt-3">
            {item.status === "watched" ? (
              <p className="text-[11px] font-medium text-emerald-300">✓ Watched · decay paused</p>
            ) : item.rank === 5 ? (
              <p className="text-[11px] text-muted-foreground">Backlog floor · never decays</p>
            ) : (
              <p className="text-[11px] text-amber-200/90">Priority drops {formatDate(item.decayDueAt)}</p>
            )}
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <select
          className="field min-w-0 flex-1 px-2.5 py-2 text-xs"
          value={item.rank}
          disabled={action.isPending || overlay}
          onPointerDown={stopInteractiveEvent}
          aria-label={`Change priority for ${item.media.title}`}
          onChange={(event) => {
            const rank: Rank = parseRank(Number(event.target.value));
            void run({ type: "rank", mediaId: item.mediaId, rank });
          }}
        >
          {RANKS.map((rank) => <option key={rank} value={rank}>Rank {rank}</option>)}
        </select>
        {!overlay && (
          <button
            className="button-secondary px-3 py-2 text-xs"
            disabled={action.isPending}
            onPointerDown={stopInteractiveEvent}
            onClick={() => void editor.openEntry(editorMedia)}
          >
            ✎ Edit entry
          </button>
        )}
        {!overlay && (
          <button
            className="button-secondary px-3 py-2 text-xs"
            onPointerDown={stopInteractiveEvent}
            onClick={() => setWatchNowOpen(true)}
          >
            ▶ Watch now
          </button>
        )}
        {item.status === "active" ? (
          <button className="button-secondary px-3 py-2 text-xs" disabled={action.isPending || overlay} onPointerDown={stopInteractiveEvent} onClick={() => void run({ type: "watched", mediaId: item.mediaId })}>
            {action.isPending ? "Saving…" : "✓ Watched"}
          </button>
        ) : (
          <button className="button-secondary px-3 py-2 text-xs" disabled={action.isPending || overlay} onPointerDown={stopInteractiveEvent} onClick={() => void run({ type: "restore", mediaId: item.mediaId })}>
            {action.isPending ? "Saving…" : "↶ Restore"}
          </button>
        )}
      </div>
      {error && <p className="mt-2 text-xs text-destructive" role="alert">{error}</p>}
      {watchNowOpen && <WatchNowModal item={item} onClose={() => setWatchNowOpen(false)} />}
    </article>
  );
}
