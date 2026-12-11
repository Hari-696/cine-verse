import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { useEpisodeProgress } from "../hooks/useWatchlist";
import { errorMessage } from "../lib/format";

interface EpisodeProgressStripProps {
  watchlistItemId: string;
  watchedEpisodes: number;
  totalEpisodes: number | null;
  compact?: boolean;
  disabled?: boolean;
  onCompleted?: () => void;
}

function stopPropagation(event: PointerEvent<HTMLElement> | KeyboardEvent<HTMLElement>) {
  event.stopPropagation();
}

export function EpisodeProgressStrip({
  watchlistItemId,
  watchedEpisodes,
  totalEpisodes,
  compact = false,
  disabled = false,
  onCompleted,
}: EpisodeProgressStripProps) {
  const progress = useEpisodeProgress();
  const [error, setError] = useState<string | null>(null);
  const percentage = totalEpisodes && totalEpisodes > 0
    ? Math.min(100, (watchedEpisodes / totalEpisodes) * 100)
    : 0;
  const atTotal = totalEpisodes !== null && totalEpisodes > 0 &&
    watchedEpisodes >= totalEpisodes;

  async function update(nextWatched: number) {
    setError(null);
    try {
      const result = await progress.mutateAsync({
        watchlistItemId,
        watchedEpisodes: nextWatched,
        ...(totalEpisodes === null ? {} : { totalEpisodes }),
      });
      if (result.completed) onCompleted?.();
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  if (compact) {
    return (
      <div
        className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-line/80 bg-black/15 px-2.5 py-1.5"
        onPointerDown={stopPropagation}
        onKeyDownCapture={stopPropagation}
      >
        <span className="truncate text-[11px] font-semibold text-muted">
          Ep {watchedEpisodes} / {totalEpisodes ?? "?"}
        </span>
        <button
          type="button"
          className="rounded-md border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 text-[11px] font-bold text-cyan-100 transition hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={`Mark one more episode watched for this title`}
          disabled={disabled || progress.isPending || atTotal}
          onPointerDown={stopPropagation}
          onClick={(event) => {
            event.stopPropagation();
            void update(watchedEpisodes + 1);
          }}
        >
          {progress.isPending ? "…" : "+1"}
        </button>
        {error && <span className="text-[10px] text-rose-300" role="alert">{error}</span>}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-[#0d101b] p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-bold">Episode progress</h3>
          <p className="mt-1 text-xs text-muted">
            {watchedEpisodes} of {totalEpisodes ?? "an unknown number of"} episodes watched
          </p>
        </div>
        <span className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-2.5 py-1 text-xs font-bold text-cyan-100">
          Ep {watchedEpisodes} / {totalEpisodes ?? "?"}
        </span>
      </div>
      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-white/7"
        role="progressbar"
        aria-label="Episode progress"
        aria-valuemin={0}
        aria-valuemax={totalEpisodes ?? undefined}
        aria-valuenow={watchedEpisodes}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400 transition-[width]"
          style={{ width: `${percentage}%` }}
        />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="button-secondary px-3 py-2 text-xs"
          disabled={disabled || progress.isPending || watchedEpisodes <= 0}
          aria-label="Remove one watched episode"
          onClick={() => void update(watchedEpisodes - 1)}
        >
          −1
        </button>
        <button
          type="button"
          className="button-primary px-3 py-2 text-xs"
          disabled={disabled || progress.isPending || atTotal}
          onClick={() => void update(watchedEpisodes + 1)}
        >
          {progress.isPending ? "Saving…" : "+1 Episode"}
        </button>
      </div>
      {error && <p className="mt-3 text-xs text-rose-300" role="alert">{error}</p>}
    </div>
  );
}
