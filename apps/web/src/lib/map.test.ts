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
      media_watch_providers: [
        {
          country: "US",
          offer_type: "flatrate",
          watch_url: null,
          streaming_providers: { name: "Netflix", logo_url: null },
        },
        {
          country: "GB",
          offer_type: "rent",
          watch_url: null,
          streaming_providers: { name: "Apple TV+", logo_url: null },
        },
      ],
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

  assert.deepEqual(entry.mediaWatchProviders, [
    {
      country: "US",
      name: "Netflix",
      logoUrl: null,
      offerType: "flatrate",
      watchUrl: null,
    },
    {
      country: "GB",
      name: "Apple TV+",
      logoUrl: null,
      offerType: "rent",
      watchUrl: null,
    },
  ]);
});

test("groupWatchlistByCountry buckets titles by streaming country", () => {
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
      kind: "movie",
    },
    mediaWatchProviders: [
      { country: "US", name: "Netflix", logoUrl: null, offerType: "flatrate", watchUrl: null },
      { country: "GB", name: "Apple TV+", logoUrl: null, offerType: "rent", watchUrl: null },
    ],
  };
  const titleTwo: MapWatchlistEntry = {
    ...titleOne,
    id: "entry-2",
    media: { ...titleOne.media, id: "media-2", title: "Title Two" },
    mediaWatchProviders: [
      { country: "US", name: "Netflix", logoUrl: null, offerType: "flatrate", watchUrl: null },
    ],
  };

  const grouped = groupWatchlistByCountry([titleOne, titleTwo], "US");

  assert.equal(grouped.length, 2);

  const us = grouped.find((country) => country.code === "US");
  assert.ok(us);
  assert.equal(us!.isHome, true);
  assert.equal(us!.titleCount, 2);
  assert.equal(us!.titles[0]!.title, "Title One");
  assert.equal(us!.titles[0]!.providersInCountry.length, 1);
  assert.equal(us!.titles[0]!.providersInCountry[0]!.name, "Netflix");
  assert.equal(us!.titles[1]!.title, "Title Two");

  const gb = grouped.find((country) => country.code === "GB");
  assert.ok(gb);
  assert.equal(gb!.isHome, false);
  assert.equal(gb!.titleCount, 1);
  assert.equal(gb!.titles[0]!.title, "Title One");
  assert.equal(gb!.titles[0]!.providersInCountry[0]!.name, "Apple TV+");

  // Home country sorts first, then by title count descending, then name.
  assert.equal(grouped[0]!.code, "US");
  assert.equal(grouped[1]!.code, "GB");
});

test("groupWatchlistByCountry always includes the home country", () => {
  const grouped = groupWatchlistByCountry([], "IN");

  assert.equal(grouped.length, 1);
  assert.equal(grouped[0]!.code, "IN");
  assert.equal(grouped[0]!.isHome, true);
  assert.equal(grouped[0]!.titleCount, 0);
  assert.deepEqual(grouped[0]!.titles, []);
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
    },
    mediaWatchProviders: [
      { country: "US", name: "Netflix", logoUrl: null, offerType: "flatrate", watchUrl: null },
      { country: "US", name: "Hulu", logoUrl: null, offerType: "ads", watchUrl: null },
    ],
  };

  const grouped = groupWatchlistByCountry([titleOne], "GB");

  const us = grouped.find((country) => country.code === "US");
  assert.ok(us);
  assert.equal(us!.titleCount, 1);
  assert.equal(us!.titles[0]!.providersInCountry.length, 2);
  const names = us!.titles[0]!.providersInCountry.map((p) => p.name).sort();
  assert.deepEqual(names, ["Hulu", "Netflix"]);
});
