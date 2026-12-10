import {
  type AuthenticatedContext,
  requireUser,
  serviceClient,
} from "../_shared/auth.ts";
import {
  anilistDetail,
  type AniListDetailMedia,
  type AniListStreamingLink,
  anilistStreamingLinks,
  filterAniListStreamingLinks,
} from "../_shared/anilist.ts";
import { type CatalogMediaRow, loadCatalogMedia } from "../_shared/catalog.ts";
import {
  errorResponse,
  HttpError,
  jsonResponse,
  preflight,
  requireMethod,
} from "../_shared/http.ts";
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
import {
  tmdbCredits,
  tmdbDetails,
  tmdbVideos,
  tmdbWatchProviders,
} from "../_shared/tmdb.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OFFER_TYPES = ["flatrate", "free", "ads", "rent", "buy"] as const;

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

function tmdbImage(path: unknown, width: "w500" | "w1280"): string | null {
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

function cleanDescription(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

async function persistTmdbCredits(
  mediaId: string,
  body: Record<string, unknown>,
): Promise<void> {
  const cast = list(body.cast).slice(0, 12).map((credit, index) => ({
    credit,
    index,
    role: "cast",
  }));
  const crew = list(body.crew)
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
  body: Record<string, unknown>,
  country: string | null,
  title: string,
): Promise<void> {
  if (!country) return;
  const regional = record(record(body.results)[country]);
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

async function refreshTmdb(
  row: CatalogMediaRow,
  kind: "movie" | "tv",
  tmdbId: number,
  country: string,
): Promise<{ warnings: string[]; watchProviderCountry: string }> {
  const [details, videos, credits, providers] = await Promise.allSettled([
    tmdbDetails(kind, tmdbId),
    tmdbVideos(kind, tmdbId),
    tmdbCredits(kind, tmdbId),
    tmdbWatchProviders(kind, tmdbId),
  ]);
  const warnings: string[] = [];
  let watchProviderCountry = country;
  let searchTitle = row.title;

  if (details.status === "fulfilled") {
    const body = details.value;
    searchTitle = text(kind === "movie" ? body.title : body.name) ?? row.title;
    const releaseDate = text(kind === "movie" ? body.release_date : body.first_air_date);
    const runtimes = Array.isArray(body.episode_run_time) ? body.episode_run_time : [];
    const { error } = await serviceClient().from("media_items").update({
      title: text(kind === "movie" ? body.title : body.name) ?? row.title,
      original_title: text(kind === "movie" ? body.original_title : body.original_name),
      overview: text(body.overview) ?? "",
      poster_url: tmdbImage(body.poster_path, "w500") ?? row.poster_url,
      backdrop_url: tmdbImage(body.backdrop_path, "w1280") ?? row.backdrop_url,
      release_date: releaseDate,
      year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
      runtime_minutes: numberValue(body.runtime) ?? numberValue(runtimes[0]),
      episode_count: numberValue(body.number_of_episodes),
      vote_average: numberValue(body.vote_average),
      genres: list(body.genres).map((genre) => text(genre.name)).filter((name) =>
        name !== null
      ),
    }).eq("id", row.id);
    if (error) throw error;
  } else {
    warnings.push("TMDB details could not be refreshed; showing cached metadata.");
  }

  if (videos.status === "fulfilled") {
    const trailer = list(videos.value.results).find((video) =>
      video.site === "YouTube" && video.type === "Trailer" && video.official === true
    ) ?? list(videos.value.results).find((video) =>
      video.site === "YouTube" && (video.type === "Trailer" || video.type === "Teaser")
    );
    if (trailer) {
      const { error } = await serviceClient().from("media_items")
        .update({ trailer_youtube_id: text(trailer.key) }).eq("id", row.id);
      if (error) {
        throw error;
      }
    }
  } else {
    warnings.push("Trailer information is temporarily unavailable.");
  }

  if (credits.status === "fulfilled") {
    await persistTmdbCredits(row.id, credits.value);
  } else {
    warnings.push("Credits are temporarily unavailable.");
  }
  if (providers.status === "fulfilled") {
    let available = normalizeWatchProviders(
      providers.value,
      watchProviderCountry,
      searchTitle,
    );
    if (available.length === 0 && watchProviderCountry === "IN") {
      watchProviderCountry = "US";
      available = normalizeWatchProviders(
        providers.value,
        watchProviderCountry,
        searchTitle,
      );
    }
    await persistTmdbProviders(
      row.id,
      providers.value,
      watchProviderCountry,
      searchTitle,
    );
  } else {
    warnings.push("Regional watch providers are temporarily unavailable.");
  }
  return { warnings, watchProviderCountry };
}

interface AnimeRefreshResult {
  warnings: string[];
  externalStreamingLinks: AniListStreamingLink[];
}

async function refreshAnime(
  row: CatalogMediaRow,
  anilistId: number,
): Promise<AnimeRefreshResult> {
  try {
    const media = await anilistDetail(anilistId);
    const title = media.title?.english ?? media.title?.romaji ?? media.title?.native ??
      row.title;
    const releaseDate = anilistDate(media);
    const { error } = await serviceClient().from("media_items").update({
      title,
      original_title: media.title?.romaji ?? media.title?.native,
      overview: cleanDescription(media.description),
      poster_url: media.coverImage?.extraLarge ?? media.coverImage?.large,
      backdrop_url: media.bannerImage,
      release_date: releaseDate,
      year: media.startDate?.year ?? null,
      runtime_minutes: media.duration,
      episode_count: media.episodes,
      vote_average: media.averageScore === null ? null : media.averageScore / 10,
      genres: media.genres,
    }).eq("id", row.id);
    if (error) throw error;

    const studios = media.studios.nodes.filter((studio) => studio.isAnimationStudio);
    if (studios.length) {
      const studioRows = deduplicateUpsertRows(
        studios.map((studio) => ({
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
    return {
      warnings: [],
      externalStreamingLinks: filterAniListStreamingLinks(media.externalLinks),
    };
  } catch (error) {
    console.error("AniList detail refresh", error);
    return {
      warnings: ["AniList details could not be refreshed; showing cached metadata."],
      externalStreamingLinks: [],
    };
  }
}

function detailResponse(
  row: CatalogMediaRow,
  country: string,
  warnings: string[],
  externalStreamingLinks: AniListStreamingLink[],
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

  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    originalTitle: row.original_title,
    overview: row.overview,
    posterUrl: row.poster_url,
    backdropUrl: row.backdrop_url,
    releaseDate: row.release_date,
    year: row.year,
    source: row.canonical_source,
    matchedSeason: null,
    genres: row.genres,
    runtimeMinutes: row.runtime_minutes,
    episodeCount: row.episode_count,
    voteAverage: row.vote_average === null ? null : Number(row.vote_average),
    trailerYoutubeId: row.trailer_youtube_id,
    studios: row.media_studios.map((entry) => entry.studios?.name).filter((name) =>
      name !== undefined
    ),
    credits: row.media_credits
      .sort((a, b) => a.display_order - b.display_order)
      .map((credit) => ({
        personId: credit.people?.id ?? null,
        name: credit.people?.name ?? "Unknown",
        role: credit.role,
        characterOrJob: credit.character_or_job,
        profileUrl: credit.people?.profile_url ?? null,
      })),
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
    externalStreamingLinks,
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
  const options = preflight(request);
  if (options) return options;
  try {
    requireMethod(request, "GET");
    const auth = await requireUser(request);
    const url = new URL(request.url);
    const id = url.searchParams.get("id") ?? "";
    if (!UUID.test(id)) {
      throw new HttpError(400, "INVALID_MEDIA_ID", "A canonical media UUID is required.");
    }
    const country = await resolveCountry(request, auth);

    const initial = await loadCatalogMedia(id);
    if (!initial) {
      throw new HttpError(404, "MEDIA_NOT_FOUND", "This title is not in the catalog.");
    }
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
    let warnings: string[] = [];
    let watchProviderCountry = country;
    let externalStreamingLinks: AniListStreamingLink[] = [];
    if (tmdb) {
      const kind = tmdb.media_kind === "movie" ? "movie" : "tv";
      const refreshedTmdb = await refreshTmdb(
        initial,
        kind,
        Number(tmdb.external_id),
        country,
      );
      warnings = refreshedTmdb.warnings;
      watchProviderCountry = refreshedTmdb.watchProviderCountry;
    }
    if (!tmdb && resolvedAnilistId !== null) {
      const refreshedAnime = await refreshAnime(initial, resolvedAnilistId);
      warnings = refreshedAnime.warnings;
      externalStreamingLinks = refreshedAnime.externalStreamingLinks;
    } else if (tmdb && resolvedAnilistId !== null) {
      try {
        externalStreamingLinks = await anilistStreamingLinks(resolvedAnilistId);
      } catch (error) {
        console.error("AniList streaming links refresh", error);
        warnings.push("AniList streaming links are temporarily unavailable.");
      }
    }

    const refreshed = await loadCatalogMedia(id);
    return jsonResponse(
      request,
      detailResponse(
        refreshed ?? initial,
        watchProviderCountry,
        warnings,
        externalStreamingLinks,
      ),
    );
  } catch (error) {
    return errorResponse(request, error);
  }
});
