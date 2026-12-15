import { anilistDetail, type AniListDetailMedia } from "../_shared/anilist.ts";
import {
  type CatalogMediaRow,
  type ExternalIdentity,
  loadCatalogMedia,
  loadCatalogMediaByAniListId,
  loadCatalogMediaByExternalIdentity,
  persistMediaSummary,
} from "../_shared/catalog.ts";
import {
  errorResponse,
  HttpError,
  jsonResponse,
  preflight,
  requireMethod,
} from "../_shared/http.ts";
import {
  type AniListRichDetail,
  normalizeAniListDetail,
  normalizeTmdbDetail,
  type TmdbRichDetail,
} from "../_shared/media-detail.ts";
import {
  normalizeAniListMedia,
  normalizeTmdbSearchResult,
} from "../_shared/normalize.ts";
import {
  deduplicateUpsertRows,
  mergeTmdbAvailabilityRows,
  mergeTmdbCreditRows,
  mergeTmdbPeopleRows,
  mergeTmdbProviderRows,
  TMDB_PROVIDER_CONFLICT_COLUMNS,
  type TmdbAvailabilityUpsertRow,
  type TmdbCreditUpsertRow,
  type TmdbPeopleUpsertRow,
  type TmdbProviderUpsertRow,
} from "../_shared/upsert.ts";
import {
  buildWatchProviderUrl,
  normalizeWatchProviders,
} from "../_shared/watch-providers.ts";
import { tmdbDetails } from "../_shared/tmdb.ts";
import {
  type AuthenticatedContext,
  requireUser,
  serviceClient,
} from "../_shared/auth.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UPSTREAM_REFERENCE = /^(tmdb|anilist):(movie|tv|anime):(\d+)$/;
const OFFER_TYPES = ["flatrate", "free", "ads", "rent", "buy"] as const;

function tmdbOriginCountries(
  body: Record<string, unknown>,
  kind: "movie" | "tv",
): string[] {
  const originCountry = body.origin_country;
  if (Array.isArray(originCountry) && originCountry.length > 0) {
    return originCountry.filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
  }
  if (kind === "movie") {
    const productionCountries = body.production_countries;
    if (Array.isArray(productionCountries)) {
      return productionCountries
        .map((c) => (c as Record<string, unknown>)?.iso_3166_1)
        .filter((c): c is string => typeof c === "string" && c.length > 0);
    }
  }
  return [];
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? value as Record<string, unknown>
    : {};
}

function list(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(record) : [];
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function positiveInteger(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/** A cached row is hydrated enough to skip an upstream detail refresh. */
function isCatalogRowHydrated(
  row: CatalogMediaRow,
  kind: "movie" | "tv" | "anime",
): boolean {
  if (!text(row.status)) return false;
  if (kind === "tv" || kind === "anime") {
    if (row.episode_count === null) return false;
    if (row.season_count === null) return false;
    if (!row.media_studios?.length) return false;
  }
  return true;
}

function tmdbImage(path: unknown, width: "w185" | "w500" | "w1280"): string | null {
  const value = text(path);
  return value ? `https://image.tmdb.org/t/p/${width}${value}` : null;
}

function anilistDate(media: AniListDetailMedia): string | null {
  const year = media.startDate?.year;
  if (!year) return null;
  return `${year}-${String(media.startDate?.month ?? 1).padStart(2, "0")}-${
    String(media.startDate?.day ?? 1).padStart(2, "0")
  }`;
}

type MediaReference =
  | { type: "canonical"; id: string }
  | { type: "external"; identity: ExternalIdentity };

function parseMediaReference(value: string): MediaReference {
  if (UUID.test(value)) return { type: "canonical", id: value };
  const match = UPSTREAM_REFERENCE.exec(value);
  if (!match) {
    throw new HttpError(
      400,
      "INVALID_MEDIA_ID",
      "A canonical media UUID or upstream media reference is required.",
    );
  }
  const source = match[1];
  const mediaKind = match[2];
  const id = Number(match[3]);
  if (source === "tmdb" && mediaKind === "anime") {
    throw new HttpError(400, "INVALID_MEDIA_ID", "TMDB anime references are invalid.");
  }
  if (source === "anilist" && mediaKind !== "anime") {
    throw new HttpError(
      400,
      "INVALID_MEDIA_ID",
      "AniList references must identify an anime.",
    );
  }
  return {
    type: "external",
    identity: {
      source: source as "tmdb" | "anilist",
      externalId: String(id),
      mediaKind: mediaKind as "movie" | "tv" | "anime",
    },
  };
}

async function resolveCatalogMedia(
  reference: MediaReference,
): Promise<CatalogMediaRow | null> {
  if (reference.type === "canonical") return loadCatalogMedia(reference.id);

  if (reference.identity.source === "anilist") {
    const series = await loadCatalogMediaByAniListId(
      Number(reference.identity.externalId),
    );
    if (series) return series;
  }

  const existing = await loadCatalogMediaByExternalIdentity(reference.identity);
  if (existing) return existing;

  if (reference.identity.source === "tmdb") {
    const kind = reference.identity.mediaKind as "movie" | "tv";
    const id = Number(reference.identity.externalId);
    const body = await tmdbDetails(kind, id);
    const summary = normalizeTmdbSearchResult(
      { ...body, id, media_type: kind },
      null,
    );
    const persisted = await persistMediaSummary(summary, reference.identity);
    return loadCatalogMedia(persisted.id);
  }

  const id = Number(reference.identity.externalId);
  const media = await anilistDetail(id);
  const summary = normalizeAniListMedia(media);
  const persisted = await persistMediaSummary(summary, reference.identity);
  return loadCatalogMedia(persisted.id);
}

async function persistTmdbCredits(
  mediaId: string,
  credits: Record<string, unknown>,
): Promise<void> {
  const cast = list(credits.cast).slice(0, 12).map((credit, index) => ({
    credit,
    index,
    role: "cast",
  }));
  const crew = list(credits.crew)
    .filter((credit) =>
      ["Director", "Creator", "Writer", "Screenplay"].includes(String(credit.job))
    )
    .slice(0, 8)
    .map((credit, index) => ({ credit, index, role: "crew" }));
  const entries = [...cast, ...crew];
  if (entries.length === 0) return;

  const peopleRows = deduplicateUpsertRows<TmdbPeopleUpsertRow>(
    entries.flatMap(({ credit }) => {
      const tmdbId = numberValue(credit.id);
      if (tmdbId === null) return [];
      return [{
        tmdb_id: tmdbId,
        name: text(credit.name) ?? "Unknown",
        profile_url: tmdbImage(credit.profile_path, "w500"),
      }];
    }),
    ["tmdb_id"],
    mergeTmdbPeopleRows,
  );
  const { data: people, error: peopleError } = await serviceClient()
    .from("people")
    .upsert(peopleRows, { onConflict: "tmdb_id" })
    .select("id, tmdb_id");
  if (peopleError) throw peopleError;
  const personIds = new Map(
    (people ?? []).map((person) => [Number(person.tmdb_id), String(person.id)]),
  );

  const rows = deduplicateUpsertRows<TmdbCreditUpsertRow>(
    entries.flatMap(({ credit, index, role }) => {
      const tmdbId = numberValue(credit.id);
      const personId = tmdbId === null ? undefined : personIds.get(tmdbId);
      if (!personId) return [];
      return [{
        media_id: mediaId,
        person_id: personId,
        credit_key: `tmdb:${text(credit.credit_id) ?? `${tmdbId}:${role}:${index}`}`,
        role: role as TmdbCreditUpsertRow["role"],
        character_or_job: text(role === "cast" ? credit.character : credit.job),
        display_order: index,
      }];
    }),
    ["media_id", "credit_key"],
    mergeTmdbCreditRows,
  );
  if (rows.length) {
    const { error } = await serviceClient()
      .from("media_credits")
      .upsert(rows, { onConflict: "media_id,credit_key" });
    if (error) throw error;
  }
}

async function persistTmdbProviders(
  mediaId: string,
  providers: Record<string, unknown>,
  country: string | null,
  title: string,
): Promise<void> {
  if (!country) return;
  const regional = record(record(providers.results)[country]);
  const link = text(regional.link);
  const providerEntries = OFFER_TYPES.flatMap((offerType) =>
    list(regional[offerType]).map((provider) => ({ provider, offerType }))
  );
  const providerRows = deduplicateUpsertRows<TmdbProviderUpsertRow>(
    providerEntries.flatMap(({ provider }) => {
      const id = numberValue(provider.provider_id);
      if (id === null || !Number.isInteger(id) || id <= 0) return [];
      const displayPriority = numberValue(provider.display_priority);
      return [{
        tmdb_provider_id: id,
        name: text(provider.provider_name) ?? "Unknown provider",
        logo_url: tmdbImage(provider.logo_path, "w500"),
        display_priority: displayPriority !== null && Number.isInteger(displayPriority)
          ? displayPriority
          : 1000,
      }];
    }),
    TMDB_PROVIDER_CONFLICT_COLUMNS,
    mergeTmdbProviderRows,
  );
  if (providerRows.length === 0) return;

  const { error: providerError } = await serviceClient()
    .from("streaming_providers")
    .upsert(providerRows, { onConflict: TMDB_PROVIDER_CONFLICT_COLUMNS.join(",") });
  if (providerError) throw providerError;
  const coverageRows = deduplicateUpsertRows(
    providerRows.map((provider) => ({ provider_id: provider.tmdb_provider_id, country })),
    ["provider_id", "country"],
  );
  const { error: coverageError } = await serviceClient().from("watch_provider_coverage")
    .upsert(coverageRows, { onConflict: "provider_id,country" });
  if (coverageError) throw coverageError;

  const availabilityRows = deduplicateUpsertRows<TmdbAvailabilityUpsertRow>(
    providerEntries.flatMap(({ provider, offerType }) => {
      const providerId = numberValue(provider.provider_id);
      if (providerId === null || !Number.isInteger(providerId) || providerId <= 0) {
        return [];
      }
      return [{
        media_id: mediaId,
        provider_id: providerId,
        country,
        offer_type: offerType,
        watch_url: buildWatchProviderUrl({
          tmdbProviderId: providerId,
          providerName: text(provider.provider_name) ?? "Unknown provider",
          title,
          tmdbWatchLink: link,
        }),
      }];
    }),
    ["media_id", "provider_id", "country", "offer_type"],
    mergeTmdbAvailabilityRows,
  );
  if (availabilityRows.length === 0) return;
  const { error } = await serviceClient()
    .from("media_watch_providers")
    .upsert(availabilityRows, { onConflict: "media_id,provider_id,country,offer_type" });
  if (error) throw error;
}

async function persistTmdbStudios(
  mediaId: string,
  body: Record<string, unknown>,
): Promise<void> {
  const candidateLists = [
    list(body.production_companies),
    list(body.networks),
    list(body.created_by),
  ];
  const rows = deduplicateUpsertRows(
    candidateLists.flat().flatMap((studio) => {
      const id = numberValue(studio.id);
      const name = text(studio.name);
      if (id === null || name === null) return [];
      return [{ source: "tmdb", external_id: String(id), name }];
    }),
    ["source", "external_id"],
    (existing, incoming) => ({
      ...existing,
      name: existing.name || incoming.name,
    }),
  );
  if (rows.length === 0) return;
  const { data, error: studioError } = await serviceClient().from("studios").upsert(
    rows,
    { onConflict: "source,external_id" },
  ).select("id, external_id");
  if (studioError) throw studioError;
  const mediaStudioRows = deduplicateUpsertRows(
    (data ?? []).map((studio) => ({
      media_id: mediaId,
      studio_id: String(studio.external_id),
      is_primary: true,
    })),
    ["media_id", "studio_id"],
    (existing, incoming) => ({
      ...existing,
      is_primary: existing.is_primary || incoming.is_primary,
    }),
  );
  if (mediaStudioRows.length > 0) {
    const { error: linkError } = await serviceClient().from("media_studios").upsert(
      mediaStudioRows,
      { onConflict: "media_id,studio_id" },
    );
    if (linkError) throw linkError;
  }
}

interface TmdbRefreshResult {
  warnings: string[];
  watchProviderCountry: string;
  rich: TmdbRichDetail | null;
}

async function refreshTmdb(
  row: CatalogMediaRow,
  kind: "movie" | "tv",
  tmdbId: number,
  country: string,
): Promise<TmdbRefreshResult> {
  let body: Record<string, unknown>;
  try {
    body = await tmdbDetails(kind, tmdbId);
  } catch (error) {
    console.error("TMDB detail refresh", error);
    return {
      warnings: ["TMDB details could not be refreshed; showing cached metadata."],
      watchProviderCountry: country,
      rich: null,
    };
  }

  const rich = normalizeTmdbDetail(body, kind);
  const searchTitle = text(kind === "movie" ? body.title : body.name) ?? row.title;
  const releaseDate = text(kind === "movie" ? body.release_date : body.first_air_date);
  const { error } = await serviceClient().from("media_items").update({
    title: searchTitle,
    original_title: text(kind === "movie" ? body.original_title : body.original_name),
    overview: text(body.overview) ?? "",
    poster_url: tmdbImage(body.poster_path, "w500") ?? row.poster_url,
    backdrop_url: tmdbImage(body.backdrop_path, "w1280") ?? row.backdrop_url,
    release_date: releaseDate,
    year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    origin_countries: tmdbOriginCountries(body, kind),
    original_language: kind === "tv" ? text(body.original_language) : null,
    runtime_minutes: rich.runtimeMinutes,
    episode_count: kind === "tv" ? rich.episodeCount : null,
    season_count: kind === "tv" ? rich.seasonCount : null,
    status: text(body.status),
    vote_average: rich.voteAverage,
    trailer_youtube_id: rich.trailerYoutubeId ?? row.trailer_youtube_id,
    genres: rich.genres,
  }).eq("id", row.id);
  if (error) throw error;

  // Persist TMDB production studios (companies, then networks, then creators).
  await persistTmdbStudios(row.id, body);

  const credits = record(body.credits);
  await persistTmdbCredits(row.id, credits);

  const providers = record(body["watch/providers"]);
  let watchProviderCountry = country;
  let available = normalizeWatchProviders(
    providers,
    watchProviderCountry,
    searchTitle,
  );
  if (available.length === 0 && watchProviderCountry === "IN") {
    watchProviderCountry = "US";
    available = normalizeWatchProviders(
      providers,
      watchProviderCountry,
      searchTitle,
    );
  }
  await persistTmdbProviders(
    row.id,
    providers,
    watchProviderCountry,
    searchTitle,
  );

  return { warnings: [], watchProviderCountry, rich };
}

interface AnimeRefreshResult {
  warnings: string[];
  rich: AniListRichDetail | null;
}

async function refreshAnime(
  row: CatalogMediaRow,
  anilistId: number,
): Promise<AnimeRefreshResult> {
  try {
    const media = await anilistDetail(anilistId);
    const rich = normalizeAniListDetail(media);
    const title = media.title?.english ?? media.title?.romaji ?? media.title?.native ??
      row.title;
    const releaseDate = anilistDate(media);
    const originCountries: string[] = media.countryOfOrigin
      ? [media.countryOfOrigin]
      : ["JP"];
    const { error } = await serviceClient().from("media_items").update({
      title,
      original_title: media.title?.romaji ?? media.title?.native,
      overview: rich.description,
      poster_url: media.coverImage?.extraLarge ?? media.coverImage?.large ??
        row.poster_url,
      backdrop_url: media.bannerImage ?? row.backdrop_url,
      release_date: releaseDate,
      year: media.startDate?.year ?? null,
      origin_countries: originCountries,
      runtime_minutes: media.duration ?? row.runtime_minutes,
      episode_count: rich.episodeCount ?? row.episode_count,
      vote_average: rich.voteAverage ?? row.vote_average,
      trailer_youtube_id: rich.trailerYoutubeId ?? row.trailer_youtube_id,
      genres: rich.genres,
    }).eq("id", row.id);
    if (error) throw error;

    const studioEdges = media.studios.edges.filter((edge) => edge.isMain);
    const studioEntries = studioEdges.length > 0
      ? studioEdges.map((edge) => edge.node)
      : media.studios.nodes;
    if (studioEntries.length > 0) {
      const studioRows = deduplicateUpsertRows(
        studioEntries.map((studio) => ({
          source: "anilist",
          external_id: String(studio.id),
          name: studio.name,
        })),
        ["source", "external_id"],
        (existing, incoming) => ({
          ...existing,
          name: existing.name || incoming.name,
        }),
      );
      const { data, error: studioError } = await serviceClient().from("studios").upsert(
        studioRows,
        { onConflict: "source,external_id" },
      ).select("id, external_id");
      if (studioError) throw studioError;
      const mediaStudioRows = deduplicateUpsertRows(
        (data ?? []).map((studio) => ({
          media_id: row.id,
          studio_id: String(studio.id),
          is_primary: true,
        })),
        ["media_id", "studio_id"],
        (existing, incoming) => ({
          ...existing,
          is_primary: existing.is_primary || incoming.is_primary,
        }),
      );
      if (mediaStudioRows.length > 0) {
        const { error: linkError } = await serviceClient().from("media_studios").upsert(
          mediaStudioRows,
          { onConflict: "media_id,studio_id" },
        );
        if (linkError) throw linkError;
      }
    }

    return { warnings: [], rich };
  } catch (error) {
    console.error("AniList detail refresh", error);
    return {
      warnings: ["AniList details could not be refreshed; showing cached metadata."],
      rich: null,
    };
  }
}

function uniquePeople<T extends { name: string; characterOrJob: string | null }>(
  people: readonly T[],
): T[] {
  const seen = new Set<string>();
  return people.filter((person) => {
    const key = `${person.name}:${person.characterOrJob ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function detailResponse(
  row: CatalogMediaRow,
  country: string,
  warnings: string[],
  tmdbRich: TmdbRichDetail | null,
  animeRich: AniListRichDetail | null,
) {
  const tmdbIdentity = row.media_external_ids.find((external) =>
    external.source === "tmdb"
  );
  const anilistIdentity = row.media_external_ids.find((external) =>
    external.source === "anilist"
  );
  const representative = row.anime_series_members.find((member) =>
    member.is_representative
  );
  const tmdbId = positiveInteger(tmdbIdentity?.external_id);
  const anilistId = positiveInteger(anilistIdentity?.external_id) ??
    positiveInteger(representative?.anilist_id);
  const tmdbMediaKind = tmdbIdentity?.media_kind === "movie" ||
      tmdbIdentity?.media_kind === "tv"
    ? tmdbIdentity.media_kind
    : null;

  const databaseCredits = row.media_credits
    .sort((a, b) => a.display_order - b.display_order)
    .map((credit) => ({
      personId: credit.people?.id ?? null,
      name: credit.people?.name ?? "Unknown",
      role: credit.role,
      characterOrJob: credit.character_or_job,
      profileUrl: credit.people?.profile_url ?? null,
    }));
  const databaseCast = databaseCredits.filter((credit) => credit.role === "cast");
  const databaseDirectors = databaseCredits.filter((credit) =>
    credit.role === "crew" &&
    (credit.characterOrJob === "Director" || credit.characterOrJob === "Creator")
  );
  const cast = tmdbRich?.cast ?? databaseCast;
  const directors = uniquePeople([
    ...(tmdbRich?.directors ?? databaseDirectors),
    ...(animeRich?.directors ?? []),
  ]);
  const credits = uniquePeople([
    ...(tmdbRich?.credits ?? databaseCredits),
    ...(animeRich?.directors ?? []),
  ]);
  const recommendations = row.kind === "anime"
    ? animeRich?.recommendations ?? tmdbRich?.recommendations ?? []
    : tmdbRich?.recommendations ?? [];
  const seasons = tmdbRich?.seasons.length ? tmdbRich.seasons : animeRich?.seasons ?? [];
  const totalEpisodes = tmdbRich?.totalEpisodes ??
    animeRich?.totalEpisodes ?? null;

  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    originalTitle: row.original_title,
    overview: animeRich?.description ?? row.overview,
    posterUrl: row.poster_url,
    backdropUrl: row.backdrop_url,
    releaseDate: row.release_date,
    year: row.year,
    source: row.canonical_source,
    matchedSeason: null,
    originCountries: row.origin_countries ?? [],
    originalLanguage: row.original_language ?? null,
    genres: animeRich?.genres ?? tmdbRich?.genres ?? row.genres,
    runtimeMinutes: row.runtime_minutes,
    episodeCount: row.episode_count,
    totalEpisodes,
    seasonCount: tmdbRich?.seasonCount ?? (seasons.length > 0 ? seasons.length : null),
    seasons,
    voteAverage: row.vote_average === null ? null : Number(row.vote_average),
    averageScore: animeRich?.averageScore ?? null,
    status: row.status ?? animeRich?.status ?? null,
    nextAiringEpisode: animeRich?.nextAiringEpisode ?? null,
    trailerYoutubeId: row.trailer_youtube_id,
    studios: animeRich?.studios.length
      ? animeRich.studios
      : row.media_studios.map((entry) => entry.studios?.name).filter((name) =>
        name !== undefined
      ),
    cast,
    directors,
    credits,
    animeStaff: animeRich?.staff ?? [],
    animeCharacters: animeRich?.characters ?? [],
    relations: animeRich?.relations ?? [],
    recommendations,
    watchProviderCountry: country,
    watchProviders: row.media_watch_providers
      .filter((provider) => provider.country === country && provider.streaming_providers)
      .map((provider) => ({
        id: provider.provider_id,
        name: provider.streaming_providers?.name ?? "Unknown provider",
        logoUrl: provider.streaming_providers?.logo_url ?? null,
        offerType: provider.offer_type,
        watchUrl: buildWatchProviderUrl({
          tmdbProviderId: provider.provider_id,
          providerName: provider.streaming_providers?.name ?? "Unknown provider",
          title: row.title,
          tmdbWatchLink: provider.watch_url,
        }),
      })),
    externalStreamingLinks: animeRich?.externalStreamingLinks ?? [],
    tmdbId,
    tmdbMediaKind,
    anilistId,
    warnings,
  };
}

async function resolveCountry(
  request: Request,
  auth: AuthenticatedContext,
): Promise<string> {
  const url = new URL(request.url);
  const requested = url.searchParams.get("country")?.trim().toUpperCase();
  if (requested) {
    if (!/^[A-Z]{2}$/.test(requested)) {
      throw new HttpError(400, "INVALID_COUNTRY", "Country must be an ISO alpha-2 code.");
    }
    return requested;
  }

  const { data, error } = await auth.client
    .from("profiles")
    .select("country")
    .eq("id", auth.userId)
    .maybeSingle();
  if (error) {
    throw new HttpError(500, "PROFILE_READ_FAILED", "Profile lookup failed.");
  }
  const profileCountry = data?.country?.trim().toUpperCase();
  return profileCountry && /^[A-Z]{2}$/.test(profileCountry) ? profileCountry : "IN";
}

Deno.serve(async (request) => {
  const startTime = Date.now();
  const options = preflight(request);
  if (options) return options;
  try {
    requireMethod(request, "GET");
    const auth = await requireUser(request);
    const url = new URL(request.url);
    const reference = parseMediaReference(url.searchParams.get("id") ?? "");
    const country = await resolveCountry(request, auth);

    const initial = await resolveCatalogMedia(reference);
    if (!initial) {
      throw new HttpError(404, "MEDIA_NOT_FOUND", "This title is not in the catalog.");
    }

    // Cache fast-path: if media was updated within 24h, skip upstream refreshes
    const updatedAt = initial.updated_at;
    const now = Date.now();
    const hoursSinceUpdate = updatedAt
      ? (now - new Date(updatedAt).getTime()) / (1000 * 60 * 60)
      : Infinity;
    const isFresh = hoursSinceUpdate < 24;

    const tmdb = initial.media_external_ids.find((external) =>
      external.source === "tmdb"
    );
    const anilist = initial.media_external_ids.find((external) =>
      external.source === "anilist"
    );
    const representative = initial.anime_series_members.find((member) =>
      member.is_representative
    );
    const resolvedAnilistId = positiveInteger(anilist?.external_id) ??
      positiveInteger(representative?.anilist_id);

    // Only take the 24h cache fast-path when the cached row is actually
    // hydrated (status + TV/anime episode/season/studio detail). Otherwise
    // refresh from upstream even if the row was recently updated.
    const isHydrated = isCatalogRowHydrated(initial, initial.kind);
    const skipTmdb = !tmdb || (isFresh && isHydrated);
    const skipAnime = resolvedAnilistId === null || (isFresh && isHydrated);

    let warnings: string[] = [];
    let watchProviderCountry = country;
    let tmdbRich: TmdbRichDetail | null = null;
    let animeRich: AniListRichDetail | null = null;

    // Parallel refresh of TMDB and AniList (skip if cache is fresh & hydrated)
    let tmdbDuration = 0;
    let animeDuration = 0;
    const refreshTmdbPromise = skipTmdb
      ? Promise.resolve({
        warnings: [] as string[],
        watchProviderCountry: country as string,
        rich: null as TmdbRichDetail | null,
      })
      : (async () => {
        const t = Date.now();
        const kind = tmdb.media_kind === "movie" ? "movie" : "tv";
        const result = await refreshTmdb(
          initial,
          kind,
          Number(tmdb.external_id),
          country,
        );
        tmdbDuration = Date.now() - t;
        return result;
      })();
    const refreshAnimePromise = skipAnime
      ? Promise.resolve({
        warnings: [] as string[],
        rich: null as AniListRichDetail | null,
      })
      : (async () => {
        const t = Date.now();
        const result = await refreshAnime(initial, resolvedAnilistId);
        animeDuration = Date.now() - t;
        return result;
      })();

    const [refreshedTmdb, refreshedAnime] = await Promise.all([
      refreshTmdbPromise,
      refreshAnimePromise,
    ]);
    warnings = [...refreshedTmdb.warnings, ...refreshedAnime.warnings];
    watchProviderCountry = refreshedTmdb.watchProviderCountry;
    tmdbRich = refreshedTmdb.rich;
    animeRich = refreshedAnime.rich;

    const refreshed = await loadCatalogMedia(initial.id);
    const timing = [
      `cache;dur=${Math.max(0, Date.now() - startTime - tmdbDuration - animeDuration)}`,
      `tmdb;dur=${tmdbDuration}`,
      `anilist;dur=${animeDuration}`,
    ].filter(Boolean).join(", ");

    return jsonResponse(
      request,
      detailResponse(
        refreshed ?? initial,
        watchProviderCountry,
        warnings,
        tmdbRich,
        animeRich,
      ),
      200,
      { "Server-Timing": timing },
    );
  } catch (error) {
    return errorResponse(request, error);
  }
});
