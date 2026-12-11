import { type AniListStreamingLink, filterAniListStreamingLinks } from "./anilist.ts";
import { stripAniListHtml } from "./normalize.ts";

export type DetailMediaKind = "movie" | "tv" | "anime";
export type DetailSource = "tmdb" | "anilist";

export interface DetailPerson {
  personId: string | null;
  name: string;
  role: "cast" | "crew";
  characterOrJob: string | null;
  profileUrl: string | null;
}

export interface DetailStaff {
  name: string;
  role: string;
  imageUrl: string | null;
}

export interface DetailVoiceActor {
  name: string;
  imageUrl: string | null;
}

export interface DetailCharacter {
  name: string;
  imageUrl: string | null;
  voiceActors: DetailVoiceActor[];
}

export interface DetailRelation {
  id: string;
  title: string;
  posterUrl: string | null;
  mediaType: DetailMediaKind;
  year: number | null;
  relationType: string;
}

export interface DetailRecommendation {
  id: string;
  title: string;
  posterUrl: string | null;
  mediaType: DetailMediaKind;
  year: number | null;
  source: DetailSource;
}

export interface TmdbRichDetail {
  genres: string[];
  runtimeMinutes: number | null;
  episodeCount: number | null;
  seasonCount: number | null;
  voteAverage: number | null;
  trailerYoutubeId: string | null;
  cast: DetailPerson[];
  directors: DetailPerson[];
  credits: DetailPerson[];
  recommendations: DetailRecommendation[];
}

export interface AniListRichDetail {
  description: string;
  episodeCount: number | null;
  status: string | null;
  nextAiringEpisode: { episode: number; airingAt: string } | null;
  genres: string[];
  averageScore: number | null;
  voteAverage: number | null;
  trailerYoutubeId: string | null;
  studios: string[];
  staff: DetailStaff[];
  directors: DetailPerson[];
  characters: DetailCharacter[];
  relations: DetailRelation[];
  recommendations: DetailRecommendation[];
  externalStreamingLinks: AniListStreamingLink[];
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
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function nonNegativeInteger(value: unknown): number | null {
  const parsed = numberValue(value);
  return parsed !== null && Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function tmdbImage(path: unknown, width: "w185" | "w500"): string | null {
  const value = text(path);
  return value ? `https://image.tmdb.org/t/p/${width}${value}` : null;
}

function tmdbPerson(
  value: Record<string, unknown>,
  role: "cast" | "crew",
): DetailPerson | null {
  const name = text(value.name);
  if (!name) return null;
  return {
    personId: null,
    name,
    role,
    characterOrJob: text(role === "cast" ? value.character : value.job),
    profileUrl: tmdbImage(value.profile_path, "w185"),
  };
}

function tmdbRecommendations(value: unknown): DetailRecommendation[] {
  return list(record(value).results).flatMap((entry) => {
    const id = numberValue(entry.id);
    if (id === null || !Number.isInteger(id) || id <= 0) return [];
    const mediaType: DetailMediaKind = entry.media_type === "movie" ? "movie" : "tv";
    const title = text(mediaType === "movie" ? entry.title : entry.name);
    if (!title) return [];
    const releaseDate = text(
      mediaType === "movie" ? entry.release_date : entry.first_air_date,
    );
    const year = releaseDate ? Number(releaseDate.slice(0, 4)) : null;
    return [{
      id: `tmdb:${mediaType}:${id}`,
      title,
      posterUrl: tmdbImage(entry.poster_path, "w500"),
      mediaType,
      year: year !== null && Number.isInteger(year) ? year : null,
      source: "tmdb" as const,
    }];
  }).slice(0, 12);
}

function tmdbTrailer(value: unknown): string | null {
  const results = list(record(value).results);
  const selected =
    results.find((video) =>
      video.site === "YouTube" && video.type === "Trailer" && video.official === true
    ) ?? results.find((video) =>
      video.site === "YouTube" && (video.type === "Trailer" || video.type === "Teaser")
    );
  return text(selected?.key);
}

/** Normalize one appended TMDB detail response into stable rich metadata. */
export function normalizeTmdbDetail(
  value: unknown,
  kind: "movie" | "tv",
): TmdbRichDetail {
  const body = record(value);
  const credits = record(body.credits);
  const cast = list(credits.cast).slice(0, 12).flatMap((entry) => {
    const person = tmdbPerson(entry, "cast");
    return person ? [person] : [];
  });
  const directors = list(credits.crew).flatMap((entry) => {
    const job = text(entry.job);
    if (job !== "Director" && job !== "Creator") return [];
    const person = tmdbPerson(entry, "crew");
    return person ? [person] : [];
  }).slice(0, 8);
  const runtimes = list(body.episode_run_time);
  const runtime = numberValue(body.runtime) ?? numberValue(runtimes[0]);

  return {
    genres: list(body.genres).flatMap((genre) => {
      const name = text(genre.name);
      return name ? [name] : [];
    }),
    runtimeMinutes: runtime !== null && runtime > 0 ? runtime : null,
    episodeCount: kind === "tv" ? nonNegativeInteger(body.number_of_episodes) : null,
    seasonCount: kind === "tv" ? nonNegativeInteger(body.number_of_seasons) : null,
    voteAverage: numberValue(body.vote_average),
    trailerYoutubeId: tmdbTrailer(body.videos),
    cast,
    directors,
    credits: [...cast, ...directors],
    recommendations: tmdbRecommendations(body.recommendations),
  };
}

function personName(value: unknown): string | null {
  const name = record(value);
  return text(name.full) ?? text(name.native) ?? text(name.alternative);
}

function imageUrl(value: unknown): string | null {
  const image = record(value);
  return text(image.large) ?? text(image.medium);
}

function animeRecommendations(value: unknown): DetailRecommendation[] {
  return list(record(value).nodes).flatMap((entry) => {
    const media = record(entry.mediaRecommendation);
    if (text(media.type) !== "ANIME") return [];
    const id = numberValue(media.id);
    if (id === null || !Number.isInteger(id) || id <= 0) return [];
    const title = text(record(media.title).english) ??
      text(record(media.title).romaji) ?? text(record(media.title).native);
    if (!title) return [];
    const yearValue = numberValue(record(media.startDate).year);
    return [{
      id: `anilist:anime:${id}`,
      title,
      posterUrl: text(record(media.coverImage).extraLarge) ??
        text(record(media.coverImage).large),
      mediaType: "anime" as const,
      year: yearValue !== null && Number.isInteger(yearValue) ? yearValue : null,
      source: "anilist" as const,
    }];
  }).slice(0, 10);
}

function animeRelations(value: unknown): DetailRelation[] {
  return list(record(value).edges).flatMap((entry) => {
    const node = record(entry.node);
    const id = numberValue(node.id);
    const title = text(record(node.title).english) ??
      text(record(node.title).romaji) ?? text(record(node.title).native);
    if (id === null || !Number.isInteger(id) || id <= 0 || !title) return [];
    const yearValue = numberValue(record(node.startDate).year);
    return [{
      id: `anilist:anime:${id}`,
      title,
      posterUrl: text(record(node.coverImage).extraLarge) ??
        text(record(node.coverImage).large),
      mediaType: "anime",
      year: yearValue !== null && Number.isInteger(yearValue) ? yearValue : null,
      relationType: text(entry.relationType) ?? "OTHER",
    }];
  });
}

function animeStudios(value: unknown): string[] {
  const studios = record(value);
  const mainEdges = list(studios.edges).filter((edge) => edge.isMain === true);
  const names = mainEdges.flatMap((edge) => {
    const name = text(record(edge.node).name);
    return name ? [name] : [];
  });
  if (names.length > 0) return [...new Set(names)];
  return list(studios.nodes).flatMap((studio) => {
    const name = text(studio.name);
    return name ? [name] : [];
  });
}

function animeStaff(value: unknown): DetailStaff[] {
  return list(record(value).edges).flatMap((entry) => {
    const node = record(entry.node);
    const name = personName(node.name);
    const role = text(entry.role);
    if (!name || !role) return [];
    return [{
      name,
      role,
      imageUrl: imageUrl(node.image),
    }];
  }).slice(0, 20);
}

function animeCharacters(value: unknown): DetailCharacter[] {
  const edges = list(record(value).edges);
  const main = edges.filter((entry) => text(entry.role) === "Main");
  const selected = (main.length > 0 ? main : edges).slice(0, 8);
  return selected.flatMap((entry) => {
    const node = record(entry.node);
    const name = personName(node.name);
    if (!name) return [];
    const voiceActors = list(entry.voiceActors).flatMap((actor) => {
      const actorName = personName(actor.name);
      return actorName
        ? [{
          name: actorName,
          imageUrl: imageUrl(actor.image),
        }]
        : [];
    }).slice(0, 3);
    return [{
      name,
      imageUrl: imageUrl(node.image),
      voiceActors,
    }];
  });
}

function animeNextEpisode(value: unknown): {
  episode: number;
  airingAt: string;
} | null {
  const next = record(value);
  const episode = numberValue(next.episode);
  const airingAt = numberValue(next.airingAt);
  if (
    episode === null || !Number.isInteger(episode) || episode <= 0 ||
    airingAt === null || !Number.isFinite(airingAt) || airingAt <= 0
  ) return null;
  try {
    return {
      episode,
      airingAt: new Date(airingAt * 1_000).toISOString(),
    };
  } catch {
    return null;
  }
}

/** Normalize one enriched AniList media response into stable rich metadata. */
export function normalizeAniListDetail(value: unknown): AniListRichDetail {
  const media = record(value);
  const averageScore = numberValue(media.averageScore);
  const staff = animeStaff(media.staff);
  const directors = staff.flatMap((entry) => {
    if (!entry.role.toLowerCase().includes("director")) return [];
    return [{
      personId: null,
      name: entry.name,
      role: "crew" as const,
      characterOrJob: entry.role,
      profileUrl: entry.imageUrl,
    }];
  }).slice(0, 10);
  const trailer = record(media.trailer);
  const trailerId = text(trailer.site) === "YouTube" ? text(trailer.id) : null;

  return {
    description: stripAniListHtml(text(media.description)),
    episodeCount: nonNegativeInteger(media.episodes),
    status: text(media.status),
    nextAiringEpisode: animeNextEpisode(media.nextAiringEpisode),
    genres: Array.isArray(media.genres)
      ? media.genres.flatMap((genre) => {
        const name = text(genre);
        return name ? [name] : [];
      })
      : [],
    averageScore,
    voteAverage: averageScore === null ? null : averageScore / 10,
    trailerYoutubeId: trailerId,
    studios: animeStudios(media.studios),
    staff,
    directors,
    characters: animeCharacters(media.characters),
    relations: animeRelations(media.relations),
    recommendations: animeRecommendations(media.recommendations),
    externalStreamingLinks: filterAniListStreamingLinks(media.externalLinks),
  };
}
