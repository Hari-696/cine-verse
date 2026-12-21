import assert from "node:assert/strict";
import test from "node:test";
import {
  ContractValidationError,
  DEFAULT_DECAY_DAYS,
  MAX_DECAY_DAYS,
  MIN_DECAY_DAYS,
  RANKS,
  RANK_DEFINITIONS,
  RANK_LABELS,
  defaultDecayDaysFor,
  isDecayRank,
  isRank,
  isValidDecayDays,
  parseDecayDays,
  parseEpisodeProgress,
  parseExternalStreamingLinks,
  parseMediaDetail,
  parseMediaGlobeResponse,
  parseMediaSearchResponse,
  parseProfile,
  parseRank,
  parseRankSetting,
  parseWatchProvider,
  parseWatchlistItem,
  rankAfterPriorityDrop,
} from "../dist/index.js";

const media = {
  id: "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d",
  kind: "tv",
  title: "Example Series",
  originalTitle: null,
  overview: "A synopsis",
  posterUrl: null,
  backdropUrl: null,
  releaseDate: "2024-01-31",
  year: 2024,
  source: "tmdb",
  matchedSeason: null,
};

function watchlist(overrides = {}) {
  return {
    id: "bb77c255-e1bf-45f5-a38e-b52797e58d2a",
    mediaId: media.id,
    rank: 1,
    status: "active",
    watchStatus: "planning",
    isFavorite: false,
    userScore: null,
    startDate: null,
    endDate: null,
    rewatches: 0,
    notes: null,
    seasonProgress: {},
    rankEnteredAt: "2026-01-01T00:00:00.000Z",
    decayDays: 14,
    decayDueAt: "2026-01-15T00:00:00.000Z",
    watchedEpisodes: 0,
    totalEpisodes: 24,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    media,
    ...overrides,
  };
}

test("rank contracts preserve Rank 1 highest and Rank 5 floor semantics", () => {
  assert.deepEqual(RANKS, [1, 2, 3, 4, 5]);
  assert.deepEqual(DEFAULT_DECAY_DAYS, { 1: 14, 2: 30, 3: 60, 4: 90 });
  assert.equal(RANK_LABELS[1], "Must-Watch Now");
  assert.equal(defaultDecayDaysFor(5), null);
  assert.equal(RANK_DEFINITIONS[4]?.isBacklogFloor, true);
  assert.deepEqual([1, 2, 3, 4, 5].map((rank) => rankAfterPriorityDrop(parseRank(rank))), [2, 3, 4, 5, 5]);
});

test("rank and decay guards reject out-of-range and non-integer values", () => {
  for (const rank of RANKS) assert.equal(isRank(rank), true);
  for (const rank of [0, 6, 1.5, "1", null]) assert.equal(isRank(rank), false);
  assert.equal(isDecayRank(4), true);
  assert.equal(isDecayRank(5), false);
  assert.equal(MIN_DECAY_DAYS, 1);
  assert.equal(MAX_DECAY_DAYS, 365);
  assert.equal(isValidDecayDays(1), true);
  assert.equal(isValidDecayDays(365), true);
  for (const days of [0, 366, 2.5, Number.NaN, "30"]) assert.equal(isValidDecayDays(days), false);
  assert.throws(() => parseDecayDays(0), ContractValidationError);
});

test("search response runtime validation preserves canonical cards and partial source status", () => {
  const result = parseMediaSearchResponse({
    items: [{ ...media, matchedSeason: "Season Two" }],
    page: 2,
    hasMore: true,
    sources: { tmdb: true, anilist: false },
    warnings: ["AniList unavailable"],
  });
  assert.equal(result.items[0]?.matchedSeason, "Season Two");
  assert.equal(result.sources.anilist, false);
  assert.throws(() => parseMediaSearchResponse({ items: [], page: 0, hasMore: false, sources: { tmdb: true, anilist: true }, warnings: [] }));
  assert.throws(() => parseMediaSearchResponse({ items: [{ ...media, releaseDate: "01/31/2024" }], page: 1, hasMore: false, sources: { tmdb: true, anilist: true }, warnings: [] }));
});

test("globe response validation requires the uncapped totalCount beside capped dots", () => {
  const dot = {
    id: "tmdb:movie:42",
    title: "Example Film",
    category: "movie",
    posterUrl: "https://image.tmdb.org/t/p/w185/poster.jpg",
    countryCode: "US",
    lat: 37.1,
    lng: -95.7,
    rating: 8.2,
    year: 2010,
  };
  // totalCount may exceed dots.length: dots stay capped for WebGL performance
  // while totalCount reports the true uncapped count of matching titles.
  const result = parseMediaGlobeResponse({ dots: [dot], totalCount: 1234, category: "all" });
  assert.equal(result.totalCount, 1234);
  assert.equal(result.dots[0]?.countryCode, "US");
  assert.equal(result.dots[0]?.rating, 8.2);
  assert.equal(result.category, "all");

  const anime = parseMediaGlobeResponse({ dots: [], totalCount: 0, category: "anime" });
  assert.equal(anime.totalCount, 0);
  assert.deepEqual(anime.dots, []);

  assert.throws(() => parseMediaGlobeResponse({ dots: [], category: "all" }), /totalCount/);
  assert.throws(() => parseMediaGlobeResponse({ dots: [], totalCount: -1, category: "all" }), /zero or greater/);
  assert.throws(() => parseMediaGlobeResponse({ dots: [], totalCount: 1.5, category: "all" }), /an integer/);
  assert.throws(() => parseMediaGlobeResponse({ dots: [], totalCount: "12", category: "all" }), /a finite number or null/);
  assert.throws(() => parseMediaGlobeResponse({ dots: [], totalCount: 3, category: "books" }), /all, movie, tv, or anime/);
  assert.throws(() => parseMediaGlobeResponse({ dots: { not: "an array" }, totalCount: 3, category: "all" }), /an array/);
  assert.throws(
    () => parseMediaGlobeResponse({ dots: [{ ...dot, lat: "37.1" }], totalCount: 1, category: "movie" }),
    /a finite number/,
  );
  assert.throws(
    () => parseMediaGlobeResponse({ dots: [{ ...dot, category: "film" }], totalCount: 1, category: "movie" }),
    /movie, tv, or anime/,
  );
});

test("Rank 5 DTOs require both decay fields to be null", () => {
  const backlog = parseWatchlistItem(watchlist({ rank: 5, decayDays: null, decayDueAt: null }));
  assert.equal(backlog.rank, 5);
  assert.throws(() => parseWatchlistItem(watchlist({ rank: 5, decayDays: 14, decayDueAt: null })), /NULL decay fields/);
  assert.throws(() => parseWatchlistItem(watchlist({ rank: 5, decayDays: null, decayDueAt: "2026-02-01T00:00:00Z" })), /NULL decay fields/);
});

test("watched Ranks 1-4 may pause their deadline but retain their decay interval", () => {
  const watched = parseWatchlistItem(watchlist({ status: "watched", decayDueAt: null }));
  assert.equal(watched.status, "watched");
  assert.equal(watched.decayDays, 14);
  assert.throws(() => parseWatchlistItem(watchlist({ decayDays: 400 })), /1 to 365/);
});

test("rich watchlist metadata validates lifecycle values and score precision", () => {
  const rich = parseWatchlistItem(watchlist({
    watchStatus: "watching",
    isFavorite: true,
    userScore: 8.5,
    startDate: "2026-01-01",
    endDate: "2026-02-01",
    rewatches: 2,
    notes: "Strong finale.",
    seasonProgress: { "1": 8, "2": 3 },
  }));
  assert.equal(rich.watchStatus, "watching");
  assert.equal(rich.userScore, 8.5);
  assert.deepEqual(rich.seasonProgress, { "1": 8, "2": 3 });
  assert.throws(() => parseWatchlistItem(watchlist({ watchStatus: "unknown" })), /supported watch status/);
  assert.throws(() => parseWatchlistItem(watchlist({ userScore: 8.55 })), /one decimal place/);
  assert.throws(() => parseWatchlistItem(watchlist({ userScore: 11 })), /0 to 10/);
  assert.throws(() => parseWatchlistItem(watchlist({ startDate: "2026-02-30" })), /valid YYYY-MM-DD/);
  assert.throws(() => parseWatchlistItem(watchlist({ rewatches: -1 })), /zero or greater/);
  assert.throws(() => parseWatchlistItem(watchlist({ seasonProgress: { season: 1 } })), /canonical season number/);
  assert.throws(() => parseWatchlistItem(watchlist({ seasonProgress: { "1": -1 } })), /zero or greater/);
  assert.throws(() => parseWatchlistItem(watchlist({ seasonProgress: { "1": 1.5 } })), /an integer/);
  assert.throws(
    () => parseWatchlistItem(watchlist({ startDate: "2026-03-01", endDate: "2026-02-01" })),
    /end date on or after/,
  );
});

test("episode progress requires non-negative counts within the known total", () => {
  const progress = parseWatchlistItem(watchlist({ watchedEpisodes: 4, totalEpisodes: 24 }));
  assert.equal(progress.watchedEpisodes, 4);
  assert.equal(progress.totalEpisodes, 24);
  assert.throws(() => parseWatchlistItem(watchlist({ watchedEpisodes: -1 })), /zero or greater/);
  assert.throws(() => parseWatchlistItem(watchlist({ totalEpisodes: -1 })), /zero or greater/);
  assert.throws(
    () => parseWatchlistItem(watchlist({ watchedEpisodes: 25, totalEpisodes: 24 })),
    /not greater than total episodes/,
  );
});

test("episode progress RPC results validate counts and completion", () => {
  const completed = parseEpisodeProgress({
    id: "bb77c255-e1bf-45f5-a38e-b52797e58d2a",
    mediaId: media.id,
    watchedEpisodes: 24,
    totalEpisodes: 24,
    status: "watched",
  });
  assert.equal(completed.completed, true);
  assert.throws(() => parseEpisodeProgress({
    id: completed.id,
    mediaId: media.id,
    watchedEpisodes: 25,
    totalEpisodes: 24,
    status: "active",
  }), /not greater than total episodes/);
});

test("rank settings accept only Ranks 1-4", () => {
  assert.deepEqual(parseRankSetting({ rank: 4, decayDays: 90 }), { rank: 4, decayDays: 90 });
  assert.throws(() => parseRankSetting({ rank: 5, decayDays: 90 }), /1 to 4/);
});

test("watch providers validate normalized identifiers, offer types, and optional links", () => {
  const provider = parseWatchProvider({
    id: 8,
    name: "Netflix",
    logoUrl: "https://image.tmdb.org/t/p/w500/netflix.jpg",
    offerType: "flatrate",
    watchUrl: "https://www.themoviedb.org/movie/42/watch",
  });
  assert.equal(provider.offerType, "flatrate");
  assert.equal(provider.watchUrl, "https://www.themoviedb.org/movie/42/watch");
  assert.throws(() => parseWatchProvider({ ...provider, offerType: "unknown" }));
  assert.throws(() => parseWatchProvider({ ...provider, id: 0 }));
});

test("rich media detail validation preserves cast, staff, relations, and recommendations", () => {
  const detail = parseMediaDetail({
    ...media,
    genres: ["Drama"],
    runtimeMinutes: 48,
    episodeCount: 24,
    totalEpisodes: 37,
    seasonCount: 2,
    seasons: [
      {
        seasonNumber: 1,
        name: "Season 1",
        episodeCount: 25,
        airYear: 2013,
        posterUrl: "https://image.tmdb.org/t/p/w500/season-1.jpg",
      },
      {
        seasonNumber: 2,
        name: "Season 2",
        episodeCount: 12,
        airYear: 2017,
        posterUrl: "https://image.tmdb.org/t/p/w500/season-2.jpg",
      },
    ],
    voteAverage: 8.5,
    averageScore: 85,
    status: "RELEASING",
    nextAiringEpisode: { episode: 7, airingAt: "2026-12-18T00:00:00.000Z" },
    trailerYoutubeId: "trailer-key",
    studios: ["Main Studio"],
    cast: [{ personId: null, name: "Actor", role: "cast", characterOrJob: "Lead", profileUrl: null }],
    directors: [{ personId: null, name: "Director", role: "crew", characterOrJob: "Director", profileUrl: null }],
    credits: [{ personId: null, name: "Actor", role: "cast", characterOrJob: "Lead", profileUrl: null }],
    animeStaff: [{ name: "Director", role: "Director", imageUrl: null }],
    animeCharacters: [{ name: "Hero", imageUrl: null, voiceActors: [{ name: "Voice Actor", imageUrl: null }] }],
    relations: [{ id: "anilist:anime:2", title: "Prequel", posterUrl: null, mediaType: "anime", year: 2025, relationType: "PREQUEL" }],
    recommendations: [{ id: "tmdb:movie:9", title: "Recommendation", posterUrl: null, mediaType: "movie", year: 2026, source: "tmdb" }],
    watchProviderCountry: "IN",
    watchProviders: [],
    externalStreamingLinks: [],
    tmdbId: null,
    tmdbMediaKind: null,
    anilistId: 42,
  });

  assert.equal(detail.animeCharacters[0]?.voiceActors[0]?.name, "Voice Actor");
  assert.equal(detail.relations[0]?.relationType, "PREQUEL");
  assert.equal(detail.recommendations[0]?.id, "tmdb:movie:9");
  assert.equal(detail.nextAiringEpisode?.episode, 7);
  assert.equal(detail.totalEpisodes, 37);
  assert.deepEqual(detail.seasons.map((season) => season.seasonNumber), [1, 2]);
  assert.equal(detail.seasons[0]?.episodeCount, 25);
  assert.throws(() => parseMediaDetail({ ...detail, voteAverage: 11 }), /0 to 10/);
  assert.throws(
    () => parseMediaDetail({
      ...detail,
      seasons: [{ ...detail.seasons[0], seasonNumber: -1 }],
    }),
    /positive integer/,
  );
  assert.throws(
    () => parseMediaDetail({
      ...detail,
      seasons: [{ ...detail.seasons[0], seasonNumber: 0 }],
    }),
    /positive integer/,
  );
  assert.throws(
    () => parseMediaDetail({
      ...detail,
      seasons: [{ ...detail.seasons[0], episodeCount: 1.5 }],
    }),
    /an integer/,
  );
});

test("external streaming links require safe URLs and the STREAMING type", () => {
  const links = parseExternalStreamingLinks([{
    site: "Netflix",
    url: "https://www.netflix.com/title/80057281",
    type: "STREAMING",
    icon: null,
    color: "#e50914",
    language: "Japanese",
    notes: "Official",
  }]);
  assert.equal(links[0]?.site, "Netflix");
  assert.equal(links[0]?.type, "STREAMING");
  assert.equal(links[0]?.color, "#e50914");
  assert.equal(links[0]?.notes, "Official");
  assert.throws(() => parseExternalStreamingLinks([{
    site: "Unsafe",
    url: "javascript:alert(1)",
    type: "STREAMING",
    icon: null,
    language: null,
  }]), /HTTP\(S\) URL/);
  assert.throws(() => parseExternalStreamingLinks([{
    site: "Social",
    url: "https://example.test/social",
    type: "SOCIAL",
    icon: null,
    language: null,
  }]), /STREAMING/);
});

test("profiles require uppercase ISO country codes or a nullable onboarding country", () => {
  assert.equal(parseProfile({ id: media.id, displayName: "A", country: null, onboardingCompletedAt: null }).country, null);
  assert.equal(parseProfile({ id: media.id, displayName: "A", country: "IN", onboardingCompletedAt: null }).country, "IN");
  assert.throws(() => parseProfile({ id: media.id, displayName: "A", country: "in", onboardingCompletedAt: null }));
});

test("profile runtime validation accepts a null display name", () => {
  const profile = parseProfile({
    id: media.id,
    displayName: null,
    country: null,
    onboardingCompletedAt: null,
  });
  assert.equal(profile.displayName, null);
});
