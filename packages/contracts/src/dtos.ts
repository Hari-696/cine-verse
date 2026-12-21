import type { DecayRank, Rank } from "./ranks.js";

export type MediaKind = "movie" | "tv" | "anime";
export type WatchlistStatus = "active" | "watched";
export type WatchStatus =
  | null
  | "watching"
  | "planning"
  | "completed"
  | "rewatching"
  | "paused"
  | "dropped";
export type UpstreamSource = "tmdb" | "anilist";
export type AnimeMatchMethod =
  | "tmdb_external_id"
  | "tmdb_title_year"
  | "anilist_representative"
  | "manual";

export interface MediaSummaryDTO {
  id: string;
  kind: MediaKind;
  title: string;
  originalTitle: string | null;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  releaseDate: string | null;
  year: number | null;
  source: UpstreamSource;
  matchedSeason: string | null;
  is_anime_movie: boolean;
  originCountries: string[];
  originalLanguage: string | null | undefined;
}

export interface PersonCreditDTO {
  personId: string | null;
  name: string;
  role: "cast" | "crew";
  characterOrJob: string | null;
  profileUrl: string | null;
}

export const WATCH_PROVIDER_OFFER_TYPES = [
  "flatrate",
  "free",
  "ads",
  "rent",
  "buy",
] as const;

export type WatchProviderOfferType =
  (typeof WATCH_PROVIDER_OFFER_TYPES)[number];

export interface WatchProviderDTO {
  id: number;
  name: string;
  logoUrl: string | null;
  offerType: WatchProviderOfferType;
  watchUrl: string | null;
}

export interface ExternalStreamingLinkDTO {
  site: string;
  url: string;
  type: "STREAMING";
  icon: string | null;
  color: string | null;
  language: string | null;
  notes: string | null;
}

export interface MediaStaffDTO {
  name: string;
  role: string;
  imageUrl: string | null;
}

export interface MediaVoiceActorDTO {
  name: string;
  imageUrl: string | null;
}

export interface MediaCharacterDTO {
  name: string;
  imageUrl: string | null;
  voiceActors: MediaVoiceActorDTO[];
}

export interface MediaRelationDTO {
  id: string;
  title: string;
  posterUrl: string | null;
  mediaType: MediaKind;
  year: number | null;
  relationType: string;
  is_anime_movie: boolean;
}

export interface MediaRecommendationDTO {
  id: string;
  title: string;
  posterUrl: string | null;
  mediaType: MediaKind;
  year: number | null;
  source: UpstreamSource;
  is_anime_movie: boolean;
}

export interface NextAiringEpisodeDTO {
  episode: number;
  airingAt: string;
}

export interface MediaSeasonDTO {
  seasonNumber: number;
  name: string;
  episodeCount: number;
  airYear: number | null;
  posterUrl: string | null;
}

export interface MediaDetailDTO extends MediaSummaryDTO {
  genres: string[];
  runtimeMinutes: number | null;
  episodeCount: number | null;
  totalEpisodes: number | null;
  seasonCount: number | null;
  seasons: MediaSeasonDTO[];
  voteAverage: number | null;
  averageScore: number | null;
  status: string | null;
  nextAiringEpisode: NextAiringEpisodeDTO | null;
  trailerYoutubeId: string | null;
  studios: string[];
  cast: PersonCreditDTO[];
  directors: PersonCreditDTO[];
  credits: PersonCreditDTO[];
  animeStaff: MediaStaffDTO[];
  animeCharacters: MediaCharacterDTO[];
  relations: MediaRelationDTO[];
  recommendations: MediaRecommendationDTO[];
  watchProviderCountry: string;
  watchProviders: WatchProviderDTO[];
  externalStreamingLinks: ExternalStreamingLinkDTO[];
  tmdbId: number | null;
  tmdbMediaKind: "movie" | "tv" | null;
  anilistId: number | null;
}

export interface SourceAvailabilityDTO {
  tmdb: boolean;
  anilist: boolean;
}

export interface MediaSearchResponseDTO {
  items: MediaSummaryDTO[];
  page: number;
  hasMore: boolean;
  sources: SourceAvailabilityDTO;
  warnings: string[];
}

export type MediaGlobeCategory = "all" | MediaKind;

export interface MediaGlobeDotDTO {
  id: string;
  title: string;
  category: MediaKind;
  posterUrl: string | null;
  countryCode: string;
  lat: number;
  lng: number;
  rating: number | null;
  year: number | null;
}

export interface MediaGlobeResponseDTO {
  /** Dots capped at the request `limit` for WebGL performance. */
  dots: MediaGlobeDotDTO[];
  /**
   * True uncapped count of titles matching the requested category. May be
   * greater than `dots.length` because the dots array is capped.
   */
  totalCount: number;
  category: MediaGlobeCategory;
}

export interface WatchlistItemDTO {
  id: string;
  mediaId: string;
  rank: Rank;
  status: WatchlistStatus;
  watchStatus: WatchStatus;
  isFavorite: boolean;
  userScore: number | null;
  startDate: string | null;
  endDate: string | null;
  rewatches: number;
  notes: string | null;
  seasonProgress: Record<string, number>;
  rankEnteredAt: string;
  decayDays: number | null;
  decayDueAt: string | null;
  watchedEpisodes: number;
  totalEpisodes: number | null;
  createdAt: string;
  updatedAt: string;
  media: MediaSummaryDTO;
}

export interface EpisodeProgressDTO {
  id: string;
  mediaId: string;
  watchedEpisodes: number;
  totalEpisodes: number | null;
  status: WatchlistStatus;
  completed: boolean;
}

export interface RankSettingDTO {
  rank: DecayRank;
  decayDays: number;
}

export interface ProfileDTO {
  id: string;
  displayName: string | null;
  country: string | null;
  onboardingCompletedAt: string | null;
}

export interface StreamingProviderDTO {
  id: number;
  name: string;
  logoUrl: string | null;
  displayPriority: number;
}

export interface UserProviderDTO {
  providerId: number;
}

export interface AddToWatchlistInput {
  mediaId: string;
  rank?: Rank;
}

export interface SetWatchlistRankInput {
  mediaId: string;
  rank: Rank;
}

export interface WatchlistEntryPatch {
  watchStatus?: WatchStatus;
  isFavorite?: boolean;
  userScore?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  rewatches?: number;
  notes?: string | null;
  seasonProgress?: Record<string, number>;
}

export interface UpsertWatchlistEntryInput {
  mediaId: string;
  entry: WatchlistEntryPatch;
  rank?: Rank;
  watchedEpisodes?: number;
  totalEpisodes?: number;
}

export interface WatchlistMediaInput {
  mediaId: string;
}

export interface DismissMediaInput {
  mediaId: string;
}

export interface SetRankDecayInput {
  rank: DecayRank;
  decayDays: number;
}

export interface UpdateProfileInput {
  displayName?: string;
  country?: string | null;
  providerIds?: number[];
  completeOnboarding?: boolean;
}

export interface ApiErrorDTO {
  error: {
    code: string;
    message: string;
  };
}
