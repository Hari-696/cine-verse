import assert from "node:assert/strict";
import test from "node:test";
import {
  mapEpisodeProgressRow,
  mapProfileRow,
  mapWatchlistItemRow,
} from "./mappers";

test("mapProfileRow maps Supabase snake_case columns before validation", () => {
  const completedAt = "2026-12-06T12:00:00.000Z";
  const profile = mapProfileRow({
    id: "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d",
    display_name: null,
    country: "IN",
    onboarding_completed_at: completedAt,
    created_at: "2026-12-01T08:30:00.000Z",
    updated_at: completedAt,
  });

  assert.deepEqual(profile, {
    id: "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d",
    displayName: null,
    country: "IN",
    onboardingCompletedAt: completedAt,
  });
});

test("mapWatchlistItemRow maps episode progress and nested media before validation", () => {
  const timestamp = "2026-12-11T12:00:00.000Z";
  const item = mapWatchlistItemRow({
    id: "bb77c255-e1bf-45f5-a38e-b52797e58d2a",
    media_id: "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d",
    rank: 2,
    status: "active",
    watch_status: "watching",
    is_favorite: true,
    user_score: "8.5",
    start_date: "2026-01-01",
    end_date: "2026-02-01",
    rewatches: 1,
    notes: "Continue watching.",
    season_progress: { "1": 4 },
    rank_entered_at: timestamp,
    decay_days: 30,
    decay_due_at: "2027-01-10T12:00:00.000Z",
    watched_episodes: 4,
    total_episodes: 24,
    created_at: timestamp,
    updated_at: timestamp,
    media: {
      id: "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d",
      kind: "tv",
      title: "Example Series",
      original_title: null,
      overview: "A synopsis",
      poster_url: null,
      backdrop_url: null,
      release_date: "2026-01-01",
      year: 2026,
      canonical_source: "tmdb",
      origin_countries: [],
      runtime_minutes: 24,
      vote_average: "8.25",
      media_external_ids: [
        { source: "tmdb", external_id: "42", media_kind: "tv" },
        { source: "anilist", external_id: "900", media_kind: "anime" },
      ],
      anime_series_members: [{ anilist_id: 901 }],
    },
  });

  assert.equal(item.watchedEpisodes, 4);
  assert.equal(item.totalEpisodes, 24);
  assert.equal(item.watchStatus, "watching");
  assert.equal(item.isFavorite, true);
  assert.equal(item.userScore, 8.5);
  assert.deepEqual(item.seasonProgress, { "1": 4 });
  assert.equal(item.media.kind, "tv");
  assert.equal(item.media.source, "tmdb");
  assert.equal(item.runtimeMinutes, 24);
  assert.equal(item.communityScore, 8.25);
  assert.deepEqual(item.mediaAliases, [
    "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d",
    "tmdb:tv:42",
    "anilist:anime:900",
    "anilist:anime:901",
  ]);
});

test("mapEpisodeProgressRow maps the RPC row and detects completion", () => {
  const progress = mapEpisodeProgressRow({
    id: "bb77c255-e1bf-45f5-a38e-b52797e58d2a",
    media_id: "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d",
    watched_episodes: 24,
    total_episodes: 24,
    status: "watched",
  });

  assert.equal(progress.mediaId, "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d");
  assert.equal(progress.watchedEpisodes, 24);
  assert.equal(progress.completed, true);
});
