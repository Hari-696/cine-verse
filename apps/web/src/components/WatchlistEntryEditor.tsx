import {
  parseMediaDetail,
  RANKS,
  type Rank,
  type WatchStatus,
  type WatchlistItemDTO,
} from "@cine-verse/contracts";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  useWatchlist,
  useWatchlistEntryMutation,
} from "../hooks/useWatchlist";
import { WatchlistEntryEditorContext } from "../hooks/useWatchlistEntryEditor";
import { edgeGet } from "../lib/edge";
import { errorMessage } from "../lib/format";
import {
  editorMediaFromDetail,
  editorMediaFromInput,
  isCanonicalMediaId,
  parseWatchlistEntryNumbers,
  resolveWatchlistMembership,
  resolveWatchlistProgress,
  WATCH_STATUS_OPTIONS,
  type WatchlistEditorMedia,
  type WatchlistEditorMediaInput,
} from "../lib/watchlist-entry";
import { Poster } from "./Poster";

interface WatchlistEntryProviderProps {
  children: ReactNode;
}

function WatchlistEntryLoading() {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="presentation"
    >
      <div className="panel flex items-center gap-3 px-5 py-4 text-sm text-soft" role="status">
        <span className="h-4 w-4 animate-spin rounded-full border border-muted border-t-accent" />
        Loading watchlist entry…
      </div>
    </div>
  );
}

export function WatchlistEntryProvider({ children }: WatchlistEntryProviderProps) {
  const watchlist = useWatchlist();
  const [target, setTarget] = useState<WatchlistEditorMedia | null>(null);
  const [resolvedMediaIds, setResolvedMediaIds] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [dismissedWatchlistError, setDismissedWatchlistError] = useState<string | null>(null);

  useEffect(() => {
    if (!successMessage) return;
    const timer = window.setTimeout(() => setSuccessMessage(null), 4_000);
    return () => window.clearTimeout(timer);
  }, [successMessage]);

  const openEntry = useCallback(async (input: WatchlistEditorMediaInput) => {
    setError(null);
    try {
      if (input.detailResolved && isCanonicalMediaId(input.id)) {
        setTarget(editorMediaFromInput(input));
        return true;
      }

      try {
        const body = await edgeGet<unknown>("media-detail", { id: input.id });
        const detail = parseMediaDetail(body);
        setResolvedMediaIds((current) => (
          current[input.id] === detail.id
            ? current
            : { ...current, [input.id]: detail.id }
        ));
        setTarget(editorMediaFromDetail(detail));
      } catch (reason) {
        if (!isCanonicalMediaId(input.id)) throw reason;
        setResolvedMediaIds((current) => (
          current[input.id] === input.id
            ? current
            : { ...current, [input.id]: input.id }
        ));
        setTarget(editorMediaFromInput(input));
      }
      return true;
    } catch (reason) {
      setError(errorMessage(reason));
      return false;
    }
  }, []);

  const watchlistMediaIds = useMemo(
    () => new Set(watchlist.data?.map((item) => item.mediaId) ?? []),
    [watchlist.data],
  );
  const watchlistAliases = useMemo(() => {
    const aliases = new Map<string, string>();
    for (const item of watchlist.data ?? []) {
      for (const alias of item.mediaAliases) aliases.set(alias, item.mediaId);
    }
    return aliases;
  }, [watchlist.data]);
  const membership = useCallback(
    (mediaId: string) => resolveWatchlistMembership(
      mediaId,
      watchlistMediaIds,
      watchlistAliases,
      resolvedMediaIds,
      watchlist.isSuccess,
    ),
    [resolvedMediaIds, watchlist.isSuccess, watchlistAliases, watchlistMediaIds],
  );

  const context = useMemo(
    () => ({ openEntry, membership }),
    [membership, openEntry],
  );
  const closeEntry = useCallback(() => setTarget(null), []);

  const existing = target
    ? watchlist.data?.find((item) => item.mediaId === target.id)
    : undefined;
  const watchlistError = watchlist.isError ? errorMessage(watchlist.error) : null;
  const visibleError = error ?? (
    watchlistError && watchlistError !== dismissedWatchlistError
      ? watchlistError
      : null
  );

  return (
    <WatchlistEntryEditorContext.Provider value={context}>
      {children}
      {target && watchlist.isPending && <WatchlistEntryLoading />}
      {target && watchlist.isSuccess && createPortal(
        <WatchlistEntryModal
          key={target.id}
          media={target}
          existing={existing}
          onSaved={() => setSuccessMessage(`${target.title} saved to your watchlist.`)}
          onClose={closeEntry}
        />,
        document.body,
      )}
      {successMessage && (
        <div
          className="fixed bottom-5 right-5 z-[120] flex max-w-sm items-start gap-3 rounded-xl border border-emerald-400/30 bg-[#10251f] px-4 py-3 text-sm font-semibold text-emerald-100 shadow-2xl"
          role="status"
          aria-live="polite"
        >
          <span className="min-w-0 flex-1 leading-relaxed">✓ {successMessage}</span>
          <button
            type="button"
            className="button-ghost h-7 w-7 shrink-0 text-lg"
            aria-label="Dismiss confirmation"
            onClick={() => setSuccessMessage(null)}
          >
            ×
          </button>
        </div>
      )}
      {visibleError && (
        <div
          className="fixed bottom-5 right-5 z-[120] flex max-w-sm items-start gap-3 rounded-xl border border-rose-400/30 bg-[#28131b] px-4 py-3 text-sm text-rose-100 shadow-2xl"
          role="alert"
        >
          <span className="min-w-0 flex-1 leading-relaxed">{visibleError}</span>
          <button
            type="button"
            className="button-ghost h-7 w-7 shrink-0 text-lg"
            aria-label="Dismiss error"
            onClick={() => {
              setError(null);
              setDismissedWatchlistError(watchlistError);
            }}
          >
            ×
          </button>
        </div>
      )}
    </WatchlistEntryEditorContext.Provider>
  );
}

interface WatchlistEntryModalProps {
  media: WatchlistEditorMedia;
  existing: WatchlistItemDTO | undefined;
  onSaved: () => void;
  onClose: () => void;
}

export function WatchlistEntryModal({
  media,
  existing,
  onSaved,
  onClose,
}: WatchlistEntryModalProps) {
  const mutation = useWatchlistEntryMutation();
  const totalEpisodes = media.totalEpisodes;
  const supportsEpisodeProgress = media.kind !== "movie";
  const [watchStatus, setWatchStatus] = useState<WatchStatus>(
    existing?.watchStatus ?? null,
  );
  const [isFavorite, setIsFavorite] = useState(existing?.isFavorite ?? false);
  const [userScore, setUserScore] = useState(
    existing?.userScore === null || existing?.userScore === undefined
      ? ""
      : String(existing.userScore),
  );
  const [startDate, setStartDate] = useState(existing?.startDate ?? "");
  const [endDate, setEndDate] = useState(existing?.endDate ?? "");
  const [rewatches, setRewatches] = useState(String(existing?.rewatches ?? 0));
  const [watchedEpisodes, setWatchedEpisodes] = useState(
    String(existing?.watchedEpisodes ?? 0),
  );
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [rank, setRank] = useState<Rank>(existing?.rank ?? 3);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const opener = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const root = document.getElementById("root");
    const rootWasInert = root?.hasAttribute("inert") ?? false;
    const rootAriaHidden = root?.getAttribute("aria-hidden") ?? null;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    function handleDialogKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;

      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute("hidden"));
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault();
        first?.focus();
      }
    }

    document.addEventListener("keydown", handleDialogKeyDown);
    dialogRef.current?.querySelector<HTMLElement>("button")?.focus();
    root?.setAttribute("inert", "");
    root?.setAttribute("aria-hidden", "true");
    return () => {
      document.removeEventListener("keydown", handleDialogKeyDown);
      document.body.style.overflow = previousOverflow;
      if (root) {
        if (rootWasInert) root.setAttribute("inert", "");
        else root.removeAttribute("inert");
        if (rootAriaHidden === null) root.removeAttribute("aria-hidden");
        else root.setAttribute("aria-hidden", rootAriaHidden);
      }
      if (opener?.isConnected) opener.focus();
    };
  }, [onClose]);

  async function save() {
    setError(null);
    const completedWatchedEpisodes = watchStatus === "completed" &&
        totalEpisodes !== null
      ? String(Math.max(0, totalEpisodes))
      : watchedEpisodes;
    const parsed = parseWatchlistEntryNumbers(
      {
        userScore,
        watchedEpisodes: supportsEpisodeProgress
          ? completedWatchedEpisodes
          : "0",
        rewatches,
      },
      totalEpisodes,
    );
    if (!parsed.values) {
      setError(
        parsed.errors.userScore ??
          parsed.errors.watchedEpisodes ??
          parsed.errors.rewatches ??
          "Check the entry values.",
      );
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setError("The end date cannot be before the start date.");
      return;
    }

    const progress = resolveWatchlistProgress(
      watchStatus,
      parsed.values.watchedEpisodes,
      totalEpisodes,
    );
    if (progress.error) {
      setError(progress.error);
      return;
    }

    try {
      await mutation.mutateAsync({
        mediaId: media.id,
        entry: {
          watchStatus: progress.watchStatus,
          isFavorite,
          userScore: parsed.values.userScore,
          startDate: startDate || null,
          endDate: endDate || null,
          rewatches: parsed.values.rewatches,
          notes: notes.trim() || null,
          seasonProgress: existing?.seasonProgress ?? {},
        },
        rank,
        ...(supportsEpisodeProgress
          ? {
            watchedEpisodes: progress.watchedEpisodes,
            ...(totalEpisodes === null ? {} : { totalEpisodes }),
          }
          : {}),
      });
      onSaved();
      onClose();
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-md sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="panel my-auto w-full max-w-4xl overflow-hidden bg-[#0b0d13]/95 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="watchlist-entry-title"
      >
        <div className="grid min-h-0 max-h-[calc(100dvh-1.5rem)] overflow-y-auto sm:grid-cols-[14rem_minmax(0,1fr)] sm:overflow-hidden">
          <div className="relative hidden w-56 shrink-0 sm:block">
            <Poster
              title={media.title}
              url={media.posterUrl}
              className="h-full min-h-[34rem] w-full"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/15" />
          </div>

          <div className="min-w-0 p-5 sm:max-h-[calc(100dvh-1.5rem)] sm:overflow-y-auto sm:p-6 lg:p-7">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-300">
                  {existing ? "Edit watchlist entry" : "Add to watchlist"}
                </p>
                <h2
                  id="watchlist-entry-title"
                  className="mt-1.5 line-clamp-2 text-xl font-black tracking-[-0.035em] text-white sm:text-2xl"
                >
                  {media.title}
                </h2>
                <p className="mt-1 text-xs text-muted">
                  {media.year ? `${media.year} · ` : ""}
                  {totalEpisodes === null
                    ? "Episode total not listed"
                    : `${totalEpisodes} episodes total`}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border bg-black/60 text-xl leading-none backdrop-blur-md transition ${
                    isFavorite
                      ? "border-rose-400/40 bg-rose-400/10 text-rose-300"
                      : "border-white/10 text-muted hover:border-rose-400/35 hover:text-rose-300"
                  }`}
                  aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"}
                  aria-pressed={isFavorite}
                  disabled={mutation.isPending}
                  onClick={() => setIsFavorite((current) => !current)}
                >
                  <span aria-hidden="true">{isFavorite ? "♥" : "♡"}</span>
                </button>
                <button
                  type="button"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-black/60 text-xl leading-none text-muted backdrop-blur-md transition hover:border-white/20 hover:text-white"
                  aria-label="Close watchlist entry editor"
                  onClick={onClose}
                >
                  <span aria-hidden="true">×</span>
                </button>
              </div>
            </div>

            <form
              className="mt-5 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <label className="min-w-0 text-xs font-semibold text-soft">
                  Status
                  <select
                    className="field mt-1.5 h-10 text-sm"
                    value={watchStatus ?? ""}
                    disabled={mutation.isPending}
                    onChange={(event) => {
                      const value = event.target.value;
                      setWatchStatus(value === "" ? null : (value as WatchStatus));
                    }}
                  >
                    {WATCH_STATUS_OPTIONS.map((option) => (
                      <option
                        key={String(option.value)}
                        value={option.value ?? ""}
                      >
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="min-w-0 text-xs font-semibold text-soft">
                  Priority Rank
                  <select
                    className="field mt-1.5 h-10 text-sm"
                    value={rank}
                    disabled={mutation.isPending}
                    onChange={(event) => setRank(Number(event.target.value) as Rank)}
                  >
                    {RANKS.map((option) => (
                      <option key={option} value={option}>R{option}</option>
                    ))}
                  </select>
                </label>

                {supportsEpisodeProgress && (
                  <label className="min-w-0 text-xs font-semibold text-soft">
                    Eps Progress / Total
                    <span className="relative mt-1.5 h-10 flex items-center gap-1 rounded-xl border border-[#30364c] bg-[#0d101b] px-3 focus-within:border-accent/40 focus-within:ring-1 focus-within:ring-accent/30">
                      <input
                        className="w-full min-w-0 bg-transparent border-0 p-0 outline-none focus:ring-0 text-sm appearance-none [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={totalEpisodes ?? undefined}
                        step={1}
                        required
                        value={watchedEpisodes}
                        disabled={mutation.isPending}
                        onChange={(event) => setWatchedEpisodes(event.target.value)}
                      />
                      <span className="pointer-events-none whitespace-nowrap shrink-0 text-[11px] font-medium text-muted">
                        / {totalEpisodes ?? "?"}
                      </span>
                    </span>
                  </label>
                )}

                <label className="min-w-0 text-xs font-semibold text-soft">
                  Score
                  <input
                    className="field mt-1.5 h-10 text-sm"
                    type="number"
                    inputMode="decimal"
                    min={1}
                    max={10}
                    step={0.1}
                    placeholder="—"
                    value={userScore}
                    disabled={mutation.isPending}
                    onChange={(event) => setUserScore(event.target.value)}
                  />
                </label>
              </div>

              {supportsEpisodeProgress && totalEpisodes !== null && totalEpisodes > 0 && (
                <p className="text-[10px] leading-relaxed text-muted">
                  Watching every episode saves this entry as Completed.
                </p>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="min-w-0 text-xs font-semibold text-soft">
                  Start Date
                  <input
                    className="field mt-1.5 !py-2 text-sm"
                    type="date"
                    value={startDate}
                    disabled={mutation.isPending}
                    onChange={(event) => setStartDate(event.target.value)}
                  />
                </label>

                <label className="min-w-0 text-xs font-semibold text-soft">
                  End Date
                  <input
                    className="field mt-1.5 !py-2 text-sm"
                    type="date"
                    min={startDate || undefined}
                    value={endDate}
                    disabled={mutation.isPending}
                    onChange={(event) => setEndDate(event.target.value)}
                  />
                </label>

                <label className="min-w-0 text-xs font-semibold text-soft">
                  Total Rewatches
                  <input
                    className="field mt-1.5 !py-2 text-sm"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    required
                    value={rewatches}
                    disabled={mutation.isPending}
                    onChange={(event) => setRewatches(event.target.value)}
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-soft">
                Notes
                <textarea
                  className="field mt-1.5 min-h-20 resize-y text-sm"
                  maxLength={10_000}
                  placeholder="Add private notes about this title…"
                  value={notes}
                  disabled={mutation.isPending}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </label>

              {error && (
                <p className="rounded-xl border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-sm text-rose-200" role="alert">
                  {error}
                </p>
              )}

              <footer className="flex flex-wrap justify-end gap-2 border-t border-line/80 pt-4">
                <button
                  type="button"
                  className="button-secondary"
                  disabled={mutation.isPending}
                  onClick={onClose}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button-primary"
                  disabled={mutation.isPending}
                >
                  {mutation.isPending ? "Saving…" : "Save Changes"}
                </button>
              </footer>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
