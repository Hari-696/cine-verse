/**
 * Pure upstream-data normalization and deterministic AniList series grouping.
 * Media IDs are stable upstream placeholders; persistence can replace them with
 * database UUIDs without changing cluster keys or member positions.
 */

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
  overview?: string | null;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string | null;
  first_air_date?: string | null;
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
  title?: AniListTitle | null;
  description?: string | null;
  coverImage?: AniListCoverImage | null;
  bannerImage?: string | null;
  startDate?: AniListDate | null;
  season?: string | null;
  seasonYear?: number | null;
  relations?: AniListRelationConnection | null;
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
  return {
    id: `anilist:${media.id}`,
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
  return {
    id: `tmdb:${kind}:${result.id}`,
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
  return { ...normalized, id: `tmdb:tv:${tmdbId}`, kind: "tv" };
}

export function isAnimeSeriesFormat(
  format: AniListMediaFormat | null | undefined,
): boolean {
  return format !== null && format !== undefined &&
    SERIES_FORMATS.has(format.toUpperCase());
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
