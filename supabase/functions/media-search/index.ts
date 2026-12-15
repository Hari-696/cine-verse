import { requireUser } from "../_shared/auth.ts";
import { searchAniList } from "../_shared/anilist.ts";
import {
  type AniListMedia,
  buildAnimeClusters,
  compareRankedMediaCandidates,
  dedupeByTitleAndYear,
  type MediaRankCandidate,
  type MediaRankScore,
  type MediaSummary,
  normalizeStandaloneAnime,
  normalizeTmdbSummary,
  rankMediaResults,
  resolveCanonicalAnimeSeries,
  type ResolvedAnimeSeries,
  type TmdbSearchResult,
} from "../_shared/normalize.ts";
import {
  errorResponse,
  HttpError,
  jsonResponse,
  positiveInteger,
  preflight,
  requireMethod,
} from "../_shared/http.ts";
import { persistMediaSummary, persistSeriesMembers } from "../_shared/catalog.ts";
import { searchTmdbMulti } from "../_shared/tmdb.ts";

const SERIES_FORMATS = new Set(["TV", "TV_SHORT", "ONA"]);

type SearchOrigin =
  | { type: "tmdb"; result: TmdbSearchResult }
  | { type: "series"; series: ResolvedAnimeSeries }
  | { type: "standalone-anime"; entry: AniListMedia };

type SearchCandidate = MediaRankCandidate & { origin: SearchOrigin };
type RankedSearchCandidate = SearchCandidate & MediaRankScore;

Deno.serve(async (request) => {
  const startTime = Date.now();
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
    const resolvedSeries = resolveCanonicalAnimeSeries(clusters, []);

    const candidates: SearchCandidate[] = [
      ...tmdbResults.map((result): SearchCandidate => ({
        summary: normalizeTmdbSummary(result),
        tmdb: result,
        anilistPopularity: null,
        canonicalTmdbLinked: true,
        format: result.media_type === "movie" ? "MOVIE" : "TV",
        origin: { type: "tmdb", result },
      })),
      ...resolvedSeries.map((series): SearchCandidate => {
        const representative = series.members.find((member) => member.isRepresentative) ??
          series.members[0];
        return {
          summary: series.summary,
          tmdb: null,
          anilistPopularity: Math.max(
            0,
            ...series.members.map((member) => member.media.popularity ?? 0),
          ),
          canonicalTmdbLinked: false,
          format: representative?.media.format ?? null,
          origin: { type: "series", series },
        };
      }),
      ...animeEntries
        .filter(
          (entry) => !SERIES_FORMATS.has(entry.format ?? "") && entry.format !== "MUSIC",
        )
        .map((entry): SearchCandidate => ({
          summary: normalizeStandaloneAnime(entry),
          tmdb: null,
          anilistPopularity: entry.popularity ?? null,
          canonicalTmdbLinked: false,
          format: entry.format ?? null,
          origin: { type: "standalone-anime", entry },
        })),
    ];
    const ranked = rankMediaResults(query, candidates);

    // Persist TMDB and canonical series to catalog
    const primary = ranked.filter((candidate) =>
      candidate.origin.type !== "standalone-anime"
    );
    const primaryResults = await Promise.allSettled(
      primary.map(persistCandidate),
    );
    const standaloneToPersist = ranked.filter((candidate) =>
      candidate.origin.type === "standalone-anime"
    );
    const standaloneResults = await Promise.allSettled(
      standaloneToPersist.map(persistCandidate),
    );

    const saved = [
      ...primaryResults.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : []
      ),
      ...standaloneResults.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : []
      ),
    ];
    const items = dedupeByTitleAndYear(saved.sort(compareRankedMediaCandidates))
      .map((candidate) => candidate.summary);
    const hasMore =
      (tmdb.status === "fulfilled" && tmdb.value.page < tmdb.value.total_pages) ||
      (anilist.status === "fulfilled" && anilist.value.hasMore);

    const timing = [
      `tmdb;dur=${Date.now() - startTime}`,
      `anilist;dur=${Date.now() - startTime}`,
    ].join(", ");

    return jsonResponse(
      request,
      {
        items,
        page,
        hasMore,
        sources: {
          tmdb: tmdb.status === "fulfilled",
          anilist: anilist.status === "fulfilled",
        },
        warnings,
      },
      200,
      { "Server-Timing": timing },
    );
  } catch (error) {
    return errorResponse(request, error);
  }
});

async function persistCandidate(
  candidate: RankedSearchCandidate,
): Promise<RankedSearchCandidate> {
  try {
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
  } catch (error) {
    console.error("Search cache upsert failed", error);
    // Never let a catalog write failure drop a search result.
    return candidate;
  }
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
