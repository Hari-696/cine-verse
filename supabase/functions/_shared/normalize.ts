/**
 * Pure upstream-data normalization and deterministic AniList series grouping.
 * Media IDs are stable upstream placeholders; persistence can replace them with
 * database UUIDs without changing cluster keys or member positions.
 */

import { formatMediaRef } from "./media-ref.ts";

export type MediaSource = "tmdb" | "anilist";
export type MediaKind = "movie" | "tv" | "anime";
export type AnimeSeriesMatchMethod =
  | "tmdb_title_year"
  | "tmdb_external_id"
  | "anilist_representative"
  | "manual";

export interface TmdbSearchResult {
  id: number;
  media_type?: string | null;
  title?: string | null;
  name?: string | null;
  original_title?: string | null;
  original_name?: string | null;
  original_language?: string | null;
  overview?: string | null;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string | null;
  first_air_date?: string | null;
  popularity?: number | null;
  vote_count?: number | null;
  origin_country?: readonly string[] | null;
  production_countries?: readonly { iso_3166_1?: string | null }[] | null;
}

export interface AniListDate {
  year?: number | null;
  month?: number | null;
  day?: number | null;
}

export type AniListMediaFormat =
  | "TV"
  | "TV_SHORT"
  | "ONA"
  | "MOVIE"
  | "OVA"
  | "SPECIAL"
  | "MUSIC"
  | "MANGA"
  | "NOVEL"
  | "ONE_SHOT"
  | (string & Record<PropertyKey, never>);

export interface AniListTitle {
  romaji?: string | null;
  english?: string | null;
  native?: string | null;
  userPreferred?: string | null;
}

export interface AniListCoverImage {
  extraLarge?: string | null;
  large?: string | null;
  medium?: string | null;
}

export interface AniListRelationEdge {
  id?: number | null;
  nodeId?: number | null;
  node?: AniListMedia | null;
  relationType?: string | null;
}

export interface AniListRelationConnection {
  edges?: readonly (AniListRelationEdge | null)[] | null;
  nodes?: readonly (AniListMedia | null)[] | null;
}

export interface AniListMedia {
  id: number;
  type?: string | null;
  format?: AniListMediaFormat | null;
  countryOfOrigin?: string | null;
  title?: AniListTitle | null;
  description?: string | null;
  coverImage?: AniListCoverImage | null;
  bannerImage?: string | null;
  startDate?: AniListDate | null;
  season?: string | null;
  seasonYear?: number | null;
  episodes?: number | null;
  popularity?: number | null;
  relations?: AniListRelationConnection | null;
}

export interface AniListDetailedMedia extends AniListMedia {
  relations?: {
    edges?: ({
      relationType?: string | null;
      node?: AniListDetailedMedia | null;
    } | null)[] | null;
  } | null;
}

export interface MediaSummary {
  id: string;
  source: MediaSource;
  kind: MediaKind;
  title: string;
  originalTitle: string | null;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  releaseDate: string | null;
  year: number | null;
  matchedSeason: string | null;
  originCountries: string[];
  originalLanguage: string | null;
  is_anime_movie: boolean;
}

/** A TMDB TV match attached to one particular AniList member. */
export interface TmdbTvMatch {
  anilistId: number;
  tmdbTvId: number;
  confidence: number;
  method: "tmdb_title_year" | "tmdb_external_id";
}

export type TmdbTvMatchMap = ReadonlyMap<
  number,
  TmdbTvMatch | number | null | undefined
>;
export type TmdbTvMatches = readonly TmdbTvMatch[] | TmdbTvMatchMap;

export interface AnimeSeriesCluster {
  /** Provisional key; resolution can replace it with a TMDB TV key. */
  clusterKey: string;
  representative: AniListMedia;
  representativeId: number;
  members: AniListMedia[];
  /** IDs from the original search page, excluding relation-only discoveries. */
  sourceEntryIds: number[];
  /** True for every one-member component, including side stories. */
  standalone: boolean;
  /** Non-series formats always remain independent anime-only items. */
  animeOnly: boolean;
}

export interface ResolvedAnimeSeriesMember {
  media: AniListMedia;
  memberPosition: number;
  isRepresentative: boolean;
  matchMethod: AnimeSeriesMatchMethod;
  matchConfidence: number;
}

/** The exact descriptor consumed by search/persistence endpoints. */
export interface ResolvedAnimeSeries {
  summary: MediaSummary;
  clusterKey: string;
  tmdbTvId: number | null;
  requiresReview: boolean;
  members: ResolvedAnimeSeriesMember[];
}

/** Backwards-compatible descriptive name for the same resolved shape. */
export type CanonicalAnimeSeries = ResolvedAnimeSeries;

const TMDB_IMAGE_ROOT = "https://image.tmdb.org/t/p";
const SERIES_FORMATS: ReadonlySet<string> = new Set(["TV", "TV_SHORT", "ONA"]);
const PREQUEL_SEQUEL: ReadonlySet<string> = new Set(["PREQUEL", "SEQUEL"]);

function nonEmpty(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function validId(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

function validYear(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 &&
    value <= 9999;
}

function validMonth(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 &&
    value <= 12;
}

function validDay(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 &&
    value <= 31;
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

/** Convert a partial AniList date to a sortable/displayable calendar date. */
export function normalizeAniListDate(
  date: AniListDate | null | undefined,
): string | null {
  if (!date || !validYear(date.year)) return null;
  const month = validMonth(date.month) ? date.month : 1;
  const day = validDay(date.day) ? date.day : 1;
  return `${pad(date.year, 4)}-${pad(month)}-${pad(day)}`;
}

/** TMDB dates are already ISO-like; reject anything except YYYY-MM-DD. */
export function normalizeTmdbDate(value: string | null | undefined): string | null {
  const date = nonEmpty(value);
  if (!date) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return validYear(year) && validMonth(month) && validDay(day) ? date : null;
}

/** Normalize a TMDB path, using w500 for posters and w1280 for backdrops. */
export function normalizeTmdbImagePath(
  path: string | null | undefined,
  backdrop = false,
): string | null {
  const value = nonEmpty(path);
  if (!value) return null;

  const size = backdrop ? "w1280" : "w500";
  const tmdbUrl = /^https?:\/\/image\.tmdb\.org\/t\/p\/[^/]+(\/.+)$/i.exec(value);
  if (tmdbUrl?.[1]) return `${TMDB_IMAGE_ROOT}/${size}${tmdbUrl[1]}`;
  if (/^https?:\/\//i.test(value)) return value;
  return `${TMDB_IMAGE_ROOT}/${size}/${value.replace(/^\/+/, "")}`;
}

function decodeHtmlEntities(value: string): string {
  const named: Readonly<Record<string, string>> = {
    amp: "&",
    apos: "'",
    gt: ">",
    hellip: "…",
    laquo: "«",
    ldquo: "“",
    lsquo: "‘",
    lt: "<",
    mdash: "—",
    nbsp: " ",
    ndash: "–",
    quot: '"',
    raquo: "»",
    rdquo: "”",
    rsquo: "’",
  };

  return value.replace(
    /&(#x[\da-f]+|#\d+|[a-z]+);/gi,
    (entity, code: string) => {
      if (code[0] === "#") {
        const hexadecimal = code[1]?.toLowerCase() === "x";
        const number = Number.parseInt(
          code.slice(hexadecimal ? 2 : 1),
          hexadecimal ? 16 : 10,
        );
        if (!Number.isFinite(number) || number < 0 || number > 0x10ffff) return entity;
        try {
          return String.fromCodePoint(number);
        } catch {
          return entity;
        }
      }
      return named[code.toLowerCase()] ?? entity;
    },
  );
}

/** Strip AniList markup without relying on DOM APIs. */
export function stripAniListHtml(value: string | null | undefined): string {
  if (!value) return "";
  const withLineBreaks = value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li)>/gi, "\n");
  return decodeHtmlEntities(withLineBreaks.replace(/<[^>]*>/g, ""))
    .replace(/\r\n?/g, "\n")
    .replace(/[\t \u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function getAniListTitle(media: AniListMedia): string {
  const title = media.title;
  return nonEmpty(title?.userPreferred) ??
    nonEmpty(title?.english) ??
    nonEmpty(title?.romaji) ??
    nonEmpty(title?.native) ??
    `AniList ${media.id}`;
}

export function getAniListOriginalTitle(media: AniListMedia): string | null {
  return nonEmpty(media.title?.native) ??
    nonEmpty(media.title?.romaji) ??
    nonEmpty(media.title?.english);
}

export function normalizeAniListMedia(
  media: AniListMedia,
  matchedSeason: string | null = null,
): MediaSummary {
  const releaseDate = normalizeAniListDate(media.startDate);
  const dateYear = validYear(media.startDate?.year) ? media.startDate.year : null;
  const seasonYear = validYear(media.seasonYear) ? media.seasonYear : null;
  const originCountries: string[] = media.countryOfOrigin
    ? [media.countryOfOrigin]
    : ["JP"];
  return {
    id: formatMediaRef({
      type: "external",
      identity: {
        source: "anilist",
        mediaKind: "anime",
        externalId: String(media.id),
      },
    }),
    source: "anilist",
    kind: "anime",
    title: getAniListTitle(media),
    originalTitle: getAniListOriginalTitle(media),
    overview: stripAniListHtml(media.description),
    posterUrl: nonEmpty(media.coverImage?.extraLarge) ??
      nonEmpty(media.coverImage?.large) ??
      nonEmpty(media.coverImage?.medium),
    backdropUrl: nonEmpty(media.bannerImage),
    releaseDate,
    year: dateYear ?? seasonYear ??
      (releaseDate ? Number(releaseDate.slice(0, 4)) : null),
    matchedSeason,
    originCountries,
    originalLanguage: "ja",
    is_anime_movie: media.format === "MOVIE",
  };
}

/** Normalize any AniList entry that will be displayed as its own anime item. */
export function normalizeStandaloneAnime(media: AniListMedia): MediaSummary {
  return normalizeAniListMedia(media);
}

export function normalizeTmdbSearchResult(
  result: TmdbSearchResult,
  matchedSeason: string | null = null,
): MediaSummary {
  const hasTvTitle = nonEmpty(result.name) !== null ||
    nonEmpty(result.original_name) !== null;
  const kind: "movie" | "tv" = result.media_type === "movie"
    ? "movie"
    : result.media_type === "tv" || hasTvTitle
    ? "tv"
    : "movie";
  const title = kind === "tv"
    ? nonEmpty(result.name) ?? nonEmpty(result.title)
    : nonEmpty(result.title) ?? nonEmpty(result.name);
  const originalTitle = kind === "tv"
    ? nonEmpty(result.original_name) ?? nonEmpty(result.original_title)
    : nonEmpty(result.original_title) ?? nonEmpty(result.original_name);
  const releaseDate = normalizeTmdbDate(
    kind === "tv"
      ? result.first_air_date ?? result.release_date
      : result.release_date ?? result.first_air_date,
  );
  const originCountries: string[] = (result.origin_country ?? [])
    .filter((code): code is string => typeof code === "string" && code.length > 0);
  return {
    id: formatMediaRef({
      type: "external",
      identity: {
        source: "tmdb",
        mediaKind: kind,
        externalId: String(result.id),
      },
    }),
    source: "tmdb",
    kind,
    title: title ?? `TMDB ${result.id}`,
    originalTitle,
    overview: result.overview?.trim() ?? "",
    posterUrl: normalizeTmdbImagePath(result.poster_path),
    backdropUrl: normalizeTmdbImagePath(result.backdrop_path, true),
    releaseDate,
    year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    matchedSeason,
    originCountries,
    originalLanguage: nonEmpty(result.original_language),
    is_anime_movie: kind === "movie" && originCountries.includes("JP"),
  };
}

/** Normalize a TMDB movie/TV search result for endpoint responses. */
export function normalizeTmdbSummary(result: TmdbSearchResult): MediaSummary {
  return normalizeTmdbSearchResult(result);
}

/** Force TV semantics for anime matches, even when using a multi-search result. */
export function normalizeTmdbTvResult(
  result: TmdbSearchResult,
  tmdbId = result.id,
  matchedSeason: string | null = null,
): MediaSummary {
  const normalized = normalizeTmdbSearchResult(
    { ...result, media_type: "tv" },
    matchedSeason,
  );
  return {
    ...normalized,
    id: formatMediaRef({
      type: "external",
      identity: {
        source: "tmdb",
        mediaKind: "tv",
        externalId: String(tmdbId),
      },
    }),
    kind: "tv",
  };
}

/** Accent/case/punctuation-insensitive title normalization for search ranking. */
export function normalizeSearchTitle(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export type TitleMatchTier = 0 | 1 | 2 | 3;

/** Exact > starts-with > contains > other, across display and original titles. */
export function mediaTitleMatchTier(
  query: string,
  summary: Pick<MediaSummary, "title" | "originalTitle">,
): TitleMatchTier {
  const needle = normalizeSearchTitle(query);
  if (!needle) return 0;
  let tier: TitleMatchTier = 0;
  for (const title of [summary.title, summary.originalTitle]) {
    const candidate = normalizeSearchTitle(title);
    if (!candidate) continue;
    const nextTier: TitleMatchTier = candidate === needle
      ? 3
      : candidate.startsWith(needle)
      ? 2
      : candidate.includes(needle)
      ? 1
      : 0;
    if (nextTier > tier) tier = nextTier;
  }
  return tier;
}

export interface MediaRankCandidate {
  summary: MediaSummary;
  /** TMDB engagement is read from popularity and vote_count only. */
  tmdb?: Pick<TmdbSearchResult, "popularity" | "vote_count"> | null;
  anilistPopularity?: number | null;
  canonicalTmdbLinked?: boolean;
  /** Upstream format used to rank main formats (TV, MOVIE) ahead of secondary ones. */
  format?: AniListMediaFormat | null;
}

export interface MediaRankScore {
  score: number;
  titleTier: TitleMatchTier;
  engagement: number;
}

export type RankedMediaCandidate = MediaRankCandidate & MediaRankScore;

function boundedLogSignal(value: number | null | undefined, scale: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0;
  return Math.min(1, Math.log1p(value) / Math.log1p(scale));
}

function engagementScore(candidate: MediaRankCandidate): number {
  const tmdbPopularity = boundedLogSignal(candidate.tmdb?.popularity, 500);
  const tmdbVotes = boundedLogSignal(candidate.tmdb?.vote_count, 20_000);
  const tmdb = tmdbPopularity * 0.45 + tmdbVotes * 0.55;
  const anilist = boundedLogSignal(candidate.anilistPopularity, 1_000_000);
  return Math.max(tmdb, anilist);
}

/** Main formats (TV, MOVIE) rank ahead of secondary formats (OVA, ONA, SPECIAL, …). */
function formatRank(format: AniListMediaFormat | null | undefined): number {
  switch (format?.toUpperCase()) {
    case "TV":
    case "MOVIE":
      return 0;
    default:
      return 1;
  }
}

/** Higher score first, then TMDB-linked, newer release, title, and stable ID. */
export function compareRankedMediaCandidates(
  left: RankedMediaCandidate,
  right: RankedMediaCandidate,
): number {
  const linkedLeft = left.canonicalTmdbLinked ?? left.summary.source === "tmdb";
  const linkedRight = right.canonicalTmdbLinked ?? right.summary.source === "tmdb";
  return right.score - left.score ||
    Number(linkedRight) - Number(linkedLeft) ||
    (right.summary.year ?? 0) - (left.summary.year ?? 0) ||
    normalizeSearchTitle(left.summary.title).localeCompare(
      normalizeSearchTitle(right.summary.title),
      "en",
    ) ||
    left.summary.id.localeCompare(right.summary.id, "en");
}

/** Drop later candidates that clearly duplicate an earlier (richer) one by title + year. */
export function dedupeByTitleAndYear<T extends { summary: MediaSummary }>(
  items: readonly T[],
): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const key = `${normalizeSearchTitle(item.summary.title)}|${
      item.summary.year ?? null
    }`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

/**
 * Unified cross-source scoring. Fixed log scales keep TMDB and AniList signals
 * comparable without letting a single runaway popularity value dominate.
 */
export function rankMediaResults<T extends MediaRankCandidate>(
  query: string,
  candidates: readonly T[],
): (T & MediaRankScore)[] {
  return candidates.map((candidate) => {
    const titleTier = mediaTitleMatchTier(query, candidate.summary);
    const engagement = engagementScore(candidate);
    // Score orders by: exact title match first, then main formats (TV/MOVIE)
    // ahead of secondary formats, then engagement/popularity descending.
    const score = Number(
      (titleTier * 100_000 - formatRank(candidate.format) * 1_000 +
        engagement * 100)
        .toFixed(6),
    );
    return {
      ...candidate,
      titleTier,
      engagement,
      score,
    };
  }).sort(compareRankedMediaCandidates);
}

export interface AnimeMovieMatch {
  anilistId: number;
  tmdbMovieId: number;
  matchType: "exact" | "normalized";
}

function aniListMovieTitles(media: AniListMedia): string[] {
  return [
    media.title?.english,
    media.title?.romaji,
    media.title?.native,
    media.title?.userPreferred,
  ].filter((title): title is string => Boolean(nonEmpty(title)));
}

function tmdbMovieTitles(result: TmdbSearchResult): string[] {
  return [result.title, result.name, result.original_title, result.original_name]
    .filter((title): title is string => Boolean(nonEmpty(title)));
}

function relaxedMovieTitles(title: string): Set<string> {
  const variants = new Set<string>();
  const withoutPart = (value: string) =>
    value.replace(/\b(?:part|chapter|episode)\s+(?:\d+|[ivx]+)$/, "").trim();
  const full = normalizeSearchTitle(title);
  if (full) {
    variants.add(withoutPart(full));
    // Subtitle removal is only a fallback; global one-to-one uniqueness below
    // prevents unrelated movies from being merged merely by franchise name.
    const prefix = title.split(/\s*(?::|~|–|—)\s*/, 1)[0];
    const normalizedPrefix = withoutPart(normalizeSearchTitle(prefix));
    if (normalizedPrefix.length >= 4) variants.add(normalizedPrefix);
  }
  variants.delete("");
  return variants;
}

function releaseYear(value: string | null | undefined): number | null {
  const normalized = normalizeTmdbDate(value);
  return normalized ? Number(normalized.slice(0, 4)) : null;
}

/**
 * Match only clear, unique AniList MOVIE <-> TMDB movie pairs. TV clustering is
 * deliberately separate and untouched. Exact titles are considered first;
 * subtitle/part-normalized titles are a conservative fallback with +/-1 year.
 */
export function matchAnimeMoviesToTmdb(
  tmdbResults: readonly TmdbSearchResult[],
  animeEntries: readonly AniListMedia[],
): AnimeMovieMatch[] {
  const movies = tmdbResults.filter((result) => result.media_type === "movie");
  const animeMovies = animeEntries.filter((entry) => entry.format === "MOVIE");
  const tentative: AnimeMovieMatch[] = [];

  for (const anime of animeMovies) {
    const animeYear = validYear(anime.startDate?.year)
      ? anime.startDate.year
      : validYear(anime.seasonYear)
      ? anime.seasonYear
      : null;
    if (animeYear === null) continue;
    const animeTitles = aniListMovieTitles(anime);
    const exactTitles = new Set(animeTitles.map(normalizeSearchTitle));
    const relaxedTitles = new Set(
      animeTitles.flatMap((title) => [...relaxedMovieTitles(title)]),
    );
    const inYearWindow = movies.filter((movie) => {
      const movieYear = releaseYear(movie.release_date ?? movie.first_air_date);
      return movieYear !== null && Math.abs(movieYear - animeYear) <= 1;
    });

    const exact = inYearWindow.filter((movie) =>
      tmdbMovieTitles(movie).some((title) => exactTitles.has(normalizeSearchTitle(title)))
    );
    const relaxed = exact.length > 0
      ? []
      : inYearWindow.filter((movie) =>
        tmdbMovieTitles(movie).some((title) =>
          [...relaxedMovieTitles(title)].some((variant) => relaxedTitles.has(variant))
        )
      );
    const matchType = exact.length > 0 ? "exact" : "normalized";
    const uniqueIds = new Set(
      (exact.length > 0 ? exact : relaxed).map((movie) => movie.id),
    );
    if (uniqueIds.size === 1) {
      tentative.push({
        anilistId: anime.id,
        tmdbMovieId: uniqueIds.values().next().value as number,
        matchType,
      });
    }
  }

  const byTmdbId = new Map<number, AnimeMovieMatch[]>();
  for (const match of tentative) {
    const entries = byTmdbId.get(match.tmdbMovieId) ?? [];
    entries.push(match);
    byTmdbId.set(match.tmdbMovieId, entries);
  }
  return tentative
    .filter((match) => byTmdbId.get(match.tmdbMovieId)?.length === 1)
    .sort((left, right) =>
      left.anilistId - right.anilistId || left.tmdbMovieId - right.tmdbMovieId
    );
}

export function isAnimeSeriesFormat(
  format: AniListMediaFormat | null | undefined,
): boolean {
  return format !== null && format !== undefined &&
    SERIES_FORMATS.has(format.toUpperCase());
}

/**
 * Classify a title as Japanese animation when it carries the Animation genre
 * and is Japanese by original language or origin country. Mirrors the
 * Anime-Movie rule for Japanese animated films but applies to TV series too.
 */
export function isJapaneseAnimation(
  kind: "movie" | "tv" | "anime",
  genres: readonly string[],
  originCountries: readonly string[],
  originalLanguage: string | null,
): boolean {
  if (kind === "anime") return true;
  const hasAnimation = genres.some(
    (genre) => /^animation$/i.test(genre),
  );
  const isJapanese = originalLanguage?.toLowerCase() === "ja" ||
    originCountries.includes("JP");
  return hasAnimation && isJapanese;
}

interface CollectedMedia {
  media: AniListMedia;
  order: number;
  searchEntry: boolean;
  expanded: boolean;
}

function relationNodes(media: AniListMedia): AniListMedia[] {
  const nodes: AniListMedia[] = [];
  for (const edge of media.relations?.edges ?? []) {
    if (edge?.node && validId(edge.node.id)) nodes.push(edge.node);
  }
  for (const node of media.relations?.nodes ?? []) {
    if (node && validId(node.id)) nodes.push(node);
  }
  return nodes;
}

/** Earliest partial date first, missing dates last, then lowest AniList ID. */
function compareAniListMedia(left: AniListMedia, right: AniListMedia): number {
  const leftHasDate = validYear(left.startDate?.year);
  const rightHasDate = validYear(right.startDate?.year);
  if (leftHasDate !== rightHasDate) return leftHasDate ? -1 : 1;
  if (leftHasDate && rightHasDate) {
    const leftYear = left.startDate?.year as number;
    const rightYear = right.startDate?.year as number;
    if (leftYear !== rightYear) return leftYear - rightYear;
    const leftMonth = validMonth(left.startDate?.month) ? left.startDate.month : 1;
    const rightMonth = validMonth(right.startDate?.month) ? right.startDate.month : 1;
    if (leftMonth !== rightMonth) return leftMonth - rightMonth;
    const leftDay = validDay(left.startDate?.day) ? left.startDate.day : 1;
    const rightDay = validDay(right.startDate?.day) ? right.startDate.day : 1;
    if (leftDay !== rightDay) return leftDay - rightDay;
  }
  return left.id - right.id;
}

/**
 * Build undirected components from PREQUEL/SEQUEL edges only. All discovered
 * nodes are returned; excluded formats and side-story/spin-off nodes remain
 * independent unless they have their own allowed PREQUEL/SEQUEL component.
 */
export function buildAnimeClusters(
  entries: readonly AniListMedia[],
): AnimeSeriesCluster[] {
  const collected = new Map<number, CollectedMedia>();
  const queue: number[] = [];
  let nextOrder = 0;

  const collect = (media: AniListMedia, searchEntry: boolean): void => {
    if (!validId(media.id)) return;
    const existing = collected.get(media.id);
    if (!existing) {
      collected.set(media.id, {
        media,
        order: nextOrder++,
        searchEntry,
        expanded: false,
      });
      queue.push(media.id);
      return;
    }

    if (searchEntry) existing.searchEntry = true;
    // Prefer a recursive/direct copy that actually contains relations. Never
    // replace a fully supplied search entry with a shallow relation node.
    if (
      media.relations &&
      (!existing.media.relations || (searchEntry && existing.media !== media))
    ) {
      existing.media = media;
      existing.expanded = false;
      queue.push(media.id);
    }
  };

  // Seed every search entry first so shallow relation copies cannot replace them.
  for (const entry of entries) collect(entry, true);

  for (let cursor = 0; cursor < queue.length; cursor++) {
    const id = queue[cursor];
    if (id === undefined) continue;
    const record = collected.get(id);
    if (!record || record.expanded) continue;
    record.expanded = true;
    for (const node of relationNodes(record.media)) collect(node, false);
  }

  const parent = new Map<number, number>();
  for (const id of collected.keys()) parent.set(id, id);
  const find = (id: number): number => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root) as number;
    let current = id;
    while (current !== root) {
      const next = parent.get(current) as number;
      parent.set(current, root);
      current = next;
    }
    return root;
  };
  const union = (left: number, right: number): void => {
    const leftRoot = find(left);
    const rightRoot = find(right);
    if (leftRoot === rightRoot) return;
    if (leftRoot < rightRoot) parent.set(rightRoot, leftRoot);
    else parent.set(leftRoot, rightRoot);
  };

  for (const record of collected.values()) {
    const source = record.media;
    if (!isAnimeSeriesFormat(source.format)) continue;
    for (const edge of source.relations?.edges ?? []) {
      if (!edge || !PREQUEL_SEQUEL.has(edge.relationType?.toUpperCase() ?? "")) continue;
      const targetId = edge.node?.id ?? edge.nodeId;
      if (targetId === undefined || targetId === null || !validId(targetId)) continue;
      const target = collected.get(targetId)?.media;
      if (target && isAnimeSeriesFormat(target.format)) union(source.id, target.id);
    }
  }

  const components = new Map<number, AniListMedia[]>();
  for (const record of collected.values()) {
    const root = find(record.media.id);
    const members = components.get(root);
    if (members) members.push(record.media);
    else components.set(root, [record.media]);
  }

  const clusters = [...components.values()].map((members): AnimeSeriesCluster => {
    members.sort(compareAniListMedia);
    const representative = members[0] as AniListMedia;
    const sourceEntryIds = members
      .filter((member) => collected.get(member.id)?.searchEntry)
      .map((member) => member.id)
      .sort((left, right) => left - right);
    return {
      clusterKey: `anilist:${representative.id}`,
      representative,
      representativeId: representative.id,
      members,
      sourceEntryIds,
      standalone: members.length === 1,
      animeOnly: members.some((member) => !isAnimeSeriesFormat(member.format)),
    };
  });

  // Keep search/discovery order for cards; chronology controls every member list.
  clusters.sort((left, right) => {
    const leftOrder = Math.min(
      ...left.members.map((member) => collected.get(member.id)?.order ?? 0),
    );
    const rightOrder = Math.min(
      ...right.members.map((member) => collected.get(member.id)?.order ?? 0),
    );
    return leftOrder - rightOrder || left.representativeId - right.representativeId;
  });
  return clusters;
}

function clampConfidence(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

function flattenMatches(matches: TmdbTvMatches): TmdbTvMatch[] {
  if (Array.isArray(matches)) return [...matches];
  const flattened: TmdbTvMatch[] = [];
  for (const [anilistId, value] of matches as TmdbTvMatchMap) {
    if (value === null || value === undefined) continue;
    if (typeof value === "number") {
      // Numeric map shorthand has no stronger evidence than title/year matching.
      flattened.push({
        anilistId,
        tmdbTvId: value,
        confidence: 0.8,
        method: "tmdb_title_year",
      });
    } else {
      flattened.push({
        ...value,
        anilistId: validId(value.anilistId) ? value.anilistId : anilistId,
      });
    }
  }
  return flattened;
}

interface PendingGroup {
  members: AniListMedia[];
  tmdbTvId: number | null;
  matches: Map<number, TmdbTvMatch>;
  requiresReview: boolean;
  sourceEntryIds: Set<number>;
}

function pendingGroup(
  cluster: AnimeSeriesCluster,
  members: AniListMedia[],
  tmdbTvId: number | null,
  matches: Map<number, TmdbTvMatch>,
  requiresReview: boolean,
): PendingGroup {
  return {
    members,
    tmdbTvId,
    matches,
    requiresReview,
    sourceEntryIds: new Set(cluster.sourceEntryIds),
  };
}

function matchedSeasonForGroup(
  members: readonly AniListMedia[],
  representativeId: number,
  sourceEntryIds: ReadonlySet<number>,
): string | null {
  for (const member of members) {
    if (!sourceEntryIds.has(member.id)) continue;
    return member.id === representativeId ? null : getAniListTitle(member);
  }
  return null;
}

function compareMatchEvidence(
  left: TmdbTvMatch,
  right: TmdbTvMatch,
): number {
  const confidenceDifference = clampConfidence(right.confidence) -
    clampConfidence(left.confidence);
  if (confidenceDifference !== 0) return confidenceDifference;
  if (left.method !== right.method) return left.method === "tmdb_external_id" ? -1 : 1;
  return left.anilistId - right.anilistId;
}

function strongestMatch(matches: ReadonlyMap<number, TmdbTvMatch>): TmdbTvMatch {
  const ordered = [...matches.values()].sort(compareMatchEvidence);
  return ordered[0] as TmdbTvMatch;
}

function finalizeGroup(group: PendingGroup): ResolvedAnimeSeries {
  // This also protects persistence if manually supplied clusters overlap.
  const uniqueMembers = new Map<number, AniListMedia>();
  for (const member of group.members) {
    if (!uniqueMembers.has(member.id)) uniqueMembers.set(member.id, member);
  }
  const members = [...uniqueMembers.values()].sort(compareAniListMedia);
  const representative = members[0] as AniListMedia;
  const matchedSeason = group.tmdbTvId === null
    ? null
    : matchedSeasonForGroup(members, representative.id, group.sourceEntryIds);
  const animeSummary = normalizeAniListMedia(representative, matchedSeason);
  const summary: MediaSummary = group.tmdbTvId === null ? animeSummary : {
    ...animeSummary,
    id: `tmdb:tv:${group.tmdbTvId}`,
    source: "tmdb",
    kind: "anime",
  };
  const match = group.tmdbTvId === null ? null : strongestMatch(group.matches);
  const matchMethod: AnimeSeriesMatchMethod = match?.method ?? "anilist_representative";
  const matchConfidence = match ? clampConfidence(match.confidence) : 1;

  return {
    summary,
    clusterKey: group.tmdbTvId === null
      ? `anilist:${representative.id}`
      : `tmdb:tv:${group.tmdbTvId}`,
    tmdbTvId: group.tmdbTvId,
    requiresReview: group.requiresReview,
    members: members.map((member, index) => ({
      media: member,
      memberPosition: index + 1,
      isRepresentative: member.id === representative.id,
      matchMethod,
      matchConfidence,
    })),
  };
}

/**
 * Resolve canonical series without ever arbitrarily merging conflicts. A final
 * global pass merges separate graph components that resolved to the same TMDB
 * TV ID, then recomputes chronology and exactly one representative.
 */
export function resolveCanonicalAnimeSeries(
  clusters: readonly AnimeSeriesCluster[],
  matches: TmdbTvMatches,
): ResolvedAnimeSeries[] {
  const allMatches = flattenMatches(matches);
  const pending: PendingGroup[] = [];
  const matchedByTmdbId = new Map<number, PendingGroup>();

  const appendGroup = (group: PendingGroup): void => {
    if (group.tmdbTvId === null) {
      pending.push(group);
      return;
    }
    const existing = matchedByTmdbId.get(group.tmdbTvId);
    if (!existing) {
      matchedByTmdbId.set(group.tmdbTvId, group);
      pending.push(group);
      return;
    }

    existing.members.push(...group.members);
    existing.requiresReview = existing.requiresReview || group.requiresReview;
    for (const id of group.sourceEntryIds) existing.sourceEntryIds.add(id);
    for (const [anilistId, match] of group.matches) {
      const current = existing.matches.get(anilistId);
      if (!current || compareMatchEvidence(match, current) < 0) {
        existing.matches.set(anilistId, match);
      }
    }
  };

  for (const cluster of clusters) {
    const memberIds = new Set(cluster.members.map((member) => member.id));
    const matchesByMember = new Map<number, Map<number, TmdbTvMatch>>();
    for (const match of allMatches) {
      if (!memberIds.has(match.anilistId) || !validId(match.tmdbTvId)) continue;
      let byTmdbId = matchesByMember.get(match.anilistId);
      if (!byTmdbId) {
        byTmdbId = new Map<number, TmdbTvMatch>();
        matchesByMember.set(match.anilistId, byTmdbId);
      }
      const existing = byTmdbId.get(match.tmdbTvId);
      if (!existing || compareMatchEvidence(match, existing) < 0) {
        byTmdbId.set(match.tmdbTvId, match);
      }
    }

    // MOVIE/OVA/SPECIAL/other formats never receive a TMDB TV series match.
    if (cluster.animeOnly || matchesByMember.size === 0) {
      appendGroup(pendingGroup(
        cluster,
        cluster.members,
        null,
        new Map<number, TmdbTvMatch>(),
        false,
      ));
      continue;
    }

    const unambiguousMatches = new Map<number, TmdbTvMatch>();
    const allTmdbIds = new Set<number>();
    for (const [anilistId, byTmdbId] of matchesByMember) {
      for (const tmdbTvId of byTmdbId.keys()) allTmdbIds.add(tmdbTvId);
      if (byTmdbId.size === 1) {
        const match = byTmdbId.values().next().value as TmdbTvMatch;
        unambiguousMatches.set(anilistId, match);
      }
    }

    if (allTmdbIds.size === 1) {
      const tmdbTvId = allTmdbIds.values().next().value as number;
      appendGroup(
        pendingGroup(cluster, cluster.members, tmdbTvId, unambiguousMatches, false),
      );
      continue;
    }

    // Ambiguous members stay unmatched rather than being assigned arbitrarily.
    const assigned = new Set<number>();
    for (const tmdbTvId of [...allTmdbIds].sort((left, right) => left - right)) {
      const groupMatches = new Map<number, TmdbTvMatch>();
      for (const [anilistId, match] of unambiguousMatches) {
        if (match.tmdbTvId === tmdbTvId) groupMatches.set(anilistId, match);
      }
      if (groupMatches.size === 0) continue;
      const groupMembers = cluster.members.filter((member) =>
        groupMatches.has(member.id)
      );
      for (const member of groupMembers) assigned.add(member.id);
      appendGroup(pendingGroup(cluster, groupMembers, tmdbTvId, groupMatches, true));
    }

    const unmatched = cluster.members.filter((member) => !assigned.has(member.id));
    if (unmatched.length > 0) {
      appendGroup(pendingGroup(
        cluster,
        unmatched,
        null,
        new Map<number, TmdbTvMatch>(),
        true,
      ));
    }
  }

  return pending.map(finalizeGroup);
}
