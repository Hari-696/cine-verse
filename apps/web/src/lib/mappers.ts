import {
  parseEpisodeProgress,
  parseProfile,
  parseWatchlistItem,
  type EpisodeProgressDTO,
  type MediaSummaryDTO,
  type ProfileDTO,
  type WatchlistItemDTO,
} from "@cine-verse/contracts";

export interface ProfileRow {
  id: string;
  display_name: string | null;
  country: string | null;
  onboarding_completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WatchlistMediaExternalIdRow {
  source: string;
  external_id: string;
  media_kind: string;
}

export interface WatchlistAnimeSeriesMemberRow {
  anilist_id: number | string;
}

export interface WatchlistMediaRow {
  id: string;
  kind: string;
  title: string;
  original_title: string | null;
  overview: string;
  poster_url: string | null;
  backdrop_url: string | null;
  release_date: string | null;
  year: number | null;
  canonical_source: string;
  origin_countries: string[];
  is_anime_movie?: boolean;
  runtime_minutes?: number | null;
  vote_average?: number | string | null;
  media_external_ids?: WatchlistMediaExternalIdRow[] | null;
  anime_series_members?: WatchlistAnimeSeriesMemberRow[] | null;
}

export interface WatchlistItemWithAliases extends WatchlistItemDTO {
  mediaAliases: string[];
  runtimeMinutes: number | null;
  communityScore: number | null;
}

export interface WatchlistItemRow {
  id: string;
  media_id: string;
  rank: number;
  status: string;
  watch_status: string;
  is_favorite: boolean;
  user_score: number | string | null;
  start_date: string | null;
  end_date: string | null;
  rewatches: number;
  notes: string | null;
  season_progress: Record<string, number>;
  rank_entered_at: string;
  decay_days: number | null;
  decay_due_at: string | null;
  watched_episodes: number;
  total_episodes: number | null;
  created_at: string;
  updated_at: string;
  media: WatchlistMediaRow;
}

/** Map PostgREST's snake_case profile row before DTO runtime validation. */
export function mapProfileRow(row: ProfileRow): ProfileDTO {
  return parseProfile({
    id: row.id,
    displayName: row.display_name,
    country: row.country,
    onboardingCompletedAt: row.onboarding_completed_at,
  });
}

export interface EpisodeProgressRow {
  id: string;
  media_id: string;
  watched_episodes: number;
  total_episodes: number | null;
  status: string;
}

/** Map the update_episode_progress RPC row before contract validation. */
export function mapEpisodeProgressRow(row: EpisodeProgressRow): EpisodeProgressDTO {
  return parseEpisodeProgress({
    id: row.id,
    mediaId: row.media_id,
    watchedEpisodes: row.watched_episodes,
    totalEpisodes: row.total_episodes,
    status: row.status,
  });
}

/** Map a nested Supabase media row to the shared camelCase summary shape. */
export function mapWatchlistMediaRow(row: WatchlistMediaRow): MediaSummaryDTO {
  return {
    id: row.id,
    kind: row.kind as MediaSummaryDTO["kind"],
    title: row.title,
    originalTitle: row.original_title,
    overview: row.overview,
    posterUrl: row.poster_url,
    backdropUrl: row.backdrop_url,
    releaseDate: row.release_date,
    year: row.year,
    is_anime_movie: row.is_anime_movie ?? false,
    source: row.canonical_source as MediaSummaryDTO["source"],
    matchedSeason: null,
    originCountries: row.origin_countries ?? [],
    originalLanguage: null,
  };
}

/** Build every upstream reference that resolves to this canonical watchlist media. */
export function watchlistMediaAliases(row: WatchlistItemRow): string[] {
  const aliases = new Set<string>([row.media_id]);
  for (const identity of row.media.media_external_ids ?? []) {
    if (
      (identity.source === "tmdb" || identity.source === "anilist") &&
      (identity.media_kind === "movie" ||
        identity.media_kind === "tv" ||
        identity.media_kind === "anime") &&
      identity.external_id.length > 0
    ) {
      aliases.add(
        `${identity.source}:${identity.media_kind}:${identity.external_id}`,
      );
    }
  }
  for (const member of row.media.anime_series_members ?? []) {
    const anilistId = Number(member.anilist_id);
    if (Number.isSafeInteger(anilistId) && anilistId > 0) {
      aliases.add(`anilist:anime:${anilistId}`);
    }
  }
  return [...aliases];
}

/** Map every snake_case watchlist column before contract validation. */
export function mapWatchlistItemRow(row: WatchlistItemRow): WatchlistItemWithAliases {
  const item = parseWatchlistItem({
    id: row.id,
    mediaId: row.media_id,
    rank: row.rank,
    status: row.status,
    watchStatus: row.watch_status,
    isFavorite: row.is_favorite,
    userScore: row.user_score === null ? null : Number(row.user_score),
    startDate: row.start_date,
    endDate: row.end_date,
    rewatches: row.rewatches,
    notes: row.notes,
    seasonProgress: row.season_progress,
    rankEnteredAt: row.rank_entered_at,
    decayDays: row.decay_days,
    decayDueAt: row.decay_due_at,
    watchedEpisodes: row.watched_episodes,
    totalEpisodes: row.total_episodes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    media: mapWatchlistMediaRow(row.media),
  });
  const runtimeMinutes = row.media.runtime_minutes === null ||
      row.media.runtime_minutes === undefined
    ? null
    : Number(row.media.runtime_minutes);
  const communityScore = row.media.vote_average === null ||
      row.media.vote_average === undefined
    ? null
    : Number(row.media.vote_average);
  return {
    ...item,
    mediaAliases: watchlistMediaAliases(row),
    runtimeMinutes:
      runtimeMinutes !== null &&
        Number.isSafeInteger(runtimeMinutes) &&
        runtimeMinutes > 0
        ? runtimeMinutes
        : null,
    communityScore:
      communityScore !== null &&
        Number.isFinite(communityScore) &&
        communityScore >= 0 &&
        communityScore <= 10
        ? communityScore
        : null,
  };
}
