import { requireUser } from "../_shared/auth.ts";
import { searchAniList } from "../_shared/anilist.ts";
import { persistMediaSummary, persistSeriesMembers } from "../_shared/catalog.ts";
import {
  type AniListMedia,
  buildAnimeClusters,
  type MediaSummary,
  normalizeStandaloneAnime,
  normalizeTmdbSummary,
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

function uniqueByCanonicalId(items: MediaSummary[]): MediaSummary[] {
  const unique = new Map<string, MediaSummary>();
  for (const item of items) if (!unique.has(item.id)) unique.set(item.id, item);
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
    const standaloneAnime = animeEntries
      .filter((entry) => !SERIES_FORMATS.has(entry.format ?? ""))
      .map(normalizeStandaloneAnime);

    const directJobs = tmdbResults.map(async (result) => {
      const summary = normalizeTmdbSummary(result);
      return await persistMediaSummary(summary, {
        source: "tmdb",
        externalId: String(result.id),
        mediaKind: result.media_type === "movie" ? "movie" : "tv",
      });
    });
    const seriesJobs = resolvedSeries.map(persistAnimeSeries);
    const standaloneJobs = standaloneAnime.map((summary) =>
      persistMediaSummary(summary, {
        source: "anilist",
        externalId: summary.id.replace(/^anilist:/, ""),
        mediaKind: "anime",
      })
    );
    const [direct, series, standalone] = await Promise.all([
      Promise.allSettled(directJobs),
      Promise.allSettled(seriesJobs),
      Promise.allSettled(standaloneJobs),
    ]);

    if (
      direct.some((result) => result.status === "rejected") ||
      series.some((result) => result.status === "rejected") ||
      standalone.some((result) => result.status === "rejected")
    ) {
      warnings.push(
        "Some results could not be saved to the canonical catalog and were omitted.",
      );
    }
    for (const result of [...direct, ...series, ...standalone]) {
      if (result.status === "rejected") {
        console.error("Catalog result persistence", result.reason);
      }
    }

    const animeItems = [...series, ...standalone].flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : []
    );
    const animeIds = new Set(animeItems.map((item) => item.id));
    const directItems = direct.flatMap((result) =>
      result.status === "fulfilled" && !animeIds.has(result.value.id)
        ? [result.value]
        : []
    );
    const items = uniqueByCanonicalId([...directItems, ...animeItems]);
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
