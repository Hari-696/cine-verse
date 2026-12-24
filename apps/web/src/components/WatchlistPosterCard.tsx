import {
  parseMediaDetail,
  type MediaDetailDTO,
  type Rank,
} from "@cine-verse/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useProfile } from "../hooks/useProfile";
import { useWatchlistAction, type WatchlistAction } from "../hooks/useWatchlist";
import { edgeGet } from "../lib/edge";
import {
  errorMessage,
  formatMediaTypeLabel,
  formatRuntime,
} from "../lib/format";
import type { WatchlistItemWithAliases } from "../lib/mappers";
import { Poster } from "./Poster";
import { WatchlistPosterAction } from "./WatchlistPosterAction";
import { WatchNowDialog } from "./media/WatchNowDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

function WatchlistWatchNowDialog({
  mediaId,
  title,
  open,
  onOpenChange,
}: {
  mediaId: string;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const profile = useProfile();
  const country = profile.data?.country ?? undefined;
  const detail = useQuery<MediaDetailDTO>({
    queryKey: ["media-detail", mediaId, country],
    enabled: open && profile.isSuccess,
    queryFn: async ({ signal }) => {
      const body = await edgeGet<unknown>(
        "media-detail",
        { id: mediaId, country },
        signal,
      );
      return parseMediaDetail(body);
    },
  });

  if (detail.data) {
    return (
      <WatchNowDialog
        detail={detail.data}
        open={open}
        onOpenChange={onOpenChange}
      />
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {detail.error
              ? errorMessage(detail.error)
              : "Loading watch availability…"}
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}

interface WatchlistPosterCardProps {
  item: WatchlistItemWithAliases;
}

function formatScore(score: number): string {
  return score.toFixed(1);
}

const rankDot: Record<Rank, string> = {
  1: "bg-rose-500",
  2: "bg-amber-500",
  3: "bg-violet-500",
  4: "bg-cyan-400",
  5: "bg-slate-500",
};

export function WatchlistPosterCard({ item }: WatchlistPosterCardProps) {
  const action = useWatchlistAction();
  const [error, setError] = useState<string | null>(null);
  const [watchNowOpen, setWatchNowOpen] = useState(false);

  const runtime = formatRuntime(item.runtimeMinutes);
  const isSeries = item.media.kind !== "movie";
  const score = item.userScore !== null
    ? `You ${formatScore(item.userScore)}`
    : item.communityScore !== null
      ? `★ ${formatScore(item.communityScore)}`
      : "Score —";

  const epsOrRuntime = isSeries
    ? item.totalEpisodes !== null && item.totalEpisodes > 0
      ? `${item.totalEpisodes} eps`
      : "Episodes —"
    : runtime ?? "Runtime —";

  const metadata = [
    formatMediaTypeLabel(item.media.kind, item.media.is_anime_movie),
    item.media.year,
    epsOrRuntime,
    score,
  ].filter((value): value is string | number => value !== null && value !== undefined)
    .join(" · ");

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

  return (
    <article className="group min-w-0 w-full max-w-[175px]">
      <div className="poster-action-host relative overflow-hidden rounded-lg bg-muted">
        <Link
          to={`/title/${item.mediaId}`}
          aria-label={`View details for ${item.media.title}`}
          className="block overflow-hidden"
        >
          <Poster
            title={item.media.title}
            url={item.media.posterUrl}
            className="aspect-[2/3] w-full rounded-lg transition duration-300 ease-out group-hover:scale-[1.025]"
          />
        </Link>

        <div className="absolute left-2 top-2 z-10 flex items-center gap-1">
          <span
            className={`h-1.5 w-1.5 rounded-full shadow-sm ${rankDot[item.rank]}`}
            aria-label={`Priority R${item.rank}`}
            aria-hidden="true"
          />
          {item.isFavorite && (
            <span
              className="flex h-6 w-6 items-center justify-center rounded-full border border-rose-300/25 bg-black/70 text-[10px] text-rose-200 backdrop-blur-md"
              title="Favorite"
              aria-label="Favorite"
            >
              ♥
            </span>
          )}
        </div>

        <WatchlistPosterAction media={editorMedia} />

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1 p-1.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button
            type="button"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-black/75 text-[10px] text-foreground backdrop-blur-md transition hover:border-accent/60 hover:bg-accent/80"
            aria-label={`Watch ${item.media.title}`}
            title="Watch Now"
            onClick={() => setWatchNowOpen(true)}
          >
            <span aria-hidden="true">▶</span>
          </button>
          <button
            type="button"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-black/75 text-[10px] text-foreground backdrop-blur-md transition hover:border-emerald-400/60 hover:bg-emerald-500/80"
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
            className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-black/75 text-xs text-foreground backdrop-blur-md transition hover:border-rose-400/60 hover:bg-rose-500/80"
            aria-label={`Dismiss ${item.media.title}`}
            title="Dismiss"
            disabled={action.isPending}
            onClick={() => void run({ type: "dismiss", mediaId: item.mediaId })}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </div>

      <div className="mt-2 min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            className={`h-1.5 w-1.5 rounded-full ${rankDot[item.rank]}`}
            aria-hidden="true"
          />
          <Link
            to={`/title/${item.mediaId}`}
            className="truncate min-w-0 text-sm font-medium text-foreground transition-colors hover:text-primary"
            title={item.media.title}
          >
            {item.media.title}
          </Link>
        </div>
        <p className="mt-1 truncate text-xs text-muted-foreground" title={metadata}>
          {metadata}
        </p>

        {error && (
          <p className="mt-2 text-[11px] leading-relaxed text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>

      <WatchlistWatchNowDialog
        mediaId={item.mediaId}
        title={item.media.title}
        open={watchNowOpen}
        onOpenChange={setWatchNowOpen}
      />
    </article>
  );
}
