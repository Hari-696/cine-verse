import { countryName } from "./countries";

/** A watchlist title as it appears within a single country on the map. */
export interface MapTitle {
  mediaId: string;
  title: string;
  posterUrl: string | null;
  year: number | null;
  kind: string;
  rank: number;
}

/** A country marker on the map, with the watchlist titles originating there. */
export interface MapCountry {
  code: string;
  name: string;
  titleCount: number;
  titles: MapTitle[];
}

/** Snake_case row returned by the map watchlist query. */
export interface MapWatchlistRow {
  id: string;
  rank: number;
  status: string;
  watch_status: string;
  media: {
    id: string;
    title: string;
    poster_url: string | null;
    release_date: string | null;
    year: number | null;
    kind: string;
    origin_countries: string[];
  };
}

/** CamelCase entry produced after mapping a Supabase row. */
export interface MapWatchlistEntry {
  id: string;
  rank: number;
  status: string;
  watchStatus: string;
  media: {
    id: string;
    title: string;
    posterUrl: string | null;
    releaseDate: string | null;
    year: number | null;
    kind: string;
    originCountries: string[];
  };
}

/** Map the Supabase snake_case watchlist row into a camelCase entry. */
export function mapMapWatchlistRow(row: MapWatchlistRow): MapWatchlistEntry {
  return {
    id: row.id,
    rank: row.rank,
    status: row.status,
    watchStatus: row.watch_status,
    media: {
      id: row.media.id,
      title: row.media.title,
      posterUrl: row.media.poster_url,
      releaseDate: row.media.release_date,
      year: row.media.year,
      kind: row.media.kind,
      originCountries: row.media.origin_countries ?? [],
    },
  };
}

/** Group active watchlist titles by each country of origin.
 *
 * A title appears under every country listed in its `origin_countries`, so a
 * co-production (e.g. `['JP', 'US']`) shows under both Japan and the US.
 * Countries are sorted by title count descending, then alphabetically.
 */
export function groupWatchlistByCountry(
  entries: MapWatchlistEntry[],
): MapCountry[] {
  const byCountryMedia = new Map<string, Map<string, MapTitle>>();

  for (const entry of entries) {
    for (const countryCode of entry.media.originCountries) {
      let mediaMap = byCountryMedia.get(countryCode);
      if (!mediaMap) {
        mediaMap = new Map();
        byCountryMedia.set(countryCode, mediaMap);
      }
      mediaMap.set(entry.media.id, {
        mediaId: entry.media.id,
        title: entry.media.title,
        posterUrl: entry.media.posterUrl,
        year: entry.media.year,
        kind: entry.media.kind,
        rank: entry.rank,
      });
    }
  }

  const countries: MapCountry[] = [];
  for (const [code, mediaMap] of byCountryMedia) {
    const titles = [...mediaMap.values()];
    countries.push({
      code,
      name: countryName(code),
      titleCount: titles.length,
      titles,
    });
  }

  return countries.sort((left, right) => {
    if (left.titleCount !== right.titleCount) return right.titleCount - left.titleCount;
    return left.name.localeCompare(right.name);
  });
}
