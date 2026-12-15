import { serviceClient } from "./auth.ts";
import { HttpError } from "./http.ts";
import type { MediaSummary } from "./normalize.ts";
import { deduplicateUpsertRows } from "./upsert.ts";

export interface ExternalIdentity {
  source: "tmdb" | "anilist";
  externalId: string;
  mediaKind: "movie" | "tv" | "anime";
}

export interface SeriesMemberRow {
  media_id: string;
  anilist_id: number;
  cluster_key: string;
  member_position: number;
  is_representative: boolean;
  match_method:
    | "tmdb_external_id"
    | "tmdb_title_year"
    | "anilist_representative"
    | "manual";
  match_confidence: number;
  mapping_version: number;
  requires_review: boolean;
}

function summaryColumns(summary: MediaSummary) {
  return {
    kind: summary.kind,
    title: summary.title,
    original_title: summary.originalTitle,
    overview: summary.overview,
    poster_url: summary.posterUrl,
    backdrop_url: summary.backdropUrl,
    release_date: summary.releaseDate,
    year: summary.year,
    origin_countries: summary.originCountries,
    original_language: summary.originalLanguage,
    canonical_source: summary.source,
  };
}

async function findCanonicalId(identity: ExternalIdentity): Promise<string | null> {
  const { data, error } = await serviceClient()
    .from("media_external_ids")
    .select("media_id")
    .eq("source", identity.source)
    .eq("external_id", identity.externalId)
    .eq("media_kind", identity.mediaKind)
    .maybeSingle();
  if (error) throw new HttpError(500, "CATALOG_READ_FAILED", "Catalog lookup failed.");
  return data?.media_id ?? null;
}

async function updateSummary(mediaId: string, summary: MediaSummary): Promise<void> {
  const { error } = await serviceClient()
    .from("media_items")
    .update(summaryColumns(summary))
    .eq("id", mediaId);
  if (error) throw new HttpError(500, "CATALOG_WRITE_FAILED", "Catalog update failed.");
}

export async function persistMediaSummary(
  summary: MediaSummary,
  identity: ExternalIdentity,
): Promise<MediaSummary> {
  const existingId = await findCanonicalId(identity);
  if (existingId) {
    await updateSummary(existingId, summary);
    return { ...summary, id: existingId };
  }

  const { data: inserted, error: insertError } = await serviceClient()
    .from("media_items")
    .insert(summaryColumns(summary))
    .select("id")
    .single();
  if (insertError || !inserted) {
    console.error("Catalog media insert", insertError);
    throw new HttpError(500, "CATALOG_WRITE_FAILED", "Catalog insert failed.");
  }

  const { error: externalError } = await serviceClient()
    .from("media_external_ids")
    .insert({
      media_id: inserted.id,
      source: identity.source,
      external_id: identity.externalId,
      media_kind: identity.mediaKind,
    });
  if (!externalError) return { ...summary, id: inserted.id };

  // A concurrent request may have inserted the same external identity.
  if (externalError.code === "23505") {
    const canonicalId = await findCanonicalId(identity);
    if (canonicalId) {
      await serviceClient().from("media_items").delete().eq("id", inserted.id);
      await updateSummary(canonicalId, summary);
      return { ...summary, id: canonicalId };
    }
  }
  console.error("Catalog external ID insert", externalError);
  throw new HttpError(500, "CATALOG_WRITE_FAILED", "Catalog identity insert failed.");
}

/** Preserve an additional upstream identity on an already canonical media item. */
export async function attachExternalIdentity(
  mediaId: string,
  identity: ExternalIdentity,
): Promise<void> {
  const existingId = await findCanonicalId(identity);
  if (existingId === mediaId) return;
  if (existingId) {
    throw new HttpError(
      409,
      "EXTERNAL_IDENTITY_CONFLICT",
      "The upstream identity is already linked to another catalog item.",
    );
  }
  const { error } = await serviceClient().from("media_external_ids").insert({
    media_id: mediaId,
    source: identity.source,
    external_id: identity.externalId,
    media_kind: identity.mediaKind,
  });
  if (error && error.code !== "23505") {
    console.error("Catalog identity attachment", error);
    throw new HttpError(
      500,
      "CATALOG_WRITE_FAILED",
      "Catalog identity attachment failed.",
    );
  }
}

export async function persistSeriesMembers(rows: SeriesMemberRow[]): Promise<void> {
  if (rows.length === 0) return;
  const uniqueRows = deduplicateUpsertRows(
    rows,
    ["anilist_id"],
    (existing, incoming) => {
      const preferred = existing.match_confidence >= incoming.match_confidence
        ? existing
        : incoming;
      return {
        ...preferred,
        member_position: Math.min(existing.member_position, incoming.member_position),
        is_representative: existing.is_representative || incoming.is_representative,
        mapping_version: Math.max(existing.mapping_version, incoming.mapping_version),
        requires_review: existing.requires_review || incoming.requires_review,
      };
    },
  );
  const { error } = await serviceClient()
    .from("anime_series_members")
    .upsert(uniqueRows, { onConflict: "anilist_id" });
  if (error) {
    console.error("Anime mapping write", error);
    throw new HttpError(500, "ANIME_MAPPING_FAILED", "Anime series mapping failed.");
  }
}

export interface CatalogMediaRow {
  id: string;
  kind: "movie" | "tv" | "anime";
  title: string;
  original_title: string | null;
  overview: string;
  poster_url: string | null;
  backdrop_url: string | null;
  release_date: string | null;
  year: number | null;
  origin_countries: string[];
  original_language: string | null;
  runtime_minutes: number | null;
  episode_count: number | null;
  season_count: number | null;
  status: string | null;
  vote_average: number | null;
  trailer_youtube_id: string | null;
  genres: string[];
  canonical_source: "tmdb" | "anilist";
  updated_at: string | null;
  media_external_ids: {
    source: "tmdb" | "anilist";
    external_id: string;
    media_kind: "movie" | "tv" | "anime";
  }[];
  anime_series_members: {
    anilist_id: number;
    is_representative: boolean;
  }[];
  media_credits: {
    credit_key: string;
    role: "cast" | "crew";
    character_or_job: string | null;
    display_order: number;
    people: { id: string; name: string; profile_url: string | null } | null;
  }[];
  media_studios: { studios: { name: string } | null }[];
  media_watch_providers: {
    provider_id: number;
    country: string;
    offer_type: "flatrate" | "free" | "ads" | "rent" | "buy";
    watch_url: string | null;
    streaming_providers: {
      tmdb_provider_id: number;
      name: string;
      logo_url: string | null;
    } | null;
  }[];
}

export async function loadCatalogMediaByExternalIdentity(
  identity: ExternalIdentity,
): Promise<CatalogMediaRow | null> {
  const { data, error } = await serviceClient()
    .from("media_external_ids")
    .select("media_id")
    .eq("source", identity.source)
    .eq("external_id", identity.externalId)
    .eq("media_kind", identity.mediaKind)
    .maybeSingle();
  if (error) {
    console.error("Catalog external identity read", error);
    throw new HttpError(500, "CATALOG_READ_FAILED", "Catalog lookup failed.");
  }
  return data?.media_id ? loadCatalogMedia(String(data.media_id)) : null;
}

export async function loadCatalogMediaByAniListId(
  anilistId: number,
): Promise<CatalogMediaRow | null> {
  const { data, error } = await serviceClient()
    .from("anime_series_members")
    .select("media_id")
    .eq("anilist_id", anilistId)
    .maybeSingle();
  if (error) {
    console.error("Catalog anime member read", error);
    throw new HttpError(500, "CATALOG_READ_FAILED", "Catalog lookup failed.");
  }
  return data?.media_id ? loadCatalogMedia(String(data.media_id)) : null;
}

export async function loadCatalogMedia(id: string): Promise<CatalogMediaRow | null> {
  const { data, error } = await serviceClient()
    .from("media_items")
    .select(`
      id, kind, title, original_title, overview, poster_url, backdrop_url,
      release_date, year, origin_countries, original_language, updated_at, runtime_minutes, episode_count, season_count, status, vote_average,
      trailer_youtube_id, genres, canonical_source,
      media_external_ids(source, external_id, media_kind),
      anime_series_members(anilist_id, is_representative),
      media_credits(credit_key, role, character_or_job, display_order, people(id, name, profile_url)),
      media_studios(studios(name)),
      media_watch_providers(provider_id, country, offer_type, watch_url, streaming_providers(tmdb_provider_id, name, logo_url))
    `)
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("Catalog detail read", error);
    throw new HttpError(500, "CATALOG_READ_FAILED", "Catalog lookup failed.");
  }
  return data as unknown as CatalogMediaRow | null;
}
