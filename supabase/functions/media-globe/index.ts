import { serviceClient } from "../_shared/auth.ts";
import {
  errorResponse,
  HttpError,
  jsonResponse,
  positiveInteger,
  preflight,
  requireMethod,
} from "../_shared/http.ts";
import { tmdbFetch, type TmdbPage } from "../_shared/tmdb.ts";
import { searchAniList } from "../_shared/anilist.ts";

interface GlobeDot {
  id: string;
  title: string;
  category: "movie" | "tv" | "anime";
  posterUrl: string | null;
  countryCode: string;
  lat: number;
  lng: number;
  rating: number | null;
  year: number | null;
}

type GlobeKind = GlobeDot["category"];

const GLOBE_CATEGORIES: GlobeKind[] = ["movie", "tv", "anime"];

// Self-contained ISO-3166 country centers so this Edge Function never imports
// code outside supabase/functions/. Mirrors apps/web/src/data/countryCoords.ts.
const COUNTRY_COORDS: Record<string, { lat: number; lng: number }> = {
  AR: { lat: -34.6, lng: -58.4 },
  AU: { lat: -25.3, lng: 133.8 },
  AT: { lat: 47.5, lng: 14.2 },
  BE: { lat: 50.5, lng: 4.2 },
  BR: { lat: -14.2, lng: -51.9 },
  CA: { lat: 56.1, lng: -106.3 },
  CL: { lat: -35.7, lng: -71.5 },
  CN: { lat: 35.9, lng: 104.1 },
  CO: { lat: 4.6, lng: -74.1 },
  CZ: { lat: 49.7, lng: 15.5 },
  DK: { lat: 56.2, lng: 9.5 },
  EG: { lat: 26.1, lng: 30.1 },
  FI: { lat: 61.9, lng: 25.7 },
  FR: { lat: 46.2, lng: 2.2 },
  DE: { lat: 51.1, lng: 10.4 },
  GR: { lat: 39.1, lng: 21.8 },
  HK: { lat: 22.3, lng: 114.2 },
  HU: { lat: 47.1, lng: 19.5 },
  IN: { lat: 20.6, lng: 78.9 },
  ID: { lat: -0.8, lng: 113.9 },
  IE: { lat: 53.1, lng: -8.2 },
  IL: { lat: 31.0, lng: 34.8 },
  IT: { lat: 41.9, lng: 12.5 },
  JP: { lat: 36.2, lng: 138.3 },
  KE: { lat: -0.9, lng: 37.9 },
  MY: { lat: 4.2, lng: 101.9 },
  MX: { lat: 23.6, lng: -102.5 },
  NL: { lat: 52.1, lng: 5.3 },
  NZ: { lat: -40.9, lng: 174.9 },
  NG: { lat: 9.1, lng: 8.7 },
  NO: { lat: 60.4, lng: 8.4 },
  PH: { lat: 12.8, lng: 121.8 },
  PL: { lat: 51.9, lng: 19.1 },
  PT: { lat: 39.4, lng: -8.0 },
  RO: { lat: 45.9, lng: 24.9 },
  SA: { lat: 23.4, lng: 45.1 },
  SG: { lat: 1.4, lng: 103.8 },
  ZA: { lat: -30.2, lng: 22.9 },
  KR: { lat: 35.9, lng: 127.8 },
  ES: { lat: 40.1, lng: -3.7 },
  SE: { lat: 60.1, lng: 18.6 },
  CH: { lat: 46.8, lng: 8.2 },
  TW: { lat: 23.6, lng: 121.0 },
  TH: { lat: 15.8, lng: 100.8 },
  TR: { lat: 38.7, lng: 35.2 },
  AE: { lat: 23.6, lng: 53.7 },
  GB: { lat: 54.7, lng: -3.5 },
  US: { lat: 37.1, lng: -95.7 },
  VN: { lat: 14.1, lng: 108.2 },
} as const;

const GLOBE_COUNTRY_CODES: string[] = Object.keys(COUNTRY_COORDS);

const SUPPLEMENT_COUNTRIES: string[] = [
  "US",
  "GB",
  "JP",
  "KR",
  "IN",
  "FR",
  "DE",
  "CA",
  "AU",
  "BR",
  "MX",
  "ES",
  "IT",
  "CN",
];

function tmdbImage(posterPath: string | null | undefined): string | null {
  if (!posterPath) return null;
  return `https://image.tmdb.org/t/p/w185${posterPath}`;
}

function releaseYear(value: string | null | undefined): number | null {
  if (!value) return null;
  const year = Number(value.slice(0, 4));
  return Number.isFinite(year) ? year : null;
}

/** Deterministic jitter so dots in the same country don't stack on top of each other. */
function jitter(code: string, index: number): { lat: number; lng: number } {
  const base = COUNTRY_COORDS[code] ?? { lat: 0, lng: 0 };
  const offset = (index % 7) - 3; // -3..3
  const latJitter = offset * 0.18;
  const lngJitter = offset * 0.28;
  return { lat: base.lat + latJitter, lng: base.lng + lngJitter };
}

/** Backend filter params passed upstream from the globe homepage. */
export interface GlobeFilterParams {
  yearMin: number | null;
  yearMax: number | null;
  ratingMin: number | null;
  ratingMax: number | null;
  country: string | null;
}

function parseFilterParams(url: URL): GlobeFilterParams {
  const parseNullableInt = (key: string): number | null => {
    const raw = url.searchParams.get(key);
    if (raw === null || raw === "") return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const parseNullableFloat = (key: string): number | null => {
    const raw = url.searchParams.get(key);
    if (raw === null || raw === "") return null;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : null;
  };
  return {
    yearMin: parseNullableInt("yearMin"),
    yearMax: parseNullableInt("yearMax"),
    ratingMin: parseNullableFloat("ratingMin"),
    ratingMax: parseNullableFloat("ratingMax"),
    country: url.searchParams.get("country")?.trim().toUpperCase() ?? null,
  };
}

async function addTmdbDiscoverDots(
  kind: "movie" | "tv",
  countryCode: string,
  category: GlobeKind | "all",
  limit: number | null,
  seen: Set<string>,
  dots: GlobeDot[],
  sort_by: string,
  filters: GlobeFilterParams,
): Promise<void> {
  if (category !== "all" && category !== kind) return;
  if (limit !== null && dots.length >= limit) return;
  if (!COUNTRY_COORDS[countryCode]) return;
  try {
    const params: Record<string, string | number | undefined> = {
      with_origin_country: countryCode,
      sort_by,
      vote_count_gte: 50,
      page: 1,
    };
    if (filters.yearMin !== null) params.primary_release_date_gte = filters.yearMin;
    if (filters.yearMax !== null) params.primary_release_date_lte = filters.yearMax;
    if (filters.ratingMin !== null) params.vote_average_gte = filters.ratingMin;
    if (filters.ratingMax !== null) params.vote_average_lte = filters.ratingMax;
    const page = await tmdbFetch<TmdbPage<Record<string, unknown>>>(
      `discover/${kind}`,
      params,
      21_600,
    );
    for (const result of page.results ?? []) {
      if (limit !== null && dots.length >= limit) break;
      const id = typeof result.id === "number" ? result.id : Number(result.id);
      if (!Number.isFinite(id)) continue;
      const ref = `tmdb:${kind}:${id}`;
      if (seen.has(ref)) continue;
      seen.add(ref);
      dots.push({
        id: ref,
        title: (typeof result.title === "string" && result.title) ||
          (typeof result.name === "string" && result.name) ||
          "Untitled",
        category: kind,
        posterUrl: tmdbImage(
          typeof result.poster_path === "string" ? result.poster_path : null,
        ),
        countryCode,
        ...jitter(countryCode, dots.length),
        rating: typeof result.vote_average === "number" ? result.vote_average : null,
        year: releaseYear(
          typeof result.release_date === "string"
            ? result.release_date
            : typeof result.first_air_date === "string"
            ? result.first_air_date
            : null,
        ),
      });
    }
  } catch (error) {
    console.error(`TMDB discover ${kind}/${countryCode} failed`, error);
  }
}

/** Fetch top/trending TMDB titles for a specific country (movie + TV),
 * sorted by popularity descending with a minimum vote count, so that
 * selecting a filter country always returns real titles for that country
 * even when the cached catalog has few or no dots there. */
async function fetchCountryDots(
  countryCode: string,
  category: GlobeKind | "all",
  seen: Set<string>,
  dots: GlobeDot[],
  filters: GlobeFilterParams,
): Promise<void> {
  if (!COUNTRY_COORDS[countryCode]) return;
  const kinds: GlobeKind[] = category === "all" ? ["movie", "tv"] : [category];
  try {
    await Promise.all(
      kinds.map(async (kind) => {
        try {
          const page = await tmdbFetch<TmdbPage<Record<string, unknown>>>(
            `discover/${kind}`,
            {
              with_origin_country: countryCode,
              sort_by: "popularity.desc",
              vote_count_gte: 100,
              page: 1,
              ...(filters.yearMin !== null
                ? { primary_release_date_gte: filters.yearMin }
                : {}),
              ...(filters.yearMax !== null
                ? { primary_release_date_lte: filters.yearMax }
                : {}),
              ...(filters.ratingMin !== null
                ? { vote_average_gte: filters.ratingMin }
                : {}),
              ...(filters.ratingMax !== null
                ? { vote_average_lte: filters.ratingMax }
                : {}),
            },
            21_600,
          );
          for (const result of page.results ?? []) {
            const id = typeof result.id === "number" ? result.id : Number(result.id);
            if (!Number.isFinite(id)) continue;
            const ref = `tmdb:${kind}:${id}`;
            if (seen.has(ref)) continue;
            seen.add(ref);
            dots.push({
              id: ref,
              title: (typeof result.title === "string" && result.title) ||
                (typeof result.name === "string" && result.name) ||
                "Untitled",
              category: kind,
              posterUrl: tmdbImage(
                typeof result.poster_path === "string" ? result.poster_path : null,
              ),
              countryCode,
              ...jitter(countryCode, dots.length),
              rating: typeof result.vote_average === "number"
                ? result.vote_average
                : null,
              year: releaseYear(
                typeof result.release_date === "string"
                  ? result.release_date
                  : typeof result.first_air_date === "string"
                  ? result.first_air_date
                  : null,
              ),
            });
          }
        } catch (error) {
          console.error(`TMDB country discover ${kind}/${countryCode} failed`, error);
        }
      }),
    );
  } catch (error) {
    console.error(`TMDB country discover ${countryCode} failed`, error);
  }
}

async function addAniListDots(
  category: GlobeKind | "all",
  limit: number | null,
  seen: Set<string>,
  dots: GlobeDot[],
  _filters?: GlobeFilterParams,
): Promise<void> {
  if (category !== "all" && category !== "anime") return;
  if (limit !== null && dots.length >= limit) return;
  try {
    const page = await searchAniList("", 1, { trending: true });
    for (const entry of page.items ?? []) {
      if (limit !== null && dots.length >= limit) break;
      const id = typeof entry.id === "number" ? entry.id : Number(entry.id);
      if (!Number.isFinite(id)) continue;
      const ref = `anilist:${id}`;
      if (seen.has(ref)) continue;
      seen.add(ref);
      const countryCode =
        typeof entry.countryOfOrigin === "string" && entry.countryOfOrigin &&
          COUNTRY_COORDS[entry.countryOfOrigin]
          ? entry.countryOfOrigin
          : "JP";
      dots.push({
        id: ref,
        title: (typeof entry.title?.english === "string" && entry.title.english) ||
          (typeof entry.title?.romaji === "string" && entry.title.romaji) ||
          (typeof entry.title?.native === "string" && entry.title.native) ||
          "Untitled",
        category: "anime",
        posterUrl: typeof entry.coverImage?.extraLarge === "string"
          ? entry.coverImage.extraLarge
          : typeof entry.coverImage?.large === "string"
          ? entry.coverImage.large
          : null,
        countryCode,
        ...jitter(countryCode, dots.length),
        rating: typeof entry.popularity === "number"
          ? Math.min(10, Math.round(entry.popularity / 10))
          : null,
        year: typeof entry.startDate?.year === "number" ? entry.startDate.year : null,
      });
    }
  } catch (error) {
    console.error("AniList globe supplement failed", error);
  }
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  try {
    requireMethod(request, "GET");

    const url = new URL(request.url);
    const category = url.searchParams.get("category") ?? "all";
    const filters = parseFilterParams(url);
    // When no explicit `limit` is given the dots query is uncapped so the
    // full available dataset (all titles matching the category / country)
    // is returned instead of being truncated at 300. `totalCount` already
    // reports the true uncapped count independently.
    const limitParam = url.searchParams.get("limit");
    const limit = limitParam ? positiveInteger(limitParam, 1, 2000) : null;
    if (!GLOBE_CATEGORIES.includes(category as GlobeKind) && category !== "all") {
      throw new HttpError(
        400,
        "INVALID_CATEGORY",
        "Category must be all, movie, tv, or anime.",
      );
    }
    const cat: GlobeKind | "all" = category as GlobeKind | "all";

    const dots: GlobeDot[] = [];
    const seen = new Set<string>();

    // 1. Cached catalog rows that carry a known origin country.
    let rowsQuery = serviceClient()
      .from("media_items")
      .select(
        "id, kind, title, poster_url, release_date, year, vote_average, origin_countries",
      )
      .order("vote_average", { ascending: false, nullsFirst: false })
      .order("release_date", { ascending: false });
    if (limit !== null) rowsQuery = rowsQuery.limit(limit);
    const { data: rows, error } = await rowsQuery;
    if (error) {
      throw new HttpError(
        500,
        "CATALOG_READ_FAILED",
        "Unable to read the media catalog.",
      );
    }

    // Uncapped catalog count for the requested category: every catalog title
    // whose origin countries include a renderable globe country. The `dots`
    // array below stays capped at `limit` for WebGL performance while
    // `totalCount` reports the true number of matching titles.
    let countQuery = serviceClient()
      .from("media_items")
      .select("id", { count: "exact", head: true })
      .overlaps("origin_countries", GLOBE_COUNTRY_CODES);
    if (cat !== "all") {
      countQuery = countQuery.eq("kind", cat);
    }
    const { count: catalogCount, error: countError } = await countQuery;
    if (countError) {
      throw new HttpError(
        500,
        "CATALOG_COUNT_FAILED",
        "Unable to count the media catalog.",
      );
    }

    // When a specific country is requested, supplement directly from TMDB
    // discover for that country so there are always real titles to show,
    // even when the cached catalog has few or no dots there.
    if (filters.country) {
      await fetchCountryDots(filters.country, cat, seen, dots, filters);
    } else {
      for (const row of rows ?? []) {
        if (limit !== null && dots.length >= limit) break;
        if (cat !== "all" && row.kind !== cat) continue;
        const originCountries = row.origin_countries;
        const countryCode = Array.isArray(originCountries) && originCountries.length > 0
          ? (originCountries[0] as string)
          : null;
        if (!countryCode || !COUNTRY_COORDS[countryCode]) continue;
        const id = typeof row.id === "string" ? row.id : String(row.id ?? "");
        if (!id || seen.has(id)) continue;
        seen.add(id);
        dots.push({
          id,
          title: typeof row.title === "string" ? row.title : "Untitled",
          category: row.kind as GlobeKind,
          posterUrl: typeof row.poster_url === "string" ? row.poster_url : null,
          countryCode,
          ...jitter(countryCode, dots.length),
          rating: typeof row.vote_average === "number" ? row.vote_average : null,
          year: typeof row.year === "number"
            ? row.year
            : releaseYear(row.release_date as string | null),
        });
      }

      // Dots contributed by the catalog before any upstream supplementation.
      const catalogDotCount = dots.length;

      // 2. Supplement with top AniList anime so the anime category is lively even
      //    when the catalog is empty. Fails independently, never blocks.
      await addAniListDots(cat, limit, seen, dots, filters);

      // 3. Supplement from TMDB discovery by origin country. Each country fails
      //    independently and never blocks the response. Runs fully when the
      //    dots query is uncapped (no `limit`), otherwise only to fill up to
      //    the requested limit.
      if (limit === null || dots.length < limit) {
        await Promise.allSettled(
          SUPPLEMENT_COUNTRIES.flatMap((countryCode) => [
            addTmdbDiscoverDots(
              "movie",
              countryCode,
              cat,
              limit,
              seen,
              dots,
              "popularity.desc",
              filters,
            ),
            addTmdbDiscoverDots(
              "tv",
              countryCode,
              cat,
              limit,
              seen,
              dots,
              "popularity.desc",
              filters,
            ),
          ]),
        );
      }

      // totalCount = uncapped catalog matches for the category + the supplement
      // dots actually added (AniList/TMDB), so it always covers the capped
      // `dots` array while staying cheap to compute.
      const totalCount = (catalogCount ?? 0) + (dots.length - catalogDotCount);

      return jsonResponse(
        request,
        { dots, totalCount, category },
        200,
        { "Cache-Control": "private, max-age=300" },
      );
    }

    // totalCount for a country-specific request: dots added by TMDB discover
    // for that country.
    const totalCount = dots.length;

    return jsonResponse(
      request,
      { dots, totalCount, category },
      200,
      { "Cache-Control": "private, max-age=300" },
    );
  } catch (error) {
    return errorResponse(request, error);
  }
});
