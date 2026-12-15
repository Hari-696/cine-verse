import {
  normalizeAniListDetail,
  normalizeAniListSeasons,
  normalizeTmdbDetail,
  normalizeTmdbSeasons,
  totalSeasonEpisodes,
} from "./media-detail.ts";
import { isJapaneseAnimation } from "./normalize.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`,
    );
  }
}

function assert(condition: unknown, message = "Expected condition to be true"): void {
  if (!condition) throw new Error(message);
}

Deno.test("TMDB detail normalization extracts cast, creators, trailer, and recommendations", () => {
  const detail = normalizeTmdbDetail({
    title: "Example Movie",
    overview: "A movie synopsis.",
    release_date: "2026-02-03",
    runtime: 118,
    vote_average: 8.4,
    genres: [{ id: 1, name: "Drama" }, { id: 2, name: "Mystery" }],
    credits: {
      cast: [{
        id: 10,
        name: "Actor One",
        character: "Lead",
        profile_path: "/actor.jpg",
      }],
      crew: [{
        id: 20,
        name: "Director One",
        job: "Director",
        profile_path: "/director.jpg",
      }],
    },
    videos: {
      results: [{
        key: "teaser-key",
        site: "YouTube",
        type: "Teaser",
        official: true,
      }, {
        key: "official-key",
        site: "YouTube",
        type: "Trailer",
        official: true,
      }],
    },
    recommendations: {
      results: [{
        id: 30,
        media_type: "movie",
        title: "Similar Movie",
        release_date: "2025-01-01",
        poster_path: "/similar.jpg",
      }],
    },
    "watch/providers": {
      results: {
        IN: {
          flatrate: [{
            provider_id: 8,
            provider_name: "Netflix",
            logo_path: "/netflix.jpg",
          }],
        },
      },
    },
  }, "movie");

  assertEquals(detail.runtimeMinutes, 118);
  assertEquals(detail.episodeCount, null);
  assertEquals(detail.seasonCount, null);
  assertEquals(detail.genres, ["Drama", "Mystery"]);
  assertEquals(detail.cast[0]?.name, "Actor One");
  assertEquals(detail.cast[0]?.characterOrJob, "Lead");
  assertEquals(detail.directors[0]?.name, "Director One");
  assertEquals(detail.trailerYoutubeId, "official-key");
  assertEquals(detail.recommendations[0]?.id, "tmdb:movie:30");
  assertEquals(detail.recommendations[0]?.year, 2025);
});

Deno.test("TMDB season normalization orders main seasons and excludes specials", () => {
  const seasons = normalizeTmdbSeasons([
    {
      season_number: 2,
      name: "Season 2",
      episode_count: 12,
      air_date: "2017-04-01",
      poster_path: "/season-2.jpg",
    },
    {
      season_number: 0,
      name: "Specials",
      episode_count: 4,
      air_date: "2011-01-01",
      poster_path: "/specials.jpg",
    },
    {
      season_number: 1,
      name: "Season 1",
      episode_count: 25,
      air_date: "2013-04-07",
      poster_path: "/season-1.jpg",
    },
  ]);

  assertEquals(seasons.map((season) => season.seasonNumber), [1, 2]);
  assertEquals(seasons[0]?.name, "Season 1");
  assertEquals(seasons[0]?.episodeCount, 25);
  assertEquals(seasons[0]?.airYear, 2013);
  assertEquals(
    seasons[0]?.posterUrl,
    "https://image.tmdb.org/t/p/w500/season-1.jpg",
  );
  assertEquals(totalSeasonEpisodes(seasons), 37);
});

Deno.test("TMDB detail normalization aggregates episode counts across main seasons", () => {
  const detail = normalizeTmdbDetail({
    number_of_episodes: 89,
    number_of_seasons: 4,
    seasons: [
      { season_number: 0, name: "Specials", episode_count: 3 },
      { season_number: 1, name: "Season 1", episode_count: 25 },
      { season_number: 2, name: "Season 2", episode_count: 12 },
      { season_number: 3, name: "Season 3", episode_count: 22 },
      { season_number: 4, name: "Season 4", episode_count: 30 },
    ],
  }, "tv");

  assertEquals(detail.seasonCount, 4);
  assertEquals(detail.totalEpisodes, 89);
  assertEquals(detail.seasons.length, 4);
});

Deno.test("AniList season normalization follows the ordered SEQUEL chain", () => {
  const seasons = normalizeAniListSeasons({
    id: 100,
    title: { english: "Season 1", romaji: "Season 1" },
    episodes: 25,
    seasonYear: 2013,
    coverImage: { extraLarge: "https://example.test/season-1.jpg" },
    relations: {
      edges: [{
        relationType: "SEQUEL",
        node: {
          id: 102,
          title: { english: "Season 3", romaji: "Season 3" },
          episodes: 22,
          seasonYear: 2018,
          coverImage: { extraLarge: "https://example.test/season-3.jpg" },
        },
      }, {
        relationType: "SEQUEL",
        node: {
          id: 101,
          title: { english: "Season 2", romaji: "Season 2" },
          episodes: 12,
          seasonYear: 2017,
          coverImage: { extraLarge: "https://example.test/season-2.jpg" },
          relations: {
            edges: [{
              relationType: "SEQUEL",
              node: {
                id: 102,
                title: { english: "Season 3", romaji: "Season 3" },
                episodes: 22,
                seasonYear: 2018,
                coverImage: { extraLarge: "https://example.test/season-3.jpg" },
              },
            }],
          },
        },
      }, {
        relationType: "SIDE_STORY",
        node: {
          id: 200,
          title: { english: "OVA", romaji: "OVA" },
          episodes: 3,
          seasonYear: 2013,
        },
      }],
    },
  });

  assertEquals(seasons.map((season) => season.name), [
    "Season 1",
    "Season 2",
    "Season 3",
  ]);
  assertEquals(seasons.map((season) => season.seasonNumber), [1, 2, 3]);
  assertEquals(seasons.map((season) => season.airYear), [2013, 2017, 2018]);
  assertEquals(totalSeasonEpisodes(seasons), 59);
});

Deno.test("AniList season normalization uses the media ID as an equal-year tie-breaker", () => {
  const seasons = normalizeAniListSeasons({
    id: 100,
    title: { english: "Current Season", romaji: "Current Season" },
    episodes: 12,
    seasonYear: 2019,
    relations: {
      edges: [{
        relationType: "SEQUEL",
        node: {
          id: 202,
          title: { english: "Later ID", romaji: "Later ID" },
          episodes: 12,
          seasonYear: 2020,
        },
      }, {
        relationType: "SEQUEL",
        node: {
          id: 101,
          title: { english: "Earlier ID", romaji: "Earlier ID" },
          episodes: 12,
          seasonYear: 2020,
        },
      }],
    },
  });

  assertEquals(seasons.map((season) => season.name), [
    "Current Season",
    "Earlier ID",
    "Later ID",
  ]);
  assertEquals(seasons.map((season) => season.seasonNumber), [1, 2, 3]);
});

Deno.test("AniList detail normalization sanitizes metadata and keeps rich anime sections", () => {
  const detail = normalizeAniListDetail({
    id: 42,
    type: "ANIME",
    title: { english: "Example Anime", romaji: "Example Anime" },
    description: "<p>A story & its <strong>world</strong>.</p>",
    status: "RELEASING",
    episodes: 24,
    duration: 24,
    averageScore: 82,
    genres: ["Action", "Fantasy"],
    trailer: { id: "anime-trailer", site: "YouTube" },
    nextAiringEpisode: { episode: 7, airingAt: 1_800_000_000 },
    studios: {
      edges: [{
        isMain: true,
        node: { id: 1, name: "Main Studio", isAnimationStudio: true },
      }, {
        isMain: false,
        node: { id: 2, name: "Assistant Studio", isAnimationStudio: true },
      }],
      nodes: [],
    },
    staff: {
      edges: [{
        role: "Director",
        node: {
          name: { full: "Director One", native: null, alternative: null },
          image: { large: "https://example.test/director.jpg", medium: null },
        },
      }, {
        role: "Producer",
        node: {
          name: { full: "Producer One", native: null, alternative: null },
          image: { large: null, medium: null },
        },
      }],
    },
    characters: {
      edges: [{
        role: "Main",
        node: {
          name: { full: "Hero", native: null, alternative: null },
          image: { large: "https://example.test/hero.jpg", medium: null },
        },
        voiceActors: [{
          name: { full: "Voice Actor", native: null, alternative: null },
          image: { large: "https://example.test/voice.jpg", medium: null },
        }],
      }],
    },
    relations: {
      edges: [{
        relationType: "PREQUEL",
        node: {
          id: 41,
          type: "ANIME",
          format: "TV",
          title: { english: "Example Prequel", romaji: null, native: null },
          episodes: 10,
          season: "WINTER",
          seasonYear: 2025,
          coverImage: { extraLarge: "https://example.test/prequel.jpg", large: null },
          startDate: { year: 2025, month: 1, day: 1 },
          relations: { edges: [] },
        },
      }],
    },
    recommendations: {
      nodes: [{
        rating: 90,
        mediaRecommendation: {
          id: 43,
          type: "ANIME",
          format: "TV",
          title: { english: "Recommended Anime", romaji: null, native: null },
          coverImage: { extraLarge: "https://example.test/recommended.jpg", large: null },
          startDate: { year: 2026, month: 1, day: 1 },
        },
      }],
    },
    externalLinks: [{
      site: "Crunchyroll",
      url: "https://www.crunchyroll.com/series/example",
      type: "STREAMING",
      icon: null,
      color: "#f47521",
      language: "Japanese",
      notes: "Official",
    }],
  });

  assertEquals(detail.description, "A story & its world.");
  assertEquals(detail.status, "RELEASING");
  assertEquals(detail.episodeCount, 24);
  assertEquals(detail.averageScore, 82);
  assertEquals(detail.voteAverage, 8.2);
  assertEquals(detail.nextAiringEpisode?.episode, 7);
  assertEquals(detail.studios, ["Main Studio"]);
  assertEquals(detail.directors[0]?.name, "Director One");
  assertEquals(detail.characters[0]?.name, "Hero");
  assertEquals(detail.characters[0]?.voiceActors[0]?.name, "Voice Actor");
  assertEquals(detail.relations[0]?.id, "anilist:anime:41");
  assertEquals(detail.relations[0]?.relationType, "PREQUEL");
  assertEquals(detail.seasons.length, 1);
  assertEquals(detail.seasons[0]?.seasonNumber, 1);
  assertEquals(detail.seasons[0]?.episodeCount, 24);
  assertEquals(detail.totalEpisodes, 24);
  assertEquals(detail.recommendations[0]?.id, "anilist:anime:43");
  assertEquals(detail.externalStreamingLinks[0]?.notes, "Official");
});

Deno.test("normalizeTmdbDetail hydrates full TMDB TV detail", () => {
  const body = {
    id: 123,
    media_type: "tv",
    name: "Bleach",
    original_name: "BLEACH",
    original_language: "ja",
    origin_country: ["JP"],
    status: "Ended",
    overview: "A shonen anime.",
    number_of_episodes: 366,
    number_of_seasons: 16,
    episode_run_time: [24],
    runtime: null,
    vote_average: 8.3,
    genres: [{ id: 16, name: "Animation" }, { id: 10765, name: "Sci-Fi" }],
    production_companies: [
      { id: 10, name: "Studio Pierrot" },
    ],
    networks: [],
    created_by: [],
    seasons: [
      {
        season_number: 1,
        name: "Season 1",
        episode_count: 25,
        air_date: "2004-10-05",
        poster_path: "/s1.jpg",
      },
      {
        season_number: 2,
        name: "Season 2",
        episode_count: 25,
        air_date: "2006-01-03",
        poster_path: "/s2.jpg",
      },
    ],
    videos: { results: [] },
    recommendations: { results: [] },
    credits: { cast: [], crew: [] },
  } as Record<string, unknown>;

  const detail = normalizeTmdbDetail(body, "tv");

  assertEquals(detail.runtimeMinutes, 24);
  assertEquals(detail.episodeCount, 366);
  assertEquals(detail.seasonCount, 16);
  assertEquals(detail.totalEpisodes, 50);
  assertEquals(detail.genres, ["Animation", "Sci-Fi"]);
  assertEquals(detail.seasons.length, 2);
  assertEquals(detail.seasons[0]?.seasonNumber, 1);
  assertEquals(detail.seasons[0]?.episodeCount, 25);
  assertEquals(detail.seasons[1]?.seasonNumber, 2);
});

Deno.test("isJapaneseAnimation classifies Japanese animated TV as Anime", () => {
  const japaneseTv = {
    kind: "tv" as const,
    genres: ["Animation", "Sci-Fi"],
    originCountries: ["JP"],
    originalLanguage: "ja",
  };
  assert(
    isJapaneseAnimation(
      japaneseTv.kind,
      japaneseTv.genres,
      japaneseTv.originCountries,
      japaneseTv.originalLanguage,
    ),
    "Japanese animated TV should classify as Anime",
  );

  // Not Japanese → not Anime even with Animation genre.
  assert(
    !isJapaneseAnimation("tv", ["Animation"], ["US"], "en"),
    "US animated TV should not classify as Anime",
  );

  // Japanese but not Animation → not Anime.
  assert(
    !isJapaneseAnimation("tv", ["Drama"], ["JP"], "ja"),
    "Japanese live-action TV should not classify as Anime",
  );

  // Already anime kind → Anime.
  assert(
    isJapaneseAnimation("anime", [], [], null),
    "Anime kind should always classify as Anime",
  );
});

Deno.test("normalizeTmdbDetail hydrates full TMDB movie detail (tmdb:movie:157336)", () => {
  const body = {
    id: 157336,
    media_type: "movie",
    title: "Interstellar",
    original_title: "Interstellar",
    overview:
      "A team of explorers travel through a wormhole in space in an attempt to ensure humanity's survival.",
    release_date: "2014-11-05",
    runtime: 169,
    vote_average: 8.5,
    vote_count: 10_000,
    status: "Released",
    origin_country: ["US", "GB"],
    original_language: "en",
    genres: [
      { id: 12, name: "Adventure" },
      { id: 878, name: "Science Fiction" },
    ],
    production_companies: [
      { id: 947, name: "Legendary Pictures" },
      { id: 479, name: "Syncopy" },
    ],
    credits: {
      cast: [{
        id: 1,
        name: "Matthew McConaughey",
        character: "Cooper",
        profile_path: "/actor.jpg",
      }],
      crew: [{
        id: 2,
        name: "Christopher Nolan",
        job: "Director",
        profile_path: "/director.jpg",
      }],
    },
    videos: {
      results: [{
        key: "interstellar-trailer",
        site: "YouTube",
        type: "Trailer",
        official: true,
      }],
    },
    recommendations: {
      results: [{
        id: 155,
        media_type: "movie",
        title: "The Dark Knight",
        release_date: "2008-07-18",
        poster_path: "/dark-knight.jpg",
      }],
    },
    "watch/providers": {
      results: {
        US: {
          flatrate: [{
            provider_id: 8,
            provider_name: "Netflix",
            logo_path: "/netflix.jpg",
          }],
        },
      },
    },
  } as Record<string, unknown>;

  const detail = normalizeTmdbDetail(body, "movie");

  assertEquals(detail.runtimeMinutes, 169);
  assertEquals(detail.episodeCount, null);
  assertEquals(detail.seasonCount, null);
  assertEquals(detail.totalEpisodes, null);
  assertEquals(detail.genres, ["Adventure", "Science Fiction"]);
  assertEquals(detail.cast.length, 1);
  assertEquals(detail.cast[0]?.name, "Matthew McConaughey");
  assertEquals(detail.cast[0]?.characterOrJob, "Cooper");
  assertEquals(detail.directors.length, 1);
  assertEquals(detail.directors[0]?.name, "Christopher Nolan");
  assertEquals(detail.trailerYoutubeId, "interstellar-trailer");
  assertEquals(detail.recommendations.length, 1);
  assertEquals(detail.recommendations[0]?.id, "tmdb:movie:155");
  assertEquals(detail.recommendations[0]?.title, "The Dark Knight");
  assertEquals(detail.recommendations[0]?.year, 2008);
  assertEquals(detail.voteAverage, 8.5);
});

Deno.test("normalizeTmdbDetail hydrates full TMDB TV detail (tmdb:tv:1396)", () => {
  const body = {
    id: 1396,
    media_type: "tv",
    name: "Breaking Bad",
    original_name: "Breaking Bad",
    overview:
      "A chemistry teacher diagnosed with inoperable lung cancer turns to manufacturing and selling methamphetamine with a former student.",
    first_air_date: "2008-01-20",
    last_air_date: "2013-09-29",
    number_of_episodes: 62,
    number_of_seasons: 5,
    episode_run_time: [45, 47],
    runtime: null,
    vote_average: 8.7,
    vote_count: 5_000,
    status: "Ended",
    origin_country: ["US"],
    original_language: "en",
    genres: [
      { id: 18, name: "Drama" },
      { id: 80, name: "Crime" },
      { id: 9648, name: "Mystery" },
    ],
    production_companies: [
      { id: 2739, name: "High Bridge Productions" },
      { id: 293, name: "Sony Pictures Television" },
    ],
    networks: [{ id: 213, name: "AMC" }],
    created_by: [{ id: 1, name: "Vince Gilligan" }],
    seasons: [
      {
        season_number: 1,
        name: "Season 1",
        episode_count: 7,
        air_date: "2008-01-20",
        poster_path: "/s1.jpg",
      },
      {
        season_number: 2,
        name: "Season 2",
        episode_count: 13,
        air_date: "2009-03-08",
        poster_path: "/s2.jpg",
      },
      {
        season_number: 3,
        name: "Season 3",
        episode_count: 13,
        air_date: "2010-03-21",
        poster_path: "/s3.jpg",
      },
      {
        season_number: 4,
        name: "Season 4",
        episode_count: 13,
        air_date: "2011-07-17",
        poster_path: "/s4.jpg",
      },
      {
        season_number: 5,
        name: "Season 5",
        episode_count: 16,
        air_date: "2012-07-15",
        poster_path: "/s5.jpg",
      },
    ],
    videos: { results: [] },
    recommendations: { results: [] },
    credits: { cast: [], crew: [] },
  } as Record<string, unknown>;

  const detail = normalizeTmdbDetail(body, "tv");

  assertEquals(detail.runtimeMinutes, 45);
  assertEquals(detail.episodeCount, 62);
  assertEquals(detail.seasonCount, 5);
  assertEquals(detail.totalEpisodes, 62);
  assertEquals(detail.genres, ["Drama", "Crime", "Mystery"]);
  assertEquals(detail.voteAverage, 8.7);
  assertEquals(detail.seasons.length, 5);
  assertEquals(detail.seasons.map((season) => season.seasonNumber), [1, 2, 3, 4, 5]);
  assertEquals(detail.seasons.map((season) => season.episodeCount), [7, 13, 13, 13, 16]);
  assertEquals(detail.seasons[0]?.seasonNumber, 1);
  assertEquals(detail.seasons[0]?.episodeCount, 7);
  assertEquals(detail.seasons[4]?.seasonNumber, 5);
  assertEquals(detail.seasons[4]?.episodeCount, 16);
  assertEquals(detail.seasons[0]?.airYear, 2008);
  assertEquals(detail.seasons[4]?.airYear, 2012);
});
