import type {
  MediaDetailDTO,
  MediaKind,
  MediaSeasonDTO,
  WatchlistEntryPatch,
  WatchStatus,
} from "@cine-verse/contracts";

const CANONICAL_MEDIA_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const POSTGRES_INTEGER_MAX = 2_147_483_647;

export type WatchlistMembership = "present" | "absent" | "unknown";

export interface WatchlistEditorMedia {
  id: string;
  title: string;
  posterUrl: string | null;
  kind: MediaKind;
  year: number | null;
  episodeCount: number | null;
  totalEpisodes: number | null;
  seasons: MediaSeasonDTO[];
}

export interface WatchlistEditorMediaInput {
  id: string;
  title: string;
  posterUrl: string | null;
  kind: MediaKind;
  year?: number | null;
  episodeCount?: number | null;
  totalEpisodes?: number | null;
  seasons?: readonly MediaSeasonDTO[];
  /** True when the input already has a canonical id and current detail metadata. */
  detailResolved?: boolean;
}

export interface WatchlistEntryNumberDraft {
  userScore: string;
  watchedEpisodes: string;
  rewatches: string;
}

export interface WatchlistEntryNumberValues {
  userScore: number | null;
  watchedEpisodes: number;
  rewatches: number;
}

export interface WatchlistEntryNumberErrors {
  userScore?: string;
  watchedEpisodes?: string;
  rewatches?: string;
}

export function isCanonicalMediaId(value: string): boolean {
  return CANONICAL_MEDIA_ID.test(value);
}

/** Resolve membership across canonical UUIDs and upstream media references. */
export function resolveWatchlistMembership(
  mediaId: string,
  canonicalIds: ReadonlySet<string>,
  aliases: ReadonlyMap<string, string>,
  resolvedIds: Readonly<Record<string, string>>,
  querySucceeded: boolean,
): WatchlistMembership {
  if (!querySucceeded) return "unknown";
  const canonicalId = resolvedIds[mediaId] ??
    aliases.get(mediaId) ??
    mediaId;
  return canonicalIds.has(canonicalId) ? "present" : "absent";
}

export function editorMediaFromDetail(detail: MediaDetailDTO): WatchlistEditorMedia {
  return {
    id: detail.id,
    title: detail.title,
    posterUrl: detail.posterUrl,
    kind: detail.kind,
    year: detail.year,
    episodeCount: detail.episodeCount,
    totalEpisodes: detail.totalEpisodes,
    seasons: detail.seasons,
  };
}

export function editorMediaFromInput(
  input: WatchlistEditorMediaInput,
): WatchlistEditorMedia {
  return {
    id: input.id,
    title: input.title,
    posterUrl: input.posterUrl,
    kind: input.kind,
    year: input.year ?? null,
    episodeCount: input.episodeCount ?? null,
    totalEpisodes: input.totalEpisodes ?? null,
    seasons: [...(input.seasons ?? [])],
  };
}

function wholeNumber(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= POSTGRES_INTEGER_MAX
    ? parsed
    : null;
}

export function parseWatchlistEntryNumbers(
  draft: WatchlistEntryNumberDraft,
  totalEpisodes: number | null,
): {
  values: WatchlistEntryNumberValues | null;
  errors: WatchlistEntryNumberErrors;
} {
  const errors: WatchlistEntryNumberErrors = {};
  const scoreText = draft.userScore.trim();
  let userScore: number | null = null;
  if (scoreText !== "") {
    const parsed = Number(scoreText);
    if (
      !Number.isFinite(parsed) ||
      parsed < 0 ||
      parsed > 10 ||
      Math.abs(parsed * 10 - Math.round(parsed * 10)) > 1e-8
    ) {
      errors.userScore = "Use a score from 0 to 10 with one decimal place.";
    } else {
      userScore = parsed;
    }
  }

  const watchedEpisodes = wholeNumber(draft.watchedEpisodes);
  if (watchedEpisodes === null) {
    errors.watchedEpisodes =
      "Use a whole number from 0 to 2147483647 for watched episodes.";
  } else if (totalEpisodes !== null && watchedEpisodes > totalEpisodes) {
    errors.watchedEpisodes = `Watched episodes cannot exceed ${totalEpisodes}.`;
  }

  const rewatches = wholeNumber(draft.rewatches);
  if (rewatches === null) {
    errors.rewatches =
      "Use a whole number from 0 to 2147483647 for rewatches.";
  }

  if (Object.keys(errors).length > 0) {
    return { values: null, errors };
  }
  return {
    values: {
      userScore,
      watchedEpisodes: watchedEpisodes as number,
      rewatches: rewatches as number,
    },
    errors,
  };
}

export interface WatchlistProgressResolution {
  watchStatus: WatchStatus;
  watchedEpisodes: number;
  error?: string;
}

/**
 * Resolve lifecycle status against the aggregate episode total. A zero total is
 * unknown rather than complete, and full progress is always stored as Completed.
 */
export function resolveWatchlistProgress(
  watchStatus: WatchStatus,
  watchedEpisodes: number,
  totalEpisodes: number | null,
): WatchlistProgressResolution {
  if (watchStatus === "completed") {
    return {
      watchStatus,
      watchedEpisodes:
        totalEpisodes !== null && totalEpisodes > 0
          ? totalEpisodes
          : watchedEpisodes,
    };
  }
  if (
    totalEpisodes !== null &&
    totalEpisodes > 0 &&
    watchedEpisodes >= totalEpisodes
  ) {
    return {
      watchStatus,
      watchedEpisodes,
      error:
        "Full episode progress is saved as Completed. Reduce episodes watched or choose Completed.",
    };
  }
  return { watchStatus, watchedEpisodes };
}

/** Map the camelCase contract patch to the RPC's snake_case JSON keys. */
export function mapWatchlistEntryPatch(
  entry: WatchlistEntryPatch,
): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  if (entry.watchStatus !== undefined) mapped.watch_status = entry.watchStatus;
  if (entry.isFavorite !== undefined) mapped.is_favorite = entry.isFavorite;
  if (entry.userScore !== undefined) mapped.user_score = entry.userScore;
  if (entry.startDate !== undefined) mapped.start_date = entry.startDate;
  if (entry.endDate !== undefined) mapped.end_date = entry.endDate;
  if (entry.rewatches !== undefined) mapped.rewatches = entry.rewatches;
  if (entry.notes !== undefined) mapped.notes = entry.notes;
  if (entry.seasonProgress !== undefined) {
    mapped.season_progress = entry.seasonProgress;
  }
  return mapped;
}

export const WATCH_STATUS_OPTIONS: ReadonlyArray<{
  value: WatchStatus;
  label: string;
}> = [
  { value: null, label: "Not Set" },
  { value: "watching", label: "Watching" },
  { value: "planning", label: "Planning" },
  { value: "completed", label: "Completed" },
  { value: "rewatching", label: "Re-watching" },
  { value: "paused", label: "Paused" },
  { value: "dropped", label: "Dropped" },
];
