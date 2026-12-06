import { cacheKey, readCache, writeCache } from "./cache.ts";
import { edgeEnv } from "./env.ts";
import { HttpError } from "./http.ts";
import type { TmdbSearchResult } from "./normalize.ts";

export const DEFAULT_TMDB_API_BASE_URL = "https://api.themoviedb.org/3";

/** Optional local-development proxy; production defaults to TMDB directly. */
export function tmdbApiBaseUrl(): string {
  const configured = Deno.env.get("TMDB_API_BASE_URL")?.trim();
  return (configured || DEFAULT_TMDB_API_BASE_URL).replace(/\/+$/, "");
}

export interface TmdbPage<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}

export async function tmdbFetch<T>(
  path: string,
  parameters: Record<string, string | number | undefined> = {},
  ttlSeconds = 21_600,
): Promise<T> {
  const url = new URL(`${tmdbApiBaseUrl()}/${path.replace(/^\/+/, "")}`);
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  url.searchParams.set("language", "en-US");
  const key = await cacheKey("tmdb", url.toString());
  try {
    const cached = await readCache<T>(key);
    if (cached !== null) return cached;
  } catch (error) {
    console.warn("TMDB cache read skipped", error);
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
  } catch (error) {
    console.error("TMDB network failure", error);
    throw new HttpError(502, "TMDB_UNAVAILABLE", "TMDB is temporarily unavailable.");
  }
  if (!response.ok) {
    console.error("TMDB upstream status", response.status);
    throw new HttpError(
      response.status === 429 ? 503 : 502,
      response.status === 429 ? "TMDB_RATE_LIMITED" : "TMDB_ERROR",
      response.status === 429
        ? "TMDB is busy. Please try again shortly."
        : "TMDB returned an upstream error.",
    );
  }
  const body = await response.json() as T;
  await writeCache(key, body, ttlSeconds);
  return body;
}

export function searchTmdbMulti(query: string, page: number) {
  return tmdbFetch<TmdbPage<TmdbSearchResult>>(
    "search/multi",
    { query, page, include_adult: "false" },
    900,
  );
}

export function searchTmdbTv(query: string, year: number | null) {
  return tmdbFetch<TmdbPage<TmdbSearchResult>>(
    "search/tv",
    { query, first_air_date_year: year ?? undefined, include_adult: "false" },
    900,
  );
}

export function tmdbDetails(kind: "movie" | "tv", id: number) {
  return tmdbFetch<Record<string, unknown>>(`${kind}/${id}`);
}

export function tmdbVideos(kind: "movie" | "tv", id: number) {
  return tmdbFetch<{ results: Record<string, unknown>[] }>(`${kind}/${id}/videos`);
}

export function tmdbCredits(kind: "movie" | "tv", id: number) {
  return tmdbFetch<Record<string, unknown>>(`${kind}/${id}/credits`);
}

export function tmdbWatchProviders(kind: "movie" | "tv", id: number) {
  return tmdbFetch<{ results: Record<string, unknown> }>(`${kind}/${id}/watch/providers`);
}
