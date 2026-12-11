import { normalizeAniListDetail, normalizeTmdbDetail } from "./media-detail.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`,
    );
  }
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
          coverImage: { extraLarge: "https://example.test/prequel.jpg", large: null },
          startDate: { year: 2025, month: 1, day: 1 },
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
  assertEquals(detail.recommendations[0]?.id, "anilist:anime:43");
  assertEquals(detail.externalStreamingLinks[0]?.notes, "Official");
});
