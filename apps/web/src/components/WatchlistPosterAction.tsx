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
      className={`poster-action border-white/15 bg-black/75 backdrop-blur-md transition-all hover:border-violet-400/70 hover:bg-black/90 ${className}`}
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
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        className={pending ? "animate-pulse" : ""}
      >
        <path d="M12 5v14M5 12h14" />
      </svg>
    </button>
  );
}
