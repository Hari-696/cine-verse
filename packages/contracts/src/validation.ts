import type {
  EpisodeProgressDTO,
  ExternalStreamingLinkDTO,
  MediaCharacterDTO,
  MediaDetailDTO,
  MediaGlobeDotDTO,
  MediaGlobeResponseDTO,
  MediaKind,
  MediaRecommendationDTO,
  MediaRelationDTO,
  MediaSearchResponseDTO,
  MediaSeasonDTO,
  MediaStaffDTO,
  MediaSummaryDTO,
  MediaVoiceActorDTO,
  NextAiringEpisodeDTO,
  PersonCreditDTO,
  ProfileDTO,
  RankSettingDTO,
  WatchlistItemDTO,
  WatchProviderDTO,
  WatchStatus,
} from "./dtos.js";
import { WATCH_PROVIDER_OFFER_TYPES } from "./dtos.js";
import {
  isDecayRank,
  isRank,
  isValidDecayDays,
  type Rank,
} from "./ranks.js";

export class ContractValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContractValidationError";
  }
}

function fail(path: string, expectation: string): never {
  throw new ContractValidationError(`${path}: expected ${expectation}`);
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(path, "an object");
  }
  return value as Record<string, unknown>;
}

function string(value: unknown, path: string): string {
  if (typeof value !== "string") fail(path, "a string");
  return value;
}

function nullableString(value: unknown, path: string): string | null {
  if (value === null) return null;
  return string(value, path);
}

function optionalString(value: unknown, path: string): string | null | undefined {
  if (value === undefined) return undefined;
  return nullableString(value, path);
}

function httpUrl(value: unknown, path: string): string {
  const result = string(value, path);
  if (!/^https?:\/\/[^\s]+$/i.test(result)) fail(path, "an HTTP(S) URL");
  return result;
}

function nullableNumber(value: unknown, path: string): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(path, "a finite number or null");
  }
  return value;
}

function nullableInteger(value: unknown, path: string): number | null {
  const parsed = nullableNumber(value, path);
  if (parsed !== null && !Number.isInteger(parsed)) {
    fail(path, "an integer or null");
  }
  return parsed;
}

function integer(value: unknown, path: string): number {
  const parsed = nullableInteger(value, path);
  if (parsed === null) fail(path, "an integer");
  return parsed;
}

function nonNegativeInteger(value: unknown, path: string): number {
  const parsed = integer(value, path);
  if (parsed < 0) fail(path, "zero or greater");
  return parsed;
}

function finiteNumber(value: unknown, path: string): number {
  const parsed = nullableNumber(value, path);
  if (parsed === null) fail(path, "a finite number");
  return parsed;
}

function nullableNonNegativeInteger(value: unknown, path: string): number | null {
  const parsed = nullableInteger(value, path);
  if (parsed !== null && parsed < 0) fail(path, "zero or greater");
  return parsed;
}

function boolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") fail(path, "a boolean");
  return value;
}

function strings(value: unknown, path: string): string[] {
  if (!Array.isArray(value)) fail(path, "an array of strings");
  return value.map((entry, index) => string(entry, `${path}[${index}]`));
}

function isoDateTime(value: unknown, path: string): string {
  const parsed = string(value, path);
  if (Number.isNaN(Date.parse(parsed))) fail(path, "an ISO date/time string");
  return parsed;
}

function calendarDate(value: unknown, path: string): string {
  const parsed = string(value, path);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(parsed);
  if (!match) fail(path, "YYYY-MM-DD or null");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsedDate = new Date(Date.UTC(year, month - 1, day));
  if (
    parsedDate.getUTCFullYear() !== year ||
    parsedDate.getUTCMonth() !== month - 1 ||
    parsedDate.getUTCDate() !== day
  ) {
    fail(path, "a valid YYYY-MM-DD date or null");
  }
  return parsed;
}

function nullableCalendarDate(value: unknown, path: string): string | null {
  if (value === null) return null;
  return calendarDate(value, path);
}

function nullableIsoDateTime(value: unknown, path: string): string | null {
  if (value === null) return null;
  return isoDateTime(value, path);
}

export function parseRank(value: unknown, path = "rank"): Rank {
  if (!isRank(value)) fail(path, "an integer rank from 1 to 5");
  return value;
}

const WATCH_STATUSES: WatchStatus[] = [
  "watching",
  "planning",
  "completed",
  "rewatching",
  "paused",
  "dropped",
];

function parseWatchStatus(value: unknown, path: string): WatchStatus {
  if (value === null) return null;
  const parsed = string(value, path);
  if (!WATCH_STATUSES.includes(parsed as WatchStatus)) {
    fail(path, "a supported watch status");
  }
  return parsed as WatchStatus;
}

function parseSeasonProgress(value: unknown, path: string): Record<string, number> {
  const input = record(value, path);
  const result: Record<string, number> = {};
  for (const [season, progress] of Object.entries(input)) {
    if (!/^(0|[1-9][0-9]*)$/.test(season)) {
      fail(`${path}.${season}`, "a canonical season number");
    }
    const count = integer(progress, `${path}.${season}`);
    if (count < 0) fail(`${path}.${season}`, "zero or greater");
    result[season] = count;
  }
  return result;
}

export function parseDecayDays(value: unknown, path = "decayDays"): number {
  if (!isValidDecayDays(value)) {
    fail(path, "an integer from 1 to 365");
  }
  return value;
}

export function parseMediaSummary(value: unknown, path = "media"): MediaSummaryDTO {
  const input = record(value, path);
  const kind = string(input.kind, `${path}.kind`);
  if (kind !== "movie" && kind !== "tv" && kind !== "anime") {
    fail(`${path}.kind`, "movie, tv, or anime");
  }
  const source = string(input.source, `${path}.source`);
  if (source !== "tmdb" && source !== "anilist") {
    fail(`${path}.source`, "tmdb or anilist");
  }
  const releaseDate = nullableString(input.releaseDate, `${path}.releaseDate`);
  if (releaseDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) {
    fail(`${path}.releaseDate`, "YYYY-MM-DD or null");
  }

  return {
    id: string(input.id, `${path}.id`),
    kind,
    title: string(input.title, `${path}.title`),
    originalTitle: nullableString(input.originalTitle, `${path}.originalTitle`),
    overview: string(input.overview, `${path}.overview`),
    posterUrl: nullableString(input.posterUrl, `${path}.posterUrl`),
    backdropUrl: nullableString(input.backdropUrl, `${path}.backdropUrl`),
    releaseDate,
    is_anime_movie: input.is_anime_movie as boolean,
    year: nullableInteger(input.year, `${path}.year`),
    source,
    matchedSeason: nullableString(input.matchedSeason, `${path}.matchedSeason`),
    originCountries: input.originCountries === undefined
      ? []
      : strings(input.originCountries, `${path}.originCountries`),
    originalLanguage: optionalString(
      input.originalLanguage,
      `${path}.originalLanguage`,
    ),
  };
}

function parseMediaKind(value: unknown, path: string): MediaKind {
  const kind = string(value, path);
  if (kind !== "movie" && kind !== "tv" && kind !== "anime") {
    fail(path, "movie, tv, or anime");
  }
  return kind;
}

export function parsePersonCredit(
  value: unknown,
  path = "credit",
): PersonCreditDTO {
  const input = record(value, path);
  const role = string(input.role, `${path}.role`);
  if (role !== "cast" && role !== "crew") {
    fail(`${path}.role`, "cast or crew");
  }
  return {
    personId: nullableString(input.personId, `${path}.personId`),
    name: string(input.name, `${path}.name`),
    role,
    characterOrJob: nullableString(
      input.characterOrJob,
      `${path}.characterOrJob`,
    ),
    profileUrl: nullableString(input.profileUrl, `${path}.profileUrl`),
  };
}

export function parseMediaStaff(
  value: unknown,
  path = "staff",
): MediaStaffDTO {
  const input = record(value, path);
  return {
    name: string(input.name, `${path}.name`),
    role: string(input.role, `${path}.role`),
    imageUrl: nullableString(input.imageUrl, `${path}.imageUrl`),
  };
}

function parseMediaVoiceActor(
  value: unknown,
  path: string,
): MediaVoiceActorDTO {
  const input = record(value, path);
  return {
    name: string(input.name, `${path}.name`),
    imageUrl: nullableString(input.imageUrl, `${path}.imageUrl`),
  };
}

export function parseMediaCharacter(
  value: unknown,
  path = "character",
): MediaCharacterDTO {
  const input = record(value, path);
  if (!Array.isArray(input.voiceActors)) {
    fail(`${path}.voiceActors`, "an array");
  }
  return {
    name: string(input.name, `${path}.name`),
    imageUrl: nullableString(input.imageUrl, `${path}.imageUrl`),
    voiceActors: input.voiceActors.map((actor, index) =>
      parseMediaVoiceActor(actor, `${path}.voiceActors[${index}]`)
    ),
  };
}

export function parseMediaRelation(
  value: unknown,
  path = "relation",
): MediaRelationDTO {
  const input = record(value, path);
  return {
    id: string(input.id, `${path}.id`),
    title: string(input.title, `${path}.title`),
    posterUrl: nullableString(input.posterUrl, `${path}.posterUrl`),
    mediaType: parseMediaKind(input.mediaType, `${path}.mediaType`),
    year: nullableInteger(input.year, `${path}.year`),
    is_anime_movie: !!input.is_anime_movie,
    relationType: string(input.relationType, `${path}.relationType`),
  };
}

export function parseMediaRecommendation(
  value: unknown,
  path = "recommendation",
): MediaRecommendationDTO {
  const input = record(value, path);
  const source = string(input.source, `${path}.source`);
  if (source !== "tmdb" && source !== "anilist") {
    fail(`${path}.source`, "tmdb or anilist");
  }
  return {
    id: string(input.id, `${path}.id`),
    title: string(input.title, `${path}.title`),
    posterUrl: nullableString(input.posterUrl, `${path}.posterUrl`),
    mediaType: parseMediaKind(input.mediaType, `${path}.mediaType`),
    year: nullableInteger(input.year, `${path}.year`),
    is_anime_movie: !!input.is_anime_movie,
    source,
  };
}

function parseNextAiringEpisode(
  value: unknown,
  path: string,
): NextAiringEpisodeDTO | null {
  if (value === null) return null;
  const input = record(value, path);
  return {
    episode: nonNegativeInteger(input.episode, `${path}.episode`),
    airingAt: isoDateTime(input.airingAt, `${path}.airingAt`),
  };
}

export function parseMediaSeason(
  value: unknown,
  path = "season",
): MediaSeasonDTO {
  const input = record(value, path);
  const seasonNumber = integer(input.seasonNumber, `${path}.seasonNumber`);
  if (seasonNumber <= 0) fail(`${path}.seasonNumber`, "a positive integer");
  return {
    seasonNumber,
    name: string(input.name, `${path}.name`),
    episodeCount: nonNegativeInteger(
      input.episodeCount,
      `${path}.episodeCount`,
    ),
    airYear: nullableInteger(input.airYear, `${path}.airYear`),
    posterUrl: nullableString(input.posterUrl, `${path}.posterUrl`),
  };
}

export function parseMediaSeasons(
  value: unknown,
  path = "seasons",
): MediaSeasonDTO[] {
  if (!Array.isArray(value)) fail(path, "an array");
  return value.map((season, index) =>
    parseMediaSeason(season, `${path}[${index}]`)
  );
}

export function parseMediaDetail(
  value: unknown,
  path = "mediaDetail",
): MediaDetailDTO {
  const input = record(value, path);
  const summary = parseMediaSummary(input, path);
  const voteAverage = nullableNumber(input.voteAverage, `${path}.voteAverage`);
  if (voteAverage !== null && (voteAverage < 0 || voteAverage > 10)) {
    fail(`${path}.voteAverage`, "a number from 0 to 10");
  }
  const averageScore = nullableNumber(input.averageScore, `${path}.averageScore`);
  if (averageScore !== null && (averageScore < 0 || averageScore > 100)) {
    fail(`${path}.averageScore`, "a number from 0 to 100");
  }
  const country = string(input.watchProviderCountry, `${path}.watchProviderCountry`);
  if (!/^[A-Z]{2}$/.test(country)) {
    fail(`${path}.watchProviderCountry`, "an uppercase ISO country code");
  }
  const tmdbMediaKind = input.tmdbMediaKind;
  if (
    tmdbMediaKind !== null && tmdbMediaKind !== "movie" && tmdbMediaKind !== "tv"
  ) {
    fail(`${path}.tmdbMediaKind`, "movie, tv, or null");
  }
  if (!Array.isArray(input.cast)) fail(`${path}.cast`, "an array");
  if (!Array.isArray(input.directors)) fail(`${path}.directors`, "an array");
  if (!Array.isArray(input.credits)) fail(`${path}.credits`, "an array");
  if (!Array.isArray(input.animeStaff)) fail(`${path}.animeStaff`, "an array");
  if (!Array.isArray(input.animeCharacters)) {
    fail(`${path}.animeCharacters`, "an array");
  }
  if (!Array.isArray(input.relations)) fail(`${path}.relations`, "an array");
  if (!Array.isArray(input.recommendations)) {
    fail(`${path}.recommendations`, "an array");
  }
  const seasons = parseMediaSeasons(input.seasons, `${path}.seasons`);

  return {
    ...summary,
    genres: strings(input.genres, `${path}.genres`),
    runtimeMinutes: nullableNonNegativeInteger(
      input.runtimeMinutes,
      `${path}.runtimeMinutes`,
    ),
    episodeCount: nullableNonNegativeInteger(
      input.episodeCount,
      `${path}.episodeCount`,
    ),
    totalEpisodes: nullableNonNegativeInteger(
      input.totalEpisodes,
      `${path}.totalEpisodes`,
    ),
    seasonCount: nullableNonNegativeInteger(
      input.seasonCount,
      `${path}.seasonCount`,
    ),
    seasons,
    voteAverage,
    averageScore,
    status: nullableString(input.status, `${path}.status`),
    nextAiringEpisode: parseNextAiringEpisode(
      input.nextAiringEpisode,
      `${path}.nextAiringEpisode`,
    ),
    trailerYoutubeId: nullableString(
      input.trailerYoutubeId,
      `${path}.trailerYoutubeId`,
    ),
    studios: strings(input.studios, `${path}.studios`),
    cast: input.cast.map((credit, index) =>
      parsePersonCredit(credit, `${path}.cast[${index}]`)
    ),
    directors: input.directors.map((credit, index) =>
      parsePersonCredit(credit, `${path}.directors[${index}]`)
    ),
    credits: input.credits.map((credit, index) =>
      parsePersonCredit(credit, `${path}.credits[${index}]`)
    ),
    animeStaff: input.animeStaff.map((staff, index) =>
      parseMediaStaff(staff, `${path}.animeStaff[${index}]`)
    ),
    animeCharacters: input.animeCharacters.map((character, index) =>
      parseMediaCharacter(character, `${path}.animeCharacters[${index}]`)
    ),
    relations: input.relations.map((relation, index) =>
      parseMediaRelation(relation, `${path}.relations[${index}]`)
    ),
    recommendations: input.recommendations.map((recommendation, index) =>
      parseMediaRecommendation(
        recommendation,
        `${path}.recommendations[${index}]`,
      )
    ),
    watchProviderCountry: country,
    watchProviders: parseWatchProviders(input.watchProviders),
    externalStreamingLinks: parseExternalStreamingLinks(
      input.externalStreamingLinks,
    ),
    tmdbId: nullableInteger(input.tmdbId, `${path}.tmdbId`),
    tmdbMediaKind,
    anilistId: nullableInteger(input.anilistId, `${path}.anilistId`),
  };
}

export function parseMediaSearchResponse(
  value: unknown,
): MediaSearchResponseDTO {
  const input = record(value, "response");
  if (!Array.isArray(input.items)) fail("response.items", "an array");
  const page = input.page;
  if (typeof page !== "number" || !Number.isInteger(page) || page < 1) {
    fail("response.page", "a positive integer");
  }
  const sources = record(input.sources, "response.sources");
  const hasMore = boolean(input.hasMore, "response.hasMore");

  return {
    items: input.items.map((item, index) =>
      parseMediaSummary(item, `response.items[${index}]`),
    ),
    page,
    hasMore,
    sources: {
      tmdb: boolean(sources.tmdb, "response.sources.tmdb"),
      anilist: boolean(sources.anilist, "response.sources.anilist"),
    },
    warnings: strings(input.warnings, "response.warnings"),
  };
}

export function parseMediaGlobeDot(
  value: unknown,
  path = "mediaGlobeDot",
): MediaGlobeDotDTO {
  const input = record(value, path);
  const category = string(input.category, `${path}.category`);
  if (category !== "movie" && category !== "tv" && category !== "anime") {
    fail(`${path}.category`, "movie, tv, or anime");
  }
  return {
    id: string(input.id, `${path}.id`),
    title: string(input.title, `${path}.title`),
    category,
    posterUrl: nullableString(input.posterUrl, `${path}.posterUrl`),
    countryCode: string(input.countryCode, `${path}.countryCode`),
    lat: finiteNumber(input.lat, `${path}.lat`),
    lng: finiteNumber(input.lng, `${path}.lng`),
    rating: nullableNumber(input.rating, `${path}.rating`),
    year: nullableInteger(input.year, `${path}.year`),
  };
}

/**
 * Validates the `media-globe` Edge Function response: a WebGL-capped `dots`
 * array plus the true uncapped `totalCount` of matching titles.
 */
export function parseMediaGlobeResponse(
  value: unknown,
): MediaGlobeResponseDTO {
  const input = record(value, "mediaGlobe");
  if (!Array.isArray(input.dots)) fail("mediaGlobe.dots", "an array");
  const totalCount = nonNegativeInteger(input.totalCount, "mediaGlobe.totalCount");
  const category = string(input.category, "mediaGlobe.category");
  if (
    category !== "all" && category !== "movie" &&
    category !== "tv" && category !== "anime"
  ) {
    fail("mediaGlobe.category", "all, movie, tv, or anime");
  }

  return {
    dots: input.dots.map((dot, index) =>
      parseMediaGlobeDot(dot, `mediaGlobe.dots[${index}]`)
    ),
    totalCount,
    category,
  };
}

export function parseWatchlistItem(value: unknown): WatchlistItemDTO {
  const input = record(value, "watchlistItem");
  const rank = parseRank(input.rank, "watchlistItem.rank");
  const status = string(input.status, "watchlistItem.status");
  if (status !== "active" && status !== "watched") {
    fail("watchlistItem.status", "active or watched");
  }
  const decayDays = nullableInteger(input.decayDays, "watchlistItem.decayDays");
  const decayDueAt = nullableIsoDateTime(
    input.decayDueAt,
    "watchlistItem.decayDueAt",
  );
  const watchedEpisodes = integer(
    input.watchedEpisodes,
    "watchlistItem.watchedEpisodes",
  );
  const totalEpisodes = nullableInteger(
    input.totalEpisodes,
    "watchlistItem.totalEpisodes",
  );
  if (watchedEpisodes < 0) {
    fail("watchlistItem.watchedEpisodes", "zero or greater");
  }
  if (totalEpisodes !== null && totalEpisodes < 0) {
    fail("watchlistItem.totalEpisodes", "zero or greater");
  }
  if (totalEpisodes !== null && watchedEpisodes > totalEpisodes) {
    fail("watchlistItem", "watched episodes not greater than total episodes");
  }

  const userScore = nullableNumber(input.userScore, "watchlistItem.userScore");
  if (userScore !== null && (userScore < 0 || userScore > 10)) {
    fail("watchlistItem.userScore", "a number from 0 to 10");
  }
  if (
    userScore !== null &&
    Math.abs(userScore * 10 - Math.round(userScore * 10)) > 1e-8
  ) {
    fail("watchlistItem.userScore", "a number with at most one decimal place");
  }
  const startDate = nullableCalendarDate(
    input.startDate,
    "watchlistItem.startDate",
  );
  const endDate = nullableCalendarDate(input.endDate, "watchlistItem.endDate");
  if (
    startDate !== null &&
    endDate !== null &&
    endDate < startDate
  ) {
    fail("watchlistItem", "an end date on or after the start date");
  }
  const notes = nullableString(input.notes, "watchlistItem.notes");
  if (notes !== null && notes.length > 10000) {
    fail("watchlistItem.notes", "at most 10000 characters");
  }

  if (rank === 5 && (decayDays !== null || decayDueAt !== null)) {
    fail("watchlistItem", "NULL decay fields at Rank 5");
  }
  if (rank !== 5 && decayDays !== null) {
    parseDecayDays(decayDays, "watchlistItem.decayDays");
  }

  return {
    id: string(input.id, "watchlistItem.id"),
    mediaId: string(input.mediaId, "watchlistItem.mediaId"),
    rank,
    status,
    watchStatus: parseWatchStatus(
      input.watchStatus,
      "watchlistItem.watchStatus",
    ),
    isFavorite: boolean(input.isFavorite, "watchlistItem.isFavorite"),
    userScore,
    startDate,
    endDate,
    rewatches: nonNegativeInteger(
      input.rewatches,
      "watchlistItem.rewatches",
    ),
    notes,
    seasonProgress: parseSeasonProgress(
      input.seasonProgress,
      "watchlistItem.seasonProgress",
    ),
    rankEnteredAt: isoDateTime(
      input.rankEnteredAt,
      "watchlistItem.rankEnteredAt",
    ),
    decayDays,
    decayDueAt,
    watchedEpisodes,
    totalEpisodes,
    createdAt: isoDateTime(input.createdAt, "watchlistItem.createdAt"),
    updatedAt: isoDateTime(input.updatedAt, "watchlistItem.updatedAt"),
    media: parseMediaSummary(input.media, "watchlistItem.media"),
  };
}

export function parseEpisodeProgress(value: unknown): EpisodeProgressDTO {
  const input = record(value, "episodeProgress");
  const status = string(input.status, "episodeProgress.status");
  if (status !== "active" && status !== "watched") {
    fail("episodeProgress.status", "active or watched");
  }
  const watchedEpisodes = nonNegativeInteger(
    input.watchedEpisodes,
    "episodeProgress.watchedEpisodes",
  );
  const totalEpisodes = nullableNonNegativeInteger(
    input.totalEpisodes,
    "episodeProgress.totalEpisodes",
  );
  if (totalEpisodes !== null && watchedEpisodes > totalEpisodes) {
    fail("episodeProgress", "watched episodes not greater than total episodes");
  }
  return {
    id: string(input.id, "episodeProgress.id"),
    mediaId: string(input.mediaId, "episodeProgress.mediaId"),
    watchedEpisodes,
    totalEpisodes,
    status,
    completed: status === "watched" && totalEpisodes !== null &&
      totalEpisodes > 0 && watchedEpisodes >= totalEpisodes,
  };
}

export function parseRankSetting(value: unknown): RankSettingDTO {
  const input = record(value, "rankSetting");
  const rank = input.rank;
  if (!isDecayRank(rank)) {
    fail("rankSetting.rank", "an integer rank from 1 to 4");
  }
  return {
    rank,
    decayDays: parseDecayDays(input.decayDays, "rankSetting.decayDays"),
  };
}

export function parseWatchProvider(
  value: unknown,
  path = "watchProvider",
): WatchProviderDTO {
  const input = record(value, path);
  const id = integer(input.id, `${path}.id`);
  if (id <= 0) fail(`${path}.id`, "a positive integer");
  const offerType = string(input.offerType, `${path}.offerType`);
  if (!WATCH_PROVIDER_OFFER_TYPES.some((type) => type === offerType)) {
    fail(`${path}.offerType`, "a supported watch-provider offer type");
  }
  return {
    id,
    name: string(input.name, `${path}.name`),
    logoUrl: nullableString(input.logoUrl, `${path}.logoUrl`),
    offerType: offerType as WatchProviderDTO["offerType"],
    watchUrl: nullableString(input.watchUrl, `${path}.watchUrl`),
  };
}

export function parseWatchProviders(value: unknown): WatchProviderDTO[] {
  if (!Array.isArray(value)) fail("watchProviders", "an array");
  return value.map((provider, index) =>
    parseWatchProvider(provider, `watchProviders[${index}]`)
  );
}

export function parseExternalStreamingLink(
  value: unknown,
  path = "externalStreamingLink",
): ExternalStreamingLinkDTO {
  const input = record(value, path);
  const site = string(input.site, `${path}.site`);
  if (site.trim().length === 0) fail(`${path}.site`, "a non-empty string");
  if (input.type !== "STREAMING") fail(`${path}.type`, "STREAMING");
  return {
    site,
    url: httpUrl(input.url, `${path}.url`),
    type: "STREAMING",
    icon: nullableString(input.icon, `${path}.icon`),
    color: nullableString(input.color, `${path}.color`),
    language: nullableString(input.language, `${path}.language`),
    notes: nullableString(input.notes, `${path}.notes`),
  };
}

export function parseExternalStreamingLinks(value: unknown): ExternalStreamingLinkDTO[] {
  if (!Array.isArray(value)) fail("externalStreamingLinks", "an array");
  return value.map((link, index) =>
    parseExternalStreamingLink(link, `externalStreamingLinks[${index}]`)
  );
}

export function parseProfile(value: unknown): ProfileDTO {
  const input = record(value, "profile");
  const country = nullableString(input.country, "profile.country");
  if (country !== null && !/^[A-Z]{2}$/.test(country)) {
    fail("profile.country", "an uppercase ISO 3166-1 alpha-2 code or null");
  }
  return {
    id: string(input.id, "profile.id"),
    displayName: nullableString(input.displayName, "profile.displayName"),
    country,
    onboardingCompletedAt: nullableIsoDateTime(
      input.onboardingCompletedAt,
      "profile.onboardingCompletedAt",
    ),
  };
}
