import type { DecayRank, Rank } from "./ranks.js";

export type MediaKind = "movie" | "tv" | "anime";
export type WatchlistStatus = "active" | "watched";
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

export interface MediaDetailDTO extends MediaSummaryDTO {
  genres: string[];
  runtimeMinutes: number | null;
  episodeCount: number | null;
  voteAverage: number | null;
  trailerYoutubeId: string | null;
  studios: string[];
  credits: PersonCreditDTO[];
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

export interface WatchlistItemDTO {
  id: string;
  mediaId: string;
  rank: Rank;
  status: WatchlistStatus;
  rankEnteredAt: string;
  decayDays: number | null;
  decayDueAt: string | null;
  watchedEpisodes: number;
  totalEpisodes: number | null;
  createdAt: string;
  updatedAt: string;
  media: MediaSummaryDTO;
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
