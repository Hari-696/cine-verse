import { countryName } from "./countries";

/** A streaming provider available for one title in one country.
 *
 * `country` is retained on each entry so the grouping step can bucket titles by
 * country after mapping; within a single `MapCountry` every provider shares the
 * group's country code.
 */
export interface MapProvider {
  name: string;
  logoUrl: string | null;
  offerType: string;
  watchUrl: string | null;
  country: string | null;
}

/** One watchlist title as it appears within a single country on the map. */
export interface MapTitle {
  mediaId: string;
  title: string;
  posterUrl: string | null;
  year: number | null;
  kind: string;
  rank: number;
  providersInCountry: MapProvider[];
}

/** A country marker on the map, with the watchlist titles streamable there. */
export interface MapCountry {
  code: string;
  name: string;
  isHome: boolean;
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
    media_watch_providers: Array<{
      country: string | null;
      offer_type: string;
      watch_url: string | null;
      streaming_providers: { name: string; logo_url: string | null } | null;
    }> | null;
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
  };
  mediaWatchProviders: MapProvider[];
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
    },
    mediaWatchProviders: (row.media.media_watch_providers ?? []).map(
      (provider) => {
        const streaming = provider.streaming_providers;
        return {
          country: provider.country,
          name: streaming?.name ?? "Unknown provider",
          logoUrl: streaming?.logo_url ?? null,
          offerType: provider.offer_type,
          watchUrl: provider.watch_url,
        };
      }),
  };
}

/** Group active watchlist titles by the countries they stream in.
 *
 * A title appears under every country where at least one of its streaming
 * providers is available. The home country (from the user's profile) is always
 * included, even when it has no streamable titles, so the map always centers on
 * something meaningful.
 */
export function groupWatchlistByCountry(
  entries: MapWatchlistEntry[],
  homeCountry: string | null,
): MapCountry[] {
  const byCountryMedia = new Map<
    string,
    Map<string, { title: MapTitle; providers: MapProvider[] }>
  >();

  for (const entry of entries) {
    const baseTitle: MapTitle = {
      mediaId: entry.media.id,
      title: entry.media.title,
      posterUrl: entry.media.posterUrl,
      year: entry.media.year,
      kind: entry.media.kind,
      rank: entry.rank,
      providersInCountry: [],
    };
    for (const provider of entry.mediaWatchProviders) {
      const countryCode = provider.country;
      if (!countryCode) continue;
      let mediaMap = byCountryMedia.get(countryCode);
      if (!mediaMap) {
        mediaMap = new Map();
        byCountryMedia.set(countryCode, mediaMap);
      }
      let item = mediaMap.get(entry.media.id);
      if (!item) {
        item = { title: { ...baseTitle }, providers: [] };
        mediaMap.set(entry.media.id, item);
      }
      item.providers.push({
        name: provider.name,
        logoUrl: provider.logoUrl,
        offerType: provider.offerType,
        watchUrl: provider.watchUrl,
        country: provider.country,
      });
    }
  }

  const countries: MapCountry[] = [];
  for (const [code, mediaMap] of byCountryMedia) {
    const titles = [...mediaMap.values()].map((item) => ({
      ...item.title,
      providersInCountry: item.providers,
    }));
    countries.push({
      code,
      name: countryName(code),
      isHome: code === homeCountry,
      titleCount: titles.length,
      titles,
    });
  }

  // Always surface the home country, even with no streamable titles yet.
  if (homeCountry && !byCountryMedia.has(homeCountry)) {
    countries.push({
      code: homeCountry,
      name: countryName(homeCountry),
      isHome: true,
      titleCount: 0,
      titles: [],
    });
  }

  return countries.sort((left, right) => {
    if (left.isHome !== right.isHome) return left.isHome ? -1 : 1;
    if (left.titleCount !== right.titleCount) return right.titleCount - left.titleCount;
    return left.name.localeCompare(right.name);
  });
}
