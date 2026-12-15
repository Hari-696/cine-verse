import { formatMediaRef, type MediaRef, parseMediaRef } from "./media-ref.ts";
import {
  type AniListMedia,
  normalizeAniListMedia,
  normalizeStandaloneAnime,
  normalizeTmdbSearchResult,
  normalizeTmdbTvResult,
  type TmdbSearchResult,
} from "./normalize.ts";

function assertEquals<T>(actual: T, expected: T): void {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  if (actualJson !== expectedJson) {
    throw new Error(`Expected ${expectedJson}, received ${actualJson}`);
  }
}

function assert(condition: unknown, message = "Expected condition to be true"): void {
  if (!condition) throw new Error(message);
}

function movie(id = 550): TmdbSearchResult {
  return {
    id,
    media_type: "movie",
    title: "Interstellar",
    release_date: "2014-11-07",
    poster_path: "/poster.jpg",
  };
}

function tv(id = 1399): TmdbSearchResult {
  return {
    id,
    media_type: "tv",
    name: "Breaking Bad",
    first_air_date: "2008-01-20",
    poster_path: "/poster.jpg",
  };
}

function anime(id = 918): AniListMedia {
  return {
    id,
    format: "TV",
    title: { romaji: "Gintama", english: "Gintama" },
    startDate: { year: 2006, month: 4, day: 4 },
  };
}

const CANONICAL_UUID = "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d";

Deno.test("parseMediaRef accepts a canonical UUID", () => {
  const ref = parseMediaRef(CANONICAL_UUID);
  assertEquals(ref, { type: "canonical", id: CANONICAL_UUID });
});

Deno.test("parseMediaRef accepts tmdb:movie and tmdb:tv references", () => {
  assertEquals(parseMediaRef("tmdb:movie:550"), {
    type: "external",
    identity: { source: "tmdb", externalId: "550", mediaKind: "movie" },
  });
  assertEquals(parseMediaRef("tmdb:tv:1399"), {
    type: "external",
    identity: { source: "tmdb", externalId: "1399", mediaKind: "tv" },
  });
});

Deno.test("parseMediaRef accepts anilist:<id> and the anilist:anime:<id> alias", () => {
  const canonical = parseMediaRef("anilist:918");
  assertEquals(canonical, {
    type: "external",
    identity: { source: "anilist", externalId: "918", mediaKind: "anime" },
  });
  const alias = parseMediaRef("anilist:anime:918");
  assertEquals(alias, canonical);
});

Deno.test("parseMediaRef rejects invalid upstream references", () => {
  const invalid = [
    "tmdb:anime:550",
    "anilist:movie:918",
    "anilist:tv:918",
    "anilist:anime:",
    "tmdb:movie:abc",
    "not-a-media-id",
    "",
    "   ",
  ];
  for (const value of invalid) {
    let threw = false;
    try {
      parseMediaRef(value);
    } catch {
      threw = true;
    }
    assert(threw, `expected ${JSON.stringify(value)} to be rejected`);
  }
});

Deno.test("formatMediaRef produces canonical strings", () => {
  assertEquals(
    formatMediaRef({ type: "canonical", id: CANONICAL_UUID }),
    CANONICAL_UUID,
  );
  assertEquals(
    formatMediaRef({
      type: "external",
      identity: {
        source: "tmdb",
        mediaKind: "movie",
        externalId: "550",
      },
    }),
    "tmdb:movie:550",
  );
  assertEquals(
    formatMediaRef({
      type: "external",
      identity: {
        source: "tmdb",
        mediaKind: "tv",
        externalId: "1399",
      },
    }),
    "tmdb:tv:1399",
  );
  // AniList always round-trips to the canonical `anilist:<id>` form.
  assertEquals(
    formatMediaRef({
      type: "external",
      identity: {
        source: "anilist",
        mediaKind: "anime",
        externalId: "918",
      },
    }),
    "anilist:918",
  );
});

Deno.test("parseMediaRef and formatMediaRef round-trip every emitted ID", () => {
  const emitted: string[] = [
    normalizeTmdbSearchResult(movie()).id,
    normalizeTmdbSearchResult(tv()).id,
    normalizeTmdbTvResult(tv()).id,
    normalizeAniListMedia(anime()).id,
    normalizeStandaloneAnime(anime()).id,
  ];

  for (const id of emitted) {
    const ref = parseMediaRef(id);
    assert(ref.type === "canonical" || ref.type === "external", `unparsed: ${id}`);
    assertEquals(formatMediaRef(ref), id);
  }
});

Deno.test("every media-search emitted ID is accepted by media-detail parsing", () => {
  const candidates: [string, () => string][] = [
    ["tmdb movie", () => normalizeTmdbSearchResult(movie()).id],
    ["tmdb tv", () => normalizeTmdbSearchResult(tv()).id],
    ["tmdb tv (forced)", () => normalizeTmdbTvResult(tv()).id],
    ["anilist standalone", () => normalizeStandaloneAnime(anime()).id],
    ["anilist series representative", () => normalizeAniListMedia(anime()).id],
    ["canonical uuid", () => CANONICAL_UUID],
  ];

  for (const [label, emit] of candidates) {
    const id = emit();
    let ref: MediaRef | undefined;
    try {
      ref = parseMediaRef(id);
    } catch (error) {
      throw new Error(
        `media-detail rejected search-emitted ID ${label} (${id}): ${error}`,
      );
    }
    assert(
      ref.type === "canonical" ||
        (ref.identity.source === "tmdb" &&
          (ref.identity.mediaKind === "movie" || ref.identity.mediaKind === "tv")) ||
        (ref.identity.source === "anilist" && ref.identity.mediaKind === "anime"),
      `media-detail cannot resolve ${label} (${id})`,
    );
  }
});
