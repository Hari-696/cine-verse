import assert from "node:assert/strict";
import test from "node:test";
import type { MediaDetailDTO } from "@cine-verse/contracts";
import {
  editorMediaFromDetail,
  editorMediaFromInput,
  isCanonicalMediaId,
  mapWatchlistEntryPatch,
  parseWatchlistEntryNumbers,
  resolveWatchlistMembership,
  resolveWatchlistProgress,
} from "./watchlist-entry";

test("watchlist editor media keeps canonical ids and optional season metadata", () => {
  assert.equal(
    isCanonicalMediaId("e1a19f84-cf9d-4e59-a2b1-cdf41808a55d"),
    true,
  );
  assert.equal(isCanonicalMediaId("tmdb:tv:42"), false);

  const media = editorMediaFromInput({
    id: "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d",
    title: "Example Series",
    posterUrl: null,
    kind: "tv",
    episodeCount: 12,
    totalEpisodes: 37,
    seasons: [{
      seasonNumber: 1,
      name: "Season 1",
      episodeCount: 12,
      airYear: 2024,
      posterUrl: null,
    }],
    detailResolved: true,
  });

  assert.equal(media.totalEpisodes, 37);
  assert.equal(media.seasons.length, 1);
  assert.equal(media.seasons[0]?.seasonNumber, 1);
});

test("watchlist editor numbers accept clear scores and reject invalid progress", () => {
  const valid = parseWatchlistEntryNumbers(
    { userScore: "8.5", watchedEpisodes: "12", rewatches: "2" },
    37,
  );
  assert.deepEqual(valid.values, {
    userScore: 8.5,
    watchedEpisodes: 12,
    rewatches: 2,
  });

  const cleared = parseWatchlistEntryNumbers(
    { userScore: "", watchedEpisodes: "0", rewatches: "0" },
    37,
  );
  assert.equal(cleared.values?.userScore, null);

  const invalid = parseWatchlistEntryNumbers(
    { userScore: "8.55", watchedEpisodes: "38", rewatches: "1.5" },
    37,
  );
  assert.equal(invalid.values, null);
  assert.match(invalid.errors.userScore ?? "", /one decimal place/);
  assert.match(invalid.errors.watchedEpisodes ?? "", /cannot exceed 37/);
  assert.match(invalid.errors.rewatches ?? "", /whole number/);
});

test("watchlist editor uses the aggregate total rather than the current episode count", () => {
  const detail = {
    id: "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d",
    title: "Example Series",
    kind: "anime",
    episodeCount: 12,
    totalEpisodes: 37,
    seasons: [],
  } as unknown as MediaDetailDTO;

  assert.equal(editorMediaFromDetail(detail).totalEpisodes, 37);
  assert.equal(
    editorMediaFromDetail({ ...detail, totalEpisodes: null }).totalEpisodes,
    null,
  );
  assert.equal(
    editorMediaFromInput({
      id: detail.id,
      title: detail.title,
      posterUrl: null,
      kind: detail.kind,
      episodeCount: 12,
    }).totalEpisodes,
    null,
  );
});

test("watchlist progress treats zero as unknown and requires full progress to be completed", () => {
  const unknownTotal = resolveWatchlistProgress("watching", 0, 0);
  assert.equal(unknownTotal.watchStatus, "watching");
  assert.equal(unknownTotal.error, undefined);

  const completed = resolveWatchlistProgress("completed", 4, 12);
  assert.equal(completed.watchStatus, "completed");
  assert.equal(completed.watchedEpisodes, 12);
  assert.equal(completed.error, undefined);

  const fullRewatch = resolveWatchlistProgress("rewatching", 12, 12);
  assert.equal(fullRewatch.watchStatus, "rewatching");
  assert.match(fullRewatch.error ?? "", /saved as Completed/);

  const partialRewatch = resolveWatchlistProgress("rewatching", 11, 12);
  assert.equal(partialRewatch.error, undefined);

  const notSet = resolveWatchlistProgress(null, 0, 12);
  assert.equal(notSet.watchStatus, null);
  assert.equal(notSet.error, undefined);
});

test("watchlist entry patches map to the RPC's snake_case JSON keys", () => {
  assert.deepEqual(
    mapWatchlistEntryPatch({
      watchStatus: "watching",
      isFavorite: true,
      userScore: null,
      startDate: "2026-01-01",
      endDate: null,
      rewatches: 2,
      notes: null,
      seasonProgress: { "1": 4 },
    }),
    {
      watch_status: "watching",
      is_favorite: true,
      user_score: null,
      start_date: "2026-01-01",
      end_date: null,
      rewatches: 2,
      notes: null,
      season_progress: { "1": 4 },
    },
  );
  assert.deepEqual(mapWatchlistEntryPatch({ watchStatus: null }), {
    watch_status: null,
  });
});

test("watchlist membership resolves canonical and upstream references", () => {
  const canonicalId = "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d";
  const canonicalIds = new Set([canonicalId]);
  const aliases = new Map([
    ["anilist:anime:901", canonicalId],
    ["tmdb:tv:42", canonicalId],
  ]);

  assert.equal(
    resolveWatchlistMembership(canonicalId, canonicalIds, aliases, {}, true),
    "present",
  );
  assert.equal(
    resolveWatchlistMembership(
      "anilist:anime:901",
      canonicalIds,
      aliases,
      {},
      true,
    ),
    "present",
  );
  assert.equal(
    resolveWatchlistMembership(
      "tmdb:movie:99",
      canonicalIds,
      aliases,
      {},
      true,
    ),
    "absent",
  );
  assert.equal(
    resolveWatchlistMembership(
      "anilist:anime:901",
      canonicalIds,
      aliases,
      {},
      false,
    ),
    "unknown",
  );
});

test("watchlist editor numbers stay within PostgreSQL integer range", () => {
  const result = parseWatchlistEntryNumbers(
    {
      userScore: "8",
      watchedEpisodes: "2147483648",
      rewatches: "2147483647",
    },
    null,
  );
  assert.equal(result.values, null);
  assert.match(result.errors.watchedEpisodes ?? "", /2147483647/);
  assert.equal(result.errors.rewatches, undefined);
});
