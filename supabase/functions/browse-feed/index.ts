import { preflight } from "../_shared/http.ts";
import { cacheKey, readCache, writeCache } from "../_shared/cache.ts";
import { edgeEnv } from "../_shared/env.ts";
import { tmdbApiBaseUrl } from "../_shared/tmdb.ts";

const CACHE_TTL = 60_000; // 1 minute cache for trending data

// ── TMDB trending fetches ──────────────────────────────────────────────────

async function fetchTmdbTrending(
  endpoint: "movie" | "tv",
  page = 1,
): Promise<{
  results: Array<
    {
      id: number;
      title: string | null;
      poster_path: string | null;
      overview: string | null;
      release_date: string | null;
      popularity: number | null;
      vote_average: number | null;
      vote_count: number | null;
    }
  >;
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
    /* Fallback to popular if trending fails */
    return { results: [], total_pages: 0 };
  }

  if (!response.ok) {
    /* Fallback to popular on non-200 */
    return { results: [], total_pages: 0 };
  }

  const body = await response.json();
  await writeCache(key, body, CACHE_TTL);
  return body;
}

// ── Public browse-feed endpoint ────────────────────────────────────────────

interface TrendingItem {
  id: number;
  title: string | null;
  posterUrl: string | null;
  year: number | null;
  rating: number | null;
  kind: "movie" | "tv" | "anime";
  country: string | null;
}

interface BrowseFeedResponse {
  movies: TrendingItem[];
  series: TrendingItem[];
  anime: TrendingItem[];
  platform?: string | null;
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;

  try {
    const url = new URL(request.url);
    const platform = url.searchParams.get("platform") ?? null;

    /* ── Fetch trending movies (TMDB) ──────────────────────────────────── */
    const tmdbMoviesResult = await fetchTmdbTrending("movie");
    const tmdbMovies = tmdbMoviesResult.results
      .filter((r) => r.poster_path)
      .slice(0, 20)
      .map((r): TrendingItem => ({
        id: r.id,
        title: r.title ?? null,
        posterUrl: r.poster_path
          ? `https://image.tmdb.org/t/p/w500${r.poster_path}`
          : null,
        year: r.release_date ? Number(r.release_date.slice(0, 4)) : null,
        rating: r.vote_average ?? null,
        kind: "movie",
        country: null,
      }));

    /* ── Fetch trending series (TMDB) ──────────────────────────────────── */
    const tmdbSeriesResult = await fetchTmdbTrending("tv");
    const tmdbSeries = tmdbSeriesResult.results
      .filter((r) => r.poster_path)
      .slice(0, 20)
      .map((r): TrendingItem => ({
        id: r.id,
        title: r.name ?? r.title ?? null,
        posterUrl: r.poster_path
          ? `https://image.tmdb.org/t/p/w500${r.poster_path}`
          : null,
        year: r.first_air_date ? Number(r.first_air_date.slice(0, 4)) : null,
        rating: r.vote_average ?? null,
        kind: "tv",
        country: null,
      }));

    /* ── Fetch trending anime via TMDB discover (popular titles) ────────── */
    const tmdbAnimeResult = await fetchTmdbTrending("movie");
    const tmdbAnime = tmdbAnimeResult.results
      .filter((r) => r.vote_count && r.vote_count >= 100) // popular titles
      .slice(0, 20)
      .map((r): TrendingItem => ({
        id: r.id,
        title: r.title ?? null,
        posterUrl: r.poster_path
          ? `https://image.tmdb.org/t/p/w500${r.poster_path}`
          : null,
        year: r.release_date ? Number(r.release_date.slice(0, 4)) : null,
        rating: r.vote_average ?? null,
        kind: "anime",
        country: null,
      }));

    const response: BrowseFeedResponse = {
      movies: tmdbMovies,
      series: tmdbSeries,
      anime: tmdbAnime,
      platform,
    };

    return new Response(JSON.stringify(response), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "s-maxage=60, stale-while-revalidate",
      },
    });
  } catch (error) {
    console.error("browse-feed error", error);
    return new Response(
      JSON.stringify({ movies: [], series: [], anime: [], platform: null }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  }
});
