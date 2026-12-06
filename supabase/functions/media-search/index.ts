import { requireUser } from "../_shared/auth.ts";
import { searchAniList } from "../_shared/anilist.ts";
import {
  attachExternalIdentity,
  persistMediaSummary,
  persistSeriesMembers,
} from "../_shared/catalog.ts";
import {
  type AniListMedia,
  buildAnimeClusters,
  compareRankedMediaCandidates,
  matchAnimeMoviesToTmdb,
  type MediaRankCandidate,
  type MediaRankScore,
  type MediaSummary,
  normalizeStandaloneAnime,
  normalizeTmdbSummary,
  rankMediaResults,
  resolveCanonicalAnimeSeries,
  type ResolvedAnimeSeries,
  type TmdbSearchResult,
  type TmdbTvMatch,
} from "../_shared/normalize.ts";
import {
  errorResponse,
  HttpError,
  jsonResponse,
  positiveInteger,
  preflight,
  requireMethod,
} from "../_shared/http.ts";
import { searchTmdbMulti, searchTmdbTv } from "../_shared/tmdb.ts";

const SERIES_FORMATS = new Set(["TV", "TV_SHORT", "ONA"]);

function comparableTitle(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function matchTmdbTv(media: AniListMedia): Promise<TmdbTvMatch | null> {
  const titles = [media.title?.english, media.title?.romaji, media.title?.native]
    .filter((title): title is string => Boolean(title))
    .filter((title, index, all) =>
      all.findIndex((candidate) =>
        comparableTitle(candidate) === comparableTitle(title)
      ) === index
    );
  const expectedTitles = new Set(titles.map(comparableTitle));
  const year = media.startDate?.year ?? null;

  for (const title of titles.slice(0, 2)) {
    const response = await searchTmdbTv(title, year);
    const candidates = response.results.flatMap((candidate) => {
      if (candidate.media_type != null && candidate.media_type !== "tv") return [];
      const candidateTitles = [candidate.name, candidate.original_name].map(
        comparableTitle,
      );
      if (!candidateTitles.some((candidateTitle) => expectedTitles.has(candidateTitle))) {
        return [];
      }
      const candidateYear = candidate.first_air_date
        ? Number(candidate.first_air_date.slice(0, 4))
        : null;
      if (year !== null && candidateYear !== year) return [];
      return [{
        anilistId: media.id,
        tmdbTvId: candidate.id,
        confidence: year !== null && candidateYear === year ? 0.98 : 0.88,
        method: "tmdb_title_year" as const,
      }];
    });
    candidates.sort((a, b) => b.confidence - a.confidence || a.tmdbTvId - b.tmdbTvId);
    if (candidates[0]) return candidates[0];
  }
  return null;
}

async function resolveMatches(
  clusters: ReturnType<typeof buildAnimeClusters>,
  warnings: string[],
): Promise<TmdbTvMatch[]> {
  const settled = await Promise.allSettled(
    clusters.flatMap((cluster) => cluster.members.map((member) => matchTmdbTv(member))),
  );
  const matches: TmdbTvMatch[] = [];
  for (const result of settled) {
    if (result.status === "fulfilled" && result.value) matches.push(result.value);
    if (result.status === "rejected") {
      console.warn("AniList-to-TMDB match skipped", result.reason);
    }
  }
  if (settled.some((result) => result.status === "rejected")) {
    warnings.push(
      "Some anime-to-TMDB matches could not be checked; unmatched anime remains available.",
    );
  }
  return matches;
}

async function persistAnimeSeries(series: ResolvedAnimeSeries): Promise<MediaSummary> {
  const representative = series.members.find((member) => member.isRepresentative) ??
    series.members[0];
  if (!representative) throw new Error("Canonical anime series has no members.");
  const saved = await persistMediaSummary(
    series.summary,
    series.tmdbTvId === null
      ? {
        source: "anilist",
        externalId: String(representative.media.id),
        mediaKind: "anime",
      }
      : { source: "tmdb", externalId: String(series.tmdbTvId), mediaKind: "tv" },
  );

  await persistSeriesMembers(series.members.map((member) => ({
    media_id: saved.id,
    anilist_id: member.media.id,
    cluster_key: series.clusterKey,
    member_position: member.memberPosition,
    is_representative: member.isRepresentative,
    match_method: member.matchMethod,
    match_confidence: member.matchConfidence,
    mapping_version: 1,
    requires_review: series.requiresReview,
  })));
  return saved;
}

type SearchOrigin =
  | { type: "tmdb"; result: TmdbSearchResult }
  | { type: "series"; series: ResolvedAnimeSeries }
  | { type: "standalone-anime"; entry: AniListMedia };

type SearchCandidate = MediaRankCandidate & { origin: SearchOrigin };
type RankedSearchCandidate = SearchCandidate & MediaRankScore;

async function persistCandidate(
  candidate: RankedSearchCandidate,
): Promise<RankedSearchCandidate> {
  let summary: MediaSummary;
  switch (candidate.origin.type) {
    case "tmdb":
      summary = await persistMediaSummary(candidate.summary, {
        source: "tmdb",
        externalId: String(candidate.origin.result.id),
        mediaKind: candidate.origin.result.media_type === "movie" ? "movie" : "tv",
      });
      break;
    case "series":
      summary = await persistAnimeSeries(candidate.origin.series);
      break;
    case "standalone-anime":
      summary = await persistMediaSummary(candidate.summary, {
        source: "anilist",
        externalId: String(candidate.origin.entry.id),
        mediaKind: "anime",
      });
      break;
  }
  return { ...candidate, summary };
}

function uniqueByCanonicalId<T extends { summary: MediaSummary }>(
  items: readonly T[],
): T[] {
  const unique = new Map<string, T>();
  for (const item of items) {
    if (!unique.has(item.summary.id)) unique.set(item.summary.id, item);
  }
  return [...unique.values()];
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  try {
    requireMethod(request, "GET");
    await requireUser(request);
    const url = new URL(request.url);
    const query = url.searchParams.get("q")?.trim() ?? "";
    const page = positiveInteger(url.searchParams.get("page"), 1, 500);
    if (query.length < 2 || query.length > 100) {
      throw new HttpError(400, "INVALID_QUERY", "Enter between 2 and 100 characters.");
    }

    const [tmdb, anilist] = await Promise.allSettled([
      searchTmdbMulti(query, page),
      searchAniList(query, page),
    ]);
    if (tmdb.status === "rejected" && anilist.status === "rejected") {
      console.error("Both search providers failed", tmdb.reason, anilist.reason);
      throw new HttpError(
        502,
        "SEARCH_UNAVAILABLE",
        "Search providers are temporarily unavailable.",
      );
    }

    const warnings: string[] = [];
    if (tmdb.status === "rejected") {
      warnings.push("TMDB results are temporarily unavailable.");
    }
    if (anilist.status === "rejected") {
      warnings.push("AniList results are temporarily unavailable.");
    }

    const tmdbResults = tmdb.status === "fulfilled"
      ? tmdb.value.results.filter((result: TmdbSearchResult) =>
        (result.media_type === "movie" || result.media_type === "tv") &&
        result.id !== undefined
      )
      : [];
    const animeEntries = anilist.status === "fulfilled" ? anilist.value.items : [];
    const clusters = buildAnimeClusters(animeEntries).filter((cluster) =>
      !cluster.animeOnly && cluster.sourceEntryIds.length > 0
    );
    const matches = await resolveMatches(clusters, warnings);
    const resolvedSeries = resolveCanonicalAnimeSeries(clusters, matches);
    const movieMatches = matchAnimeMoviesToTmdb(tmdbResults, animeEntries);
    const movieMatchByAniListId = new Map(
      movieMatches.map((match) => [match.anilistId, match]),
    );
    const animeMoviePopularity = new Map<number, number>();
    for (const match of movieMatches) {
      const entry = animeEntries.find((anime) => anime.id === match.anilistId);
      const popularity = entry?.popularity ?? 0;
      animeMoviePopularity.set(
        match.tmdbMovieId,
        Math.max(animeMoviePopularity.get(match.tmdbMovieId) ?? 0, popularity),
      );
    }

    const candidates: SearchCandidate[] = [
      ...tmdbResults.map((result): SearchCandidate => ({
        summary: normalizeTmdbSummary(result),
        tmdb: result,
        anilistPopularity: animeMoviePopularity.get(result.id) ?? null,
        canonicalTmdbLinked: true,
        origin: { type: "tmdb", result },
      })),
      ...resolvedSeries.map((series): SearchCandidate => ({
        summary: series.summary,
        tmdb: tmdbResults.find((result) =>
          result.media_type === "tv" && result.id === series.tmdbTvId
        ) ?? null,
        anilistPopularity: Math.max(
          0,
          ...series.members.map((member) =>
            member.media.popularity ?? 0
          ),
        ),
        canonicalTmdbLinked: series.tmdbTvId !== null,
        origin: { type: "series", series },
      })),
      ...animeEntries
        .filter((entry) => !SERIES_FORMATS.has(entry.format ?? ""))
        .map((entry): SearchCandidate => ({
          summary: normalizeStandaloneAnime(entry),
          tmdb: null,
          anilistPopularity: entry.popularity ?? null,
          canonicalTmdbLinked: false,
          origin: { type: "standalone-anime", entry },
        })),
    ];
    const ranked = rankMediaResults(query, candidates);

    // Persist TMDB and canonical series first. A matched AniList movie is only
    // suppressed when its preferred TMDB card was persisted successfully.
    const primary = ranked.filter((candidate) =>
      candidate.origin.type !== "standalone-anime"
    );
    const primaryResults = await Promise.allSettled(primary.map(persistCandidate));
    const savedPrimary = primaryResults.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : []
    );
    const tmdbCanonicalIds = new Map<number, string>();
    for (const candidate of savedPrimary) {
      if (candidate.origin.type === "tmdb") {
        tmdbCanonicalIds.set(candidate.origin.result.id, candidate.summary.id);
      }
    }

    const standaloneToPersist = ranked.filter((candidate) => {
      if (candidate.origin.type !== "standalone-anime") return false;
      const movieMatch = movieMatchByAniListId.get(candidate.origin.entry.id);
      return !movieMatch || !tmdbCanonicalIds.has(movieMatch.tmdbMovieId);
    });
    const standaloneResults = await Promise.allSettled(
      standaloneToPersist.map(persistCandidate),
    );
    const allResults = [...primaryResults, ...standaloneResults];
    if (allResults.some((result) => result.status === "rejected")) {
      warnings.push(
        "Some results could not be saved to the canonical catalog and were omitted.",
      );
    }
    for (const result of allResults) {
      if (result.status === "rejected") {
        console.error("Catalog result persistence", result.reason);
      }
    }

    const movieLinks = await Promise.allSettled(movieMatches.map(async (match) => {
      const mediaId = tmdbCanonicalIds.get(match.tmdbMovieId);
      if (!mediaId) return;
      await attachExternalIdentity(mediaId, {
        source: "anilist",
        externalId: String(match.anilistId),
        mediaKind: "anime",
      });
    }));
    if (movieLinks.some((result) => result.status === "rejected")) {
      warnings.push("Some deduplicated anime movie source links could not be saved.");
    }

    const saved = [
      ...savedPrimary,
      ...standaloneResults.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : []
      ),
    ];
    const animeIds = new Set(
      saved.filter((candidate) => candidate.origin.type !== "tmdb")
        .map((candidate) => candidate.summary.id),
    );
    const merged = saved.filter((candidate) =>
      candidate.origin.type !== "tmdb" || !animeIds.has(candidate.summary.id)
    );
    const items = uniqueByCanonicalId(merged.sort(compareRankedMediaCandidates))
      .map((candidate) => candidate.summary);
    const hasMore =
      (tmdb.status === "fulfilled" && tmdb.value.page < tmdb.value.total_pages) ||
      (anilist.status === "fulfilled" && anilist.value.hasMore);

    return jsonResponse(request, {
      items,
      page,
      hasMore,
      sources: {
        tmdb: tmdb.status === "fulfilled",
        anilist: anilist.status === "fulfilled",
      },
      warnings,
    });
  } catch (error) {
    return errorResponse(request, error);
  }
});
