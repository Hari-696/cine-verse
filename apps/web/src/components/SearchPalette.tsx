import {
  parseMediaSearchResponse,
  type MediaSummaryDTO,
} from "@cine-verse/contracts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useDismissedIds, useWatchlistAction } from "../hooks/useWatchlist";
import { useWatchlistEntryEditor } from "../hooks/useWatchlistEntryEditor";
import { edgeGet } from "../lib/edge";
import {
  errorMessage,
  formatMediaTypeLabel,
} from "../lib/format";
import { Poster } from "./Poster";
import { WatchlistPosterAction } from "./WatchlistPosterAction";
import { AppInput } from "./ui/app-input";

function SearchResult({ item, close }: { item: MediaSummaryDTO; close: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const action = useWatchlistAction();
  const editor = useWatchlistEntryEditor();
  const membership = editor.membership(item.id);
  const added = membership === "present";

  async function dismiss() {
    setError(null);
    try {
      await action.mutateAsync({ type: "dismiss", mediaId: item.id });
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return (
    <Link
      to={`/title/${item.id}`}
      onClick={close}
      className="block h-full"
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          close();
        }
      }}
    >
      <article
        className="border-b border-border p-3 last:border-0 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/30 transition-colors"
        role="button"
        tabIndex={0}
      >
        <div className="flex gap-3">
          <div className="poster-action-host relative shrink-0">
            <Poster title={item.title} url={item.posterUrl} className="h-[92px] w-[64px] rounded-lg" />
            <WatchlistPosterAction
              media={{
                id: item.id,
                title: item.title,
                posterUrl: item.posterUrl,
                kind: item.kind,
                year: item.year,
                detailResolved: false,
              }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="line-clamp-2 text-sm font-bold leading-snug hover:text-accent-bright">
                  {item.title}
                </h3>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {formatMediaTypeLabel(item.kind, item.is_anime_movie)}{item.year ? ` · ${item.year}` : ""} · {item.source === "tmdb" ? "TMDB" : "AniList"}
                </p>
              </div>
              <button
                type="button"
                className="shrink-0 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                title="Dismiss this title"
                aria-label={`Dismiss ${item.title}`}
                disabled={action.isPending}
                onClick={(event) => {
                  event.stopPropagation();
                  event.preventDefault();
                  void dismiss();
                }}
              >
                ×
              </button>
            </div>
            {item.matchedSeason && (
              <span className="mt-1.5 inline-flex rounded-full bg-cyan-400/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                Matched: {item.matchedSeason}
              </span>
            )}
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {added && (
                <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                  ✓ In watchlist
                </span>
              )}
              <span className="text-[10px] text-muted-foreground">
                {membership === "unknown"
                  ? "Checking watchlist status…"
                  : `Hover or focus the poster to ${added ? "edit" : "add"} its entry.`}
              </span>
            </div>
            {error && <p className="mt-2 text-xs text-rose-300" role="alert">{error}</p>}
          </div>
        </div>
      </article>
    </Link>
  );
}

export function SearchPalette({
  onOpenCommandMenu,
}: { onOpenCommandMenu?: () => void } = {}) {
  const [input, setInput] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const dismissed = useDismissedIds();

  // Debounce search input to avoid firing a request on every keystroke.
  useEffect(() => {
    const trimmed = input.trim();
    const timer = setTimeout(() => setDebouncedQuery(trimmed), 350);
    return () => clearTimeout(timer);
  }, [input]);

  const search = useQuery({
    queryKey: ["media-search", debouncedQuery, page],
    enabled: open && debouncedQuery.length >= 2,
    staleTime: 5 * 60 * 1000,
    queryFn: async ({ signal }) => {
      const body = await edgeGet<unknown>("media-search", { q: debouncedQuery, page }, signal);
      return parseMediaSearchResponse(body);
    },
  });

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  const items = useMemo(
    () => search.data?.items.filter((item) => !dismissed.data?.has(item.id)) ?? [],
    [search.data, dismissed.data],
  );

  return (
    <div ref={container} className="relative mx-auto w-full min-w-0 max-w-2xl">
      <form onSubmit={(event) => event.preventDefault()} role="search">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true">⌕</span>
        <AppInput
          type="search"
          value={input}
          placeholder="Search movies, series, anime…"
          aria-label="Search the global media catalog"
          aria-expanded={open && debouncedQuery.length >= 2}
          aria-controls="media-search-results"
          autoComplete="off"
          onFocus={() => {
            setOpen(false);
            onOpenCommandMenu?.();
          }}
          onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
          onChange={(event) => {
            setInput(event.target.value);
            setPage(1);
            setOpen(true);
          }}
          className="h-11 rounded-xl bg-surface/90 pl-10 pr-10"
        />
        {search.isFetching && (
          <span className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border border-muted border-t-accent" aria-label="Searching" />
        )}
      </form>

      {open && debouncedQuery.length >= 2 && (
        <div id="media-search-results" className="panel absolute left-0 right-0 top-[calc(100%+10px)] z-50 max-h-[min(680px,75vh)] overflow-y-auto bg-card shadow-2xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="truncate text-xs text-muted-foreground">Global results for <span className="font-semibold text-soft">“{debouncedQuery}”</span></p>
            <span className="ml-2 shrink-0 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">TMDB + AniList</span>
          </div>
          {search.isPending ? (
            <div className="space-y-4 p-5" role="status">
              {[1, 2, 3].map((row) => <div key={row} className="h-[92px] animate-pulse rounded-xl bg-muted" />)}
            </div>
          ) : search.error ? (
            <div className="p-6 text-center">
              <p className="text-sm text-destructive">{errorMessage(search.error)}</p>
              <button className="button-secondary mt-4 text-xs" onClick={() => void search.refetch()}>Try again</button>
            </div>
          ) : items.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">No titles found. Try another title or spelling.</p>
          ) : (
            <div>
              {items.map((item) => <SearchResult key={item.id} item={item} close={() => setOpen(false)} />)}
            </div>
          )}
          {search.data && (
            <div className="border-t border-border px-4 py-3">
              {search.data.warnings.map((warning) => <p key={warning} className="mb-2 text-[11px] text-amber-200">{warning}</p>)}
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Page {search.data.page}</span>
                <div className="flex gap-2">
                  <button className="button-secondary px-2.5 py-1 text-xs" disabled={page === 1 || search.isFetching} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button>
                  <button className="button-secondary px-2.5 py-1 text-xs" disabled={!search.data.hasMore || search.isFetching} onClick={() => setPage((value) => value + 1)}>Next</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
