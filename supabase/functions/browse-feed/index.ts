import { jsonResponse, preflight } from "../_shared/http.ts";
import { cacheKey, readCache, writeCache } from "../_shared/cache.ts";
import { edgeEnv } from "../_shared/env.ts";
import { tmdbApiBaseUrl } from "../_shared/tmdb.ts";
import { trendingAniList } from "../_shared/anilist.ts";
import type { AniListMedia } from "../_shared/normalize.ts";

const CACHE_TTL = 60_000; // 1 minute cache for trending data

type BrowseType = "all" | "movie" | "tv" | "anime";
type BrowseSort = "trending" | "top_rated" | "newest";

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

// Provider display names keyed by slug.
const PROVIDER_NAME_BY_SLUG: Record<string, string> = {
  netflix: "Netflix",
  primevideo: "Prime Video",
  appletv: "Apple TV+",
  hotstar: "Disney+ Hotstar",
  jiocinema: "JioCinema",
  crunchyroll: "Crunchyroll",
  mubi: "MUBI",
  sonyliv: "SonyLIV",
  zee5: "Zee5",
  aha: "Aha",
};

// ── In-memory watch-provider logo cache (worker lifetime) ──────────────────
// Fetched once per Edge Function cold start from TMDB's /watch/providers so
// the frontend never hardcodes invalid logo URLs.
let watchProvidersCache: {
  logoByProviderId: Map<number, string>;
  fetchedAt: number;
} | null = null;
const WATCH_PROVIDERS_TTL = 6 * 60 * 60_000; // 6 hours

async function fetchWatchProviders(): Promise<Map<number, string>> {
  // Return cached result if still fresh.
  if (
    watchProvidersCache &&
    Date.now() - watchProvidersCache.fetchedAt < WATCH_PROVIDERS_TTL
  ) {
    return watchProvidersCache.logoByProviderId;
  }

  const logoByProviderId = new Map<number, string>();
  try {
    const url = new URL(`${tmdbApiBaseUrl()}/watch/providers/movie`);
    url.searchParams.set("watch_region", "IN");
    url.searchParams.set("language", "en-US");

    const key = await cacheKey(
      "tmdb-watch-providers",
      url.toString(),
    );
    let body: Record<string, unknown> | undefined;
    try {
      const cached = await readCache(key);
      if (cached !== null) {
        body = cached as Record<string, unknown>;
      } else {
        const response = await fetch(url, {
          headers: {
            Authorization: `Bearer ${edgeEnv().tmdbToken}`,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(8_000),
        });
        if (!response.ok) {
          throw new Error(`TMDB watch providers ${response.status}`);
        }
        body = (await response.json()) as Record<string, unknown>;
        await writeCache(key, body, WATCH_PROVIDERS_TTL / 1000);
      }
    } catch {
      /* Fall back to empty map; provider logos fall back to inline SVGs. */
    }

    const results = (body?.results as Array<Record<string, unknown>>) ?? [];
    for (const provider of results) {
      const id = provider.provider_id;
      const logoPath = provider.logo_path;
      if (
        typeof id === "number" &&
        typeof logoPath === "string" &&
        logoPath
      ) {
        // TMDB logo_path already starts with "/", so avoid a double slash.
        const cleanPath = logoPath.startsWith("/") ? logoPath.slice(1) : logoPath;
        logoByProviderId.set(
          id,
          `https://image.tmdb.org/t/p/original/${cleanPath}`,
        );
      }
    }
  } catch {
    /* logo map stays empty; SVGs cover the gap. */
  }

  watchProvidersCache = { logoByProviderId, fetchedAt: Date.now() };
  return logoByProviderId;
}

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
    const cached = await readCache<{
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
    }>(key);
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
    const cached = await readCache<{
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
    }>(key);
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

interface PlatformItem {
  slug: string;
  name: string;
  providerId: number;
  logoUrl: string | null;
}

interface BrowseFeedResponse {
  movies: TrendingItem[];
  series: TrendingItem[];
  anime: TrendingItem[];
  platform?: string | null;
  platforms: PlatformItem[];
  type?: string | null;
  genre?: string | null;
  sort?: string | null;
}

function toTmdbItem(
  r: {
    id: number;
    title: string | null;
    name?: string | null;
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
    posterUrl: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : null,
    year: kind === "movie"
      ? (r.release_date ? Number(r.release_date.slice(0, 4)) : null)
      : (r.first_air_date ? Number(r.first_air_date.slice(0, 4)) : null),
    rating: r.vote_average ?? null,
    kind,
    country: null,
    source: "tmdb",
  };
}

/** Map an AniList trending media entry to a TrendingItem. */
function toAniListItem(item: TrendingAnimeItem): TrendingItem {
  return {
    id: item.id,
    title: item.title?.english ?? item.title?.romaji ?? item.title?.native ?? null,
    posterUrl: item.coverImage?.extraLarge ?? item.coverImage?.large ?? null,
    year: item.startDate?.year ?? null,
    rating: typeof item.averageScore === "number" ? item.averageScore / 10 : null,
    kind: "anime",
    country: item.countryOfOrigin ?? null,
    source: "anilist",
  };
}

/** Shape returned by the AniList trending query (CORE_FIELDS + averageScore). */
type TrendingAnimeItem = AniListMedia & { averageScore?: number | null };

/** Fetch trending anime from AniList (used for the anime shelf). */
async function fetchAnimeTrending(genre: string | null): Promise<{
  items: TrendingAnimeItem[];
}> {
  // Map common genre IDs to AniList genre names where possible.
  const genreMap: Record<string, string> = {
    "16": "Animation",
    "28": "Action",
    "35": "Comedy",
    "18": "Drama",
    "27": "Horror",
    "878": "Sci-Fi",
    "10749": "Romance",
    anime: "Animation",
  };
  const anilistGenre = genre ? genreMap[genre] ?? genre : undefined;

  const page = await trendingAniList({
    genre: anilistGenre ? [anilistGenre] : ([] as string[]),
  });
  return {
    items: page.items as unknown as TrendingAnimeItem[],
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
    const type = (url.searchParams.get("type") as BrowseType | undefined) ?? "all";
    const genre = url.searchParams.get("genre") ?? null;
    const sort = (url.searchParams.get("sort") as BrowseSort | undefined) ?? "trending";

    // Resolve real TMDB watch-provider logos once per worker lifetime.
    const logoByProviderId = await fetchWatchProviders();
    const platforms: PlatformItem[] = Object.entries(PROVIDER_BY_SLUG).map(
      ([slug, id]) => ({
        slug,
        name: PROVIDER_NAME_BY_SLUG[slug] ?? slug,
        providerId: id,
        logoUrl: logoByProviderId.get(id) ?? null,
      }),
    );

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
    } else if (type === "anime") {
      /* ── Anime: prefer AniList trending, TMDB fallback ───────────────── */
      try {
        const animeResult = await fetchAnimeTrending(genre);
        anime = animeResult.items
          .filter((item) =>
            Boolean(item.coverImage?.extraLarge || item.coverImage?.large)
          )
          .slice(0, 20)
          .map((item) => toAniListItem(item));
      } catch (error) {
        console.error("AniList trending failed, falling back to TMDB anime", error);
        const animeResult = await fetchTmdbDiscover("tv", {
          with_genres: genre === "anime" ? 16 : undefined,
          with_original_language: "ja",
        });
        anime = animeResult.results
          .filter((r) => r.poster_path)
          .slice(0, 20)
          .map((r) => toTmdbItem(r, "tv"));
      }
    } else {
      /* ── Movies / Series / All: TMDB trending or discovery ───────────── */
      const kinds: ("movie" | "tv")[] = type === "all"
        ? ["movie", "tv"]
        : [type as "movie" | "tv"];

      for (const kind of kinds) {
        let result;
        if (sort === "trending") {
          result = await fetchTmdbTrending(kind as "movie" | "tv");
        } else if (sort === "top_rated") {
          result = await fetchTmdbDiscover(kind as "movie" | "tv", {
            sort_by: "vote_average.desc",
            vote_count_gte: 100,
            ...(genre ? { with_genres: genre } : {}),
          });
        } else {
          // newest: sort by release date / first air date descending
          result = await fetchTmdbDiscover(kind as "movie" | "tv", {
            sort_by: "primary_release_date.desc",
            ...(genre ? { with_genres: genre } : {}),
          });
        }
        const mapped = result.results
          .filter((r) => r.poster_path)
          .slice(0, 20)
          .map((r) => toTmdbItem(r, kind as "movie" | "tv"));
        if (kind === "movie") movies = mapped;
        else series = mapped;
      }

      /* ── Also include anime shelf when type is "all" ── */
      if (type === "all") {
        try {
          const animeResult = await fetchAnimeTrending(genre);
          anime = animeResult.items
            .filter((item) =>
              Boolean(item.coverImage?.extraLarge || item.coverImage?.large)
            )
            .slice(0, 20)
            .map((item) => toAniListItem(item));
        } catch (error) {
          console.error("AniList trending failed, falling back to TMDB anime", error);
          const animeResult = await fetchTmdbDiscover("tv", {
            with_genres: genre === "anime" ? 16 : undefined,
            with_original_language: "ja",
          });
          anime = animeResult.results
            .filter((r) => r.poster_path)
            .slice(0, 20)
            .map((r) => toTmdbItem(r, "tv"));
        }
      }
    }

    const response: BrowseFeedResponse = {
      movies,
      series,
      anime,
      platform,
      platforms,
      type,
      genre,
      sort,
    };

    return jsonResponse(request, response, 200, {
      "Cache-Control": "s-maxage=60, stale-while-revalidate",
    });
  } catch (error) {
    console.error("browse-feed error", error);
    return jsonResponse(
      request,
      {
        movies: [],
        series: [],
        anime: [],
        platform: null,
        platforms: [],
        type: null,
        genre: null,
        sort: null,
      },
      500,
      {
        "Cache-Control": "no-store",
      },
    );
  }
});
