import assert from "node:assert/strict";
import test from "node:test";
import {
  groupWatchlistByCountry,
  mapMapWatchlistRow,
  type MapWatchlistEntry,
  type MapWatchlistRow,
} from "./map";

function row(overrides: Partial<MapWatchlistRow> = {}): MapWatchlistRow {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    rank: 2,
    status: "active",
    watch_status: "watching",
    media: {
      id: "media-1",
      title: "Example Title",
      poster_url: null,
      release_date: null,
      year: 2024,
      kind: "movie",
      origin_countries: ["JP"],
    },
    ...overrides,
  };
}

test("mapMapWatchlistRow maps snake_case columns before grouping", () => {
  const entry = mapMapWatchlistRow(row());

  assert.equal(entry.id, "00000000-0000-0000-0000-000000000001");
  assert.equal(entry.rank, 2);
  assert.equal(entry.status, "active");
  assert.equal(entry.watchStatus, "watching");
  assert.equal(entry.media.id, "media-1");
  assert.equal(entry.media.title, "Example Title");
  assert.equal(entry.media.posterUrl, null);
  assert.equal(entry.media.releaseDate, null);
  assert.equal(entry.media.year, 2024);
  assert.equal(entry.media.kind, "movie");
  assert.deepEqual(entry.media.originCountries, ["JP"]);
});

test("groupWatchlistByCountry buckets titles by country of origin", () => {
  const titleOne: MapWatchlistEntry = {
    id: "entry-1",
    rank: 2,
    status: "active",
    watchStatus: "watching",
    media: {
      id: "media-1",
      title: "Title One",
      posterUrl: null,
      releaseDate: null,
      year: 2024,
      kind: "anime",
      originCountries: ["JP"],
    },
  };
  const titleTwo: MapWatchlistEntry = {
    ...titleOne,
    id: "entry-2",
    media: { ...titleOne.media, id: "media-2", title: "Title Two", originCountries: ["US"] },
  };
  const coProduction: MapWatchlistEntry = {
    ...titleOne,
    id: "entry-3",
    media: { ...titleOne.media, id: "media-3", title: "Co-production", originCountries: ["JP", "US"] },
  };

  const grouped = groupWatchlistByCountry([titleOne, titleTwo, coProduction]);

  assert.equal(grouped.length, 2);

  const jp = grouped.find((country) => country.code === "JP");
  assert.ok(jp);
  assert.equal(jp!.titleCount, 2);
  assert.equal(jp!.titles[0]!.title, "Title One");
  assert.equal(jp!.titles[1]!.title, "Co-production");

  const us = grouped.find((country) => country.code === "US");
  assert.ok(us);
  assert.equal(us!.titleCount, 2);
  assert.equal(us!.titles[0]!.title, "Title Two");
  assert.equal(us!.titles[1]!.title, "Co-production");

  // Sorted by title count descending, then name alphabetically.
  assert.equal(grouped[0]!.code, "JP");
  assert.equal(grouped[1]!.code, "US");
});

test("groupWatchlistByCountry returns empty when no titles", () => {
  const grouped = groupWatchlistByCountry([]);
  assert.equal(grouped.length, 0);
});

test("groupWatchlistByCountry deduplicates a title within one country", () => {
  const titleOne: MapWatchlistEntry = {
    id: "entry-1",
    rank: 1,
    status: "active",
    watchStatus: "watching",
    media: {
      id: "media-1",
      title: "Title One",
      posterUrl: null,
      releaseDate: null,
      year: 2024,
      kind: "movie",
      originCountries: ["US", "US"],
    },
  };

  const grouped = groupWatchlistByCountry([titleOne]);

  const us = grouped.find((country) => country.code === "US");
  assert.ok(us);
  assert.equal(us!.titleCount, 1);
});
