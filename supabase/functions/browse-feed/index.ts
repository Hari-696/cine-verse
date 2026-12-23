import { corsHeaders, jsonResponse, preflight } from "../_shared/http.ts";
import { cacheKey, readCache, writeCache } from "../_shared/cache.ts";
import { edgeEnv } from "../_shared/env.ts";
import { tmdbApiBaseUrl, tmdbFetch } from "../_shared/tmdb.ts";

const CACHE_TTL = 60_000; // 1 minute cache for trending data

// ── TMDB watch-provider slugs (ISO-3166 region IN) ─────────────────────────
// TMDB provider ids for the Indian region, keyed by the URL/platform slug used
// by the browse UI. Source: TMDB /watch/providers movie list.
const PROVIDER_BY_SLUG: Record<string, number> = {
  netflix: 8,
  primevideo: 119,
  appletv: 350,
  hotstar: 122,
  jiocinema: 220,
  crunchyroll: 283,
  mubi: 11,
  sonyliv: 237,
  zee5: 232,
  aha: 532,
};

// ── TMDB trending fetches ──────────────────────────────────────────────────

async function fetchTmdbTrending(
  endpoint: "movie" | "tv",
  page = 1,
): Promise<{
  results: Array<{
    id: number;
    title: string | null;
    poster_path: string | null;
    overview: string | null;
    release_date: string | null;
    first_air_date: string | null;
    popularity: number | null;
    vote_average: number | null;
    vote_count: number | null;
  }>;
  total_pages: number;
}> {
  const url = new URL(`${tmdbApiBaseUrl()}/trending/${endpoint}/week`);
  url.searchParams.set("page", String(page));
  url.searchParams.set("language", "en-US");

  const key = await cacheKey("tmdb-trending", url.toString());
  try {
    const cached = await readCache(key);
    if (cached !== null) return cached;
  } catch {
    /* cache miss — continue to network */
  }

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${edgeEnv().tmdbToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    /* Fallback to empty on network failure */
    return { results: [], total_pages: 0 };
  }

  if (!response.ok) {
    /* Fallback to empty on non-200 */
    return { results: [], total_pages: 0 };
  }

  const body = await response.json();
  await writeCache(key, body, CACHE_TTL);
  return body;
}

// TMDB discover (used for platform-filtered catalogs and anime discovery).
async function fetchTmdbDiscover(
  kind: "movie" | "tv",
  parameters: Record<string, string | number | undefined>,
): Promise<{
  results: Array<{
    id: number;
    title: string | null;
    name: string | null;
    poster_path: string | null;
    release_date: string | null;
    first_air_date: string | null;
    popularity: number | null;
    vote_average: number | null;
    vote_count: number | null;
  }>;
  total_pages: number;
}> {
  const url = new URL(`${tmdbApiBaseUrl()}/discover/${kind}`);
  url.searchParams.set("sort_by", "popularity.desc");
  url.searchParams.set("language", "en-US");
  url.searchParams.set("page", "1");
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  const key = await cacheKey("tmdb-discover", url.toString());
  try {
    const cached = await readCache(key);
    if (cached !== null) return cached;
  } catch {
    /* cache miss — continue to network */
  }

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${edgeEnv().tmdbToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    /* Fallback to empty on network failure */
    return { results: [], total_pages: 0 };
  }

  if (!response.ok) {
    /* Fallback to empty on non-200 */
    return { results: [], total_pages: 0 };
  }

  const body = await response.json();
  await writeCache(key, body, CACHE_TTL);
  return body;
}

// ── Public browse-feed endpoint ────────────────────────────────────────────

type FeedSource = "tmdb" | "anilist";

interface TrendingItem {
  id: number;
  title: string | null;
  posterUrl: string | null;
  year: number | null;
  rating: number | null;
  kind: "movie" | "tv" | "anime";
  country: string | null;
  source: FeedSource;
}

interface BrowseFeedResponse {
  movies: TrendingItem[];
  series: TrendingItem[];
  anime: TrendingItem[];
  platform?: string | null;
}

function toTmdbItem(
  r: {
    id: number;
    title: string | null;
    name: string | null;
    poster_path: string | null;
    release_date: string | null;
    first_air_date: string | null;
    vote_average: number | null;
  },
  kind: "movie" | "tv",
): TrendingItem {
  return {
    id: r.id,
    title: kind === "movie" ? r.title : (r.name ?? r.title ?? null),
    posterUrl: r.poster_path
      ? `https://image.tmdb.org/t/p/w500${r.poster_path}`
      : null,
    year: kind === "movie"
      ? (r.release_date ? Number(r.release_date.slice(0, 4)) : null)
      : (r.first_air_date ? Number(r.first_air_date.slice(0, 4)) : null),
    rating: r.vote_average ?? null,
    kind,
    country: null,
    source: "tmdb",
  };
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;

  try {
    const url = new URL(request.url);
    const platform = url.searchParams.get("platform") ?? null;
    const providerId = platform ? PROVIDER_BY_SLUG[platform] : undefined;
    const hasPlatform = platform !== null && providerId !== undefined;

    let movies: TrendingItem[] = [];
    let series: TrendingItem[] = [];
    let anime: TrendingItem[] = [];

    if (hasPlatform) {
      /* ── Platform filter: TMDB discover by watch provider (IN) ───────── */
      const [movieResult, seriesResult] = await Promise.all([
        fetchTmdbDiscover("movie", {
          with_watch_providers: providerId,
          watch_region: "IN",
        }),
        fetchTmdbDiscover("tv", {
          with_watch_providers: providerId,
          watch_region: "IN",
        }),
      ]);
      movies = movieResult.results
        .filter((r) => r.poster_path)
        .slice(0, 20)
        .map((r) => toTmdbItem(r, "movie"));
      series = seriesResult.results
        .filter((r) => r.poster_path)
        .slice(0, 20)
        .map((r) => toTmdbItem(r, "tv"));
      // Anime titles are not reliably separable by TMDB provider discovery;
      // leave the anime section empty under a platform filter so it never
      // shows Hollywood movies mislabeled as anime.
      anime = [];
    } else {
      /* ── Trending movies (TMDB) ──────────────────────────────────────── */
      const tmdbMoviesResult = await fetchTmdbTrending("movie");
      movies = tmdbMoviesResult.results
        .filter((r) => r.poster_path)
        .slice(0, 20)
        .map((r) => toTmdbItem(r, "movie"));

      /* ── Trending series (TMDB) ──────────────────────────────────────── */
      const tmdbSeriesResult = await fetchTmdbTrending("tv");
      series = tmdbSeriesResult.results
        .filter((r) => r.poster_path)
        .slice(0, 20)
        .map((r) => toTmdbItem(r, "tv"));

      /* ── Popular anime (TMDB discover: animation + Japanese) ─────────── */
      // Real anime from TMDB discovery, never Hollywood movies.
      const animeResult = await fetchTmdbDiscover("tv", {
        with_genres: 16,
        with_original_language: "ja",
      });
      anime = animeResult.results
        .filter((r) => r.poster_path)
        .slice(0, 20)
        .map((r) => toTmdbItem(r, "anime"));
    }

    const response: BrowseFeedResponse = {
      movies,
      series,
      anime,
      platform,
    };

    return jsonResponse(request, response, 200, {
      "Cache-Control": "s-maxage=60, stale-while-revalidate",
    });
  } catch (error) {
    console.error("browse-feed error", error);
    return jsonResponse(
      request,
      { movies: [], series: [], anime: [], platform: null },
      500,
      {
        "Cache-Control": "no-store",
      },
    );
  }
});
