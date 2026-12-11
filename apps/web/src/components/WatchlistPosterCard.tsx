import {
  parseRank,
  RANKS,
  type Rank,
} from "@cine-verse/contracts";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useWatchlistAction, type WatchlistAction } from "../hooks/useWatchlist";
import { errorMessage, formatDate, formatRuntime, mediaKindLabel } from "../lib/format";
import type { WatchlistItemWithAliases } from "../lib/mappers";
import { Poster } from "./Poster";
import { RankBadge } from "./RankBadge";
import { WatchlistPosterAction } from "./WatchlistPosterAction";
import { WatchNowModal } from "./WatchNowModal";

interface WatchlistPosterCardProps {
  item: WatchlistItemWithAliases;
}

function formatScore(score: number): string {
  return score.toFixed(1);
}

export function WatchlistPosterCard({ item }: WatchlistPosterCardProps) {
  const action = useWatchlistAction();
  const [error, setError] = useState<string | null>(null);
  const [watchNowOpen, setWatchNowOpen] = useState(false);

  const runtime = formatRuntime(item.runtimeMinutes);
  const episodeCount = item.totalEpisodes !== null && item.totalEpisodes > 0
    ? item.totalEpisodes
    : null;
  const isSeries = item.media.kind !== "movie";
  const score = item.userScore !== null
    ? `You ${formatScore(item.userScore)}`
    : item.communityScore !== null
      ? `★ ${formatScore(item.communityScore)}`
      : "Score —";

  const metadata = isSeries
    ? [
      episodeCount === null ? "Episodes —" : `${episodeCount} eps`,
      runtime === null ? "Runtime —" : `${runtime}/ep`,
    ]
    : [runtime ?? "Runtime —"];
  const editorMedia = {
    id: item.mediaId,
    title: item.media.title,
    posterUrl: item.media.posterUrl,
    kind: item.media.kind,
    year: item.media.year,
    episodeCount: null,
    totalEpisodes: null,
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

  function changeRank(value: string) {
    void run({
      type: "rank",
      mediaId: item.mediaId,
      rank: parseRank(Number(value)),
    });
  }

  return (
    <article className="group min-w-0">
      <div className="poster-action-host relative overflow-hidden rounded-2xl bg-white/[3%]">
        <Link
          to={`/title/${item.mediaId}`}
          aria-label={`View details for ${item.media.title}`}
          className="block overflow-hidden"
        >
          <Poster
            title={item.media.title}
            url={item.media.posterUrl}
            className="aspect-[2/3] w-full transition duration-300 ease-out group-hover:scale-[1.025]"
          />
        </Link>

        <div className="absolute left-2.5 top-2.5 z-10 flex items-center gap-1.5">
          <RankBadge rank={item.rank} compact />
          {item.isFavorite && (
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full border border-rose-300/25 bg-black/70 text-xs text-rose-200 backdrop-blur-md"
              title="Favorite"
              aria-label="Favorite"
            >
              ♥
            </span>
          )}
        </div>

        <WatchlistPosterAction media={editorMedia} />

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1.5 p-2.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/75 text-[11px] text-white backdrop-blur-md transition hover:border-accent/60 hover:bg-accent/80"
            aria-label={`Watch ${item.media.title}`}
            title="Watch Now"
            onClick={() => setWatchNowOpen(true)}
          >
            <span aria-hidden="true">▶</span>
          </button>
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/75 text-[11px] text-white backdrop-blur-md transition hover:border-emerald-400/60 hover:bg-emerald-500/80"
            aria-label={item.status === "watched"
              ? `Restore ${item.media.title}`
              : `Mark ${item.media.title} as watched`}
            title={item.status === "watched" ? "Restore" : "Mark Watched"}
            disabled={action.isPending}
            onClick={() => void run({
              type: item.status === "watched" ? "restore" : "watched",
              mediaId: item.mediaId,
            })}
          >
            <span aria-hidden="true">{item.status === "watched" ? "↶" : "✓"}</span>
          </button>
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/75 text-sm text-white backdrop-blur-md transition hover:border-rose-400/60 hover:bg-rose-500/80"
            aria-label={`Dismiss ${item.media.title}`}
            title="Dismiss"
            disabled={action.isPending}
            onClick={() => void run({ type: "dismiss", mediaId: item.mediaId })}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </div>

      <div className="mt-2.5 min-w-0">
        <Link
          to={`/title/${item.mediaId}`}
          className="line-clamp-2 min-w-0 text-sm font-bold leading-snug text-soft transition-colors hover:text-white"
          title={item.media.title}
        >
          {item.media.title}
        </Link>
        <p className="mt-1 truncate text-[10px] font-semibold uppercase tracking-[0.09em] text-muted">
          {mediaKindLabel(item.media.kind)} {item.media.year ? `· ${item.media.year}` : ""}
        </p>
        <p className="mt-1 truncate text-[10px] text-muted/90" title={[...metadata, score].join(" · ")}>
          {metadata.join(" · ")} · {score}
        </p>
        <p className={`mt-1 truncate text-[10px] ${
          item.status === "watched"
            ? "text-emerald-300/90"
            : item.rank === 5
              ? "text-muted"
              : "text-amber-200/80"
        }`}>
          {item.status === "watched"
            ? "Watched · decay paused"
            : isSeries
              ? `${item.watchedEpisodes}/${episodeCount ?? "?"} watched · ${
                item.rank === 5
                  ? "no deadline"
                  : item.decayDueAt
                    ? `priority drops ${formatDate(item.decayDueAt, false)}`
                    : "no priority deadline"
              }`
              : item.rank === 5
                ? "Backlog floor · never decays"
                : item.decayDueAt
                  ? `Priority drops ${formatDate(item.decayDueAt, false)}`
                  : "No priority deadline"}
        </p>
      </div>

      <label className="mt-2 block">
        <span className="sr-only">Priority for {item.media.title}</span>
        <select
          className="field w-full px-2 py-1.5 text-[10px] font-semibold"
          value={item.rank}
          disabled={action.isPending}
          onChange={(event) => changeRank(event.target.value)}
        >
          {RANKS.map((rank: Rank) => (
            <option key={rank} value={rank}>Priority R{rank}</option>
          ))}
        </select>
      </label>

      {error && (
        <p className="mt-2 text-[11px] leading-relaxed text-rose-300" role="alert">
          {error}
        </p>
      )}

      {watchNowOpen && (
        <WatchNowModal
          item={{ mediaId: item.mediaId, media: item.media }}
          onClose={() => setWatchNowOpen(false)}
        />
      )}
    </article>
  );
}
