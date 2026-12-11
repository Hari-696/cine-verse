import { useState } from "react";
import { useWatchlistEntryEditor } from "../hooks/useWatchlistEntryEditor";
import type { WatchlistEditorMediaInput } from "../lib/watchlist-entry";

interface WatchlistPosterActionProps {
  media: WatchlistEditorMediaInput;
  disabled?: boolean;
  className?: string;
}

export function WatchlistPosterAction({
  media,
  disabled = false,
  className = "",
}: WatchlistPosterActionProps) {
  const editor = useWatchlistEntryEditor();
  const [pending, setPending] = useState(false);
  const membership = editor.membership(media.id);
  const inWatchlist = membership === "present";
  const membershipUnknown = membership === "unknown";
  const actionLabel = membershipUnknown
    ? "Watchlist status unavailable"
    : `${inWatchlist ? "Edit" : "Add"} watchlist entry`;

  return (
    <button
      type="button"
      className={`poster-action ${className}`}
      aria-label={`${actionLabel} for ${media.title}`}
      title={actionLabel}
      aria-busy={pending}
      disabled={disabled || pending || membershipUnknown}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setPending(true);
        void editor.openEntry(media).finally(() => setPending(false));
      }}
    >
      <span aria-hidden="true">{pending ? "…" : "+"}</span>
    </button>
  );
}
