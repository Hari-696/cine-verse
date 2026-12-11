import type {
  ExternalStreamingLinkDTO,
  MediaSearchResponseDTO,
  MediaSummaryDTO,
  ProfileDTO,
  RankSettingDTO,
  WatchlistItemDTO,
  WatchProviderDTO,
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

function nullableIsoDateTime(value: unknown, path: string): string | null {
  if (value === null) return null;
  return isoDateTime(value, path);
}

export function parseRank(value: unknown, path = "rank"): Rank {
  if (!isRank(value)) fail(path, "an integer rank from 1 to 5");
  return value;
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
    year: nullableInteger(input.year, `${path}.year`),
    source,
    matchedSeason: nullableString(input.matchedSeason, `${path}.matchedSeason`),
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
