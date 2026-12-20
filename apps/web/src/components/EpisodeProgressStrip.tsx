interface EpisodeProgressStripProps {
  watchedEpisodes: number;
  totalEpisodes: number | null;
  compact?: boolean;
}

export function EpisodeProgressStrip({
  watchedEpisodes,
  totalEpisodes,
  compact = false,
}: EpisodeProgressStripProps) {
  const hasKnownTotal = totalEpisodes !== null && totalEpisodes > 0;
  const percentage = hasKnownTotal
    ? Math.min(100, (watchedEpisodes / totalEpisodes) * 100)
    : 0;

  if (compact) {
    return (
      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-line/80 bg-black/15 px-2.5 py-1.5">
        <span className="truncate text-[11px] font-semibold text-muted-foreground">
          Ep {watchedEpisodes} / {totalEpisodes ?? "?"}
        </span>
        <span className="text-[10px] font-medium text-muted-foreground">Read only</span>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-[#0d101b] p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-bold">Episode progress</h3>
          <p className="mt-1 text-xs text-muted-foreground">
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
        aria-valuemin={hasKnownTotal ? 0 : undefined}
        aria-valuemax={hasKnownTotal ? totalEpisodes : undefined}
        aria-valuenow={hasKnownTotal ? watchedEpisodes : undefined}
        aria-valuetext={
          hasKnownTotal
            ? `${watchedEpisodes} of ${totalEpisodes} episodes watched`
            : `${watchedEpisodes} episodes watched; total not listed`
        }
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400 transition-[width]"
          style={{ width: `${percentage}%` }}
        />
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">
        Open the watchlist entry editor to update progress.
      </p>
    </div>
  );
}
