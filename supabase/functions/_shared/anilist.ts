import { cacheKey, readCache, writeCache } from "./cache.ts";
import { edgeEnv } from "./env.ts";
import { HttpError } from "./http.ts";
import type { AniListMedia } from "./normalize.ts";

const CORE_FIELDS = `
  id
  idMal
  type
  format
  countryOfOrigin
  title { romaji english native }
  description(asHtml: false)
  season
  seasonYear
  startDate { year month day }
  endDate { year month day }
  episodes
  duration
  averageScore
  popularity
  genres
  coverImage { extraLarge large }
  bannerImage
  studios { nodes { id name isAnimationStudio } }
`;

const RELATIONS = `
  relations {
    edges {
      relationType
      node {
        ${CORE_FIELDS}
        relations {
          edges {
            relationType
            node { ${CORE_FIELDS} }
          }
        }
      }
    }
  }
`;

const SEARCH_QUERY = `
  query CineVerseAnimeSearch($search: String!, $page: Int!, $perPage: Int!) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { currentPage hasNextPage }
      media(search: $search, type: ANIME, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
        ${CORE_FIELDS}
        ${RELATIONS}
      }
    }
  }
`;

const DETAIL_QUERY = `
  query CineVerseAnimeDetail($id: Int!) {
    Media(id: $id, type: ANIME) {
      ${CORE_FIELDS}
      ${RELATIONS}
    }
  }
`;

interface AniListResponse<T> {
  data?: T;
  errors?: { message: string }[];
}

export interface AniListSearchPage {
  items: AniListMedia[];
  page: number;
  hasMore: boolean;
}

export interface AniListDetailMedia extends AniListMedia {
  duration: number | null;
  episodes: number | null;
  averageScore: number | null;
  genres: string[];
  studios: {
    nodes: { id: number; name: string; isAnimationStudio: boolean }[];
  };
}

async function anilistFetch<T>(
  query: string,
  variables: Record<string, unknown>,
): Promise<T> {
  const payload = JSON.stringify({ query, variables });
  const key = await cacheKey("anilist", payload);
  try {
    const cached = await readCache<T>(key);
    if (cached !== null) return cached;
  } catch (error) {
    console.warn("AniList cache read skipped", error);
  }

  let response: Response;
  try {
    response = await fetch(edgeEnv().anilistUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: payload,
      signal: AbortSignal.timeout(8_000),
    });
  } catch (error) {
    console.error("AniList network failure", error);
    throw new HttpError(
      502,
      "ANILIST_UNAVAILABLE",
      "AniList is temporarily unavailable.",
    );
  }
  if (!response.ok) {
    console.error("AniList upstream status", response.status);
    throw new HttpError(
      response.status === 429 ? 503 : 502,
      response.status === 429 ? "ANILIST_RATE_LIMITED" : "ANILIST_ERROR",
      response.status === 429
        ? "AniList is busy. Please try again shortly."
        : "AniList returned an upstream error.",
    );
  }
  const body = await response.json() as AniListResponse<T>;
  if (!body.data || body.errors?.length) {
    console.error("AniList GraphQL errors", body.errors);
    throw new HttpError(
      502,
      "ANILIST_GRAPHQL_ERROR",
      "AniList could not resolve this request.",
    );
  }
  await writeCache(key, body.data, 1_800);
  return body.data;
}

export async function searchAniList(
  query: string,
  page: number,
): Promise<AniListSearchPage> {
  const data = await anilistFetch<{
    Page: {
      pageInfo: { currentPage: number; hasNextPage: boolean };
      media: AniListMedia[];
    };
  }>(SEARCH_QUERY, { search: query, page, perPage: 20 });
  return {
    items: data.Page.media,
    page: data.Page.pageInfo.currentPage,
    hasMore: data.Page.pageInfo.hasNextPage,
  };
}

export async function anilistDetail(id: number): Promise<AniListDetailMedia> {
  const data = await anilistFetch<{ Media: AniListDetailMedia }>(DETAIL_QUERY, { id });
  return data.Media;
}
