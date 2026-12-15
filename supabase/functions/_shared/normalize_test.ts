import {
  buildAnimeClusters,
  matchAnimeMoviesToTmdb,
  normalizeStandaloneAnime,
  normalizeTmdbImagePath,
  normalizeTmdbSummary,
  rankMediaResults,
  resolveCanonicalAnimeSeries,
} from "./normalize.ts";
import type {
  AniListDate,
  AniListMedia,
  AniListMediaFormat,
  AniListRelationConnection,
  TmdbTvMatch,
} from "./normalize.ts";

function assert(
  condition: unknown,
  message = "Expected condition to be true",
): asserts condition {
  if (!condition) throw new Error(message);
}

function assertEquals<T>(actual: T, expected: T): void {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  if (actualJson !== expectedJson) {
    throw new Error(`Expected ${expectedJson}, received ${actualJson}`);
  }
}

interface MediaOptions {
  format?: AniListMediaFormat;
  date?: AniListDate | null;
  relations?: AniListRelationConnection;
  title?: string;
}

function anime(id: number, options: MediaOptions = {}): AniListMedia {
  return {
    id,
    format: options.format ?? "TV",
    title: {
      userPreferred: options.title ?? `Anime ${id}`,
      romaji: options.title ?? `Anime ${id}`,
      native: `Native ${id}`,
    },
    startDate: options.date ?? { year: 2000, month: 1, day: id },
    relations: options.relations ?? null,
  };
}

function match(
  anilistId: number,
  tmdbTvId: number,
  method: TmdbTvMatch["method"] = "tmdb_title_year",
  confidence = 0.8,
): TmdbTvMatch {
  return { anilistId, tmdbTvId, confidence, method };
}

Deno.test("normalizes TMDB summaries and image sizes", () => {
  const summary = normalizeTmdbSummary({
    id: 42,
    media_type: "tv",
    name: "Example",
    original_name: "Original Example",
    overview: "Overview",
    poster_path: "/poster.jpg",
    backdrop_path: "/backdrop.jpg",
    first_air_date: "2024-02-03",
  });
  assertEquals(summary, {
    id: "tmdb:tv:42",
    source: "tmdb",
    kind: "tv",
    title: "Example",
    originalTitle: "Original Example",
    overview: "Overview",
    posterUrl: "https://image.tmdb.org/t/p/w500/poster.jpg",
    backdropUrl: "https://image.tmdb.org/t/p/w1280/backdrop.jpg",
    releaseDate: "2024-02-03",
    year: 2024,
    matchedSeason: null,
    originCountries: [],
    originalLanguage: null,
    is_anime_movie: false,
  });
  assertEquals(
    normalizeTmdbImagePath("https://image.tmdb.org/t/p/original/a.jpg"),
    "https://image.tmdb.org/t/p/w500/a.jpg",
  );
  assertEquals(normalizeTmdbImagePath(null), null);
});

Deno.test("normalizes standalone anime, partial dates, and AniList HTML", () => {
  const summary = normalizeStandaloneAnime({
    id: 7,
    format: "MOVIE",
    title: { english: "Movie", native: "映画" },
    description: "Hello<br><strong>world</strong> &amp; friends&#33;",
    coverImage: { large: "https://anilist.co/poster.jpg" },
    startDate: { year: 2020, month: null, day: null },
  });
  assertEquals(summary.id, "anilist:7");
  assertEquals(summary.kind, "anime");
  assertEquals(summary.overview, "Hello\nworld & friends!");
  assertEquals(summary.releaseDate, "2020-01-01");
  assertEquals(summary.year, 2020);
  assertEquals(summary.posterUrl, "https://anilist.co/poster.jpg");
  assertEquals(summary.matchedSeason, null);
  assertEquals(summary.originCountries, ["JP"]);
  assertEquals(summary.originalLanguage, "ja");
});

Deno.test("clusters only allowed formats over undirected PREQUEL/SEQUEL edges recursively", () => {
  const seasonOne = anime(10, {
    date: { year: 1999, month: 4 },
    relations: {
      edges: [{
        relationType: "SEQUEL",
        node: anime(15, { format: "ONA", date: { year: 2002 } }),
      }],
    },
  });
  const root = anime(20, {
    date: { year: 2001 },
    relations: {
      edges: [
        { relationType: "PREQUEL", node: seasonOne },
        { relationType: "SEQUEL", node: anime(30, { format: "MOVIE" }) },
        { relationType: "SIDE_STORY", node: anime(40) },
        { relationType: "SPIN_OFF", node: anime(50, { format: "OVA" }) },
      ],
      nodes: [anime(70, { format: "SPECIAL" })],
    },
  });

  const clusters = buildAnimeClusters([root]);
  const series = clusters.find((cluster) =>
    cluster.members.some((member) => member.id === 20)
  );
  assert(series !== undefined);
  assertEquals(series.members.map((member) => member.id), [10, 20, 15]);
  assertEquals(series.representativeId, 10);
  assertEquals(series.sourceEntryIds, [20]);

  for (const id of [30, 40, 50, 70]) {
    const standalone = clusters.find((cluster) => cluster.members[0]?.id === id);
    assert(standalone !== undefined, `Missing standalone AniList node ${id}`);
    assertEquals(standalone.members.length, 1);
    assert(standalone.standalone);
  }
  assert(clusters.find((cluster) => cluster.members[0]?.id === 30)?.animeOnly === true);
  assert(clusters.find((cluster) => cluster.members[0]?.id === 50)?.animeOnly === true);
  assert(clusters.find((cluster) => cluster.members[0]?.id === 70)?.animeOnly === true);
});

Deno.test("uses partial dates then the lowest ID for deterministic representatives", () => {
  const clusters = buildAnimeClusters([
    anime(9, { date: null }),
    anime(5, { date: { year: 1998, month: null, day: null } }),
    anime(2, { date: { year: 1998, month: null, day: null } }),
  ]);
  const resolved = resolveCanonicalAnimeSeries(clusters, []);
  assertEquals(resolved[0]?.members[0]?.media.id, 9);
  assertEquals(resolved[1]?.members[0]?.media.id, 5);
  assertEquals(resolved[2]?.members[0]?.media.id, 2);

  const connected = buildAnimeClusters([
    anime(9, {
      date: null,
      relations: {
        edges: [
          { relationType: "SEQUEL", node: anime(5, { date: { year: 1998 } }) },
          { relationType: "SEQUEL", node: anime(2, { date: { year: 1998 } }) },
        ],
      },
    }),
  ]);
  assertEquals(connected.length, 1);
  assertEquals(connected[0]?.representativeId, 2);
  assertEquals(connected[0]?.members.map((member) => member.id), [2, 5, 9]);
});

Deno.test("one TMDB match resolves the component and preserves a searched season", () => {
  const seasonOne = anime(1, { title: "Season One", date: { year: 2000 } });
  const seasonTwo = anime(2, {
    title: "Season Two",
    date: { year: 2001 },
    relations: { edges: [{ relationType: "PREQUEL", node: seasonOne }] },
  });
  const clusters = buildAnimeClusters([seasonTwo]);
  const resolved = resolveCanonicalAnimeSeries(clusters, [
    match(2, 123, "tmdb_external_id", 0.95),
  ]);
  assertEquals(resolved.length, 1);
  const series = resolved[0];
  assert(series !== undefined);
  assertEquals(Object.keys(series).sort(), [
    "clusterKey",
    "members",
    "requiresReview",
    "summary",
    "tmdbTvId",
  ]);
  assertEquals(series.clusterKey, "tmdb:tv:123");
  assertEquals(series.summary.id, "tmdb:tv:123");
  assertEquals(series.summary.source, "tmdb");
  assertEquals(series.summary.kind, "anime");
  assertEquals(series.summary.matchedSeason, "Season Two");
  assertEquals(series.tmdbTvId, 123);
  assertEquals(series.requiresReview, false);
  assertEquals(series.members.map((member) => member.media.id), [1, 2]);
  assertEquals(series.members.map((member) => member.memberPosition), [1, 2]);
  assertEquals(series.members.map((member) => member.isRepresentative), [true, false]);
  assertEquals(series.members[0]?.matchMethod, "tmdb_external_id");
  assertEquals(series.members[0]?.matchConfidence, 0.95);
  assertEquals(series.members[0] && Object.keys(series.members[0]).sort(), [
    "isRepresentative",
    "matchConfidence",
    "matchMethod",
    "media",
    "memberPosition",
  ]);
});

Deno.test("conflicting TMDB IDs split groups and leave unmatched members anime-only", () => {
  const first = anime(1, { date: { year: 2000 } });
  const second = anime(2, {
    date: { year: 2001 },
    relations: { edges: [{ relationType: "PREQUEL", node: first }] },
  });
  const third = anime(3, {
    date: { year: 2002 },
    relations: { edges: [{ relationType: "PREQUEL", node: second }] },
  });
  const clusters = buildAnimeClusters([third]);
  const resolved = resolveCanonicalAnimeSeries(clusters, [
    match(1, 200),
    match(2, 100),
  ]);
  assertEquals(resolved.length, 3);
  assert(resolved.every((series) => series.requiresReview));
  const tmdb100 = resolved.find((series) => series.tmdbTvId === 100);
  const tmdb200 = resolved.find((series) => series.tmdbTvId === 200);
  const animeOnly = resolved.find((series) => series.tmdbTvId === null);
  assertEquals(tmdb100?.members.map((member) => member.media.id), [2]);
  assertEquals(tmdb200?.members.map((member) => member.media.id), [1]);
  assertEquals(animeOnly?.members.map((member) => member.media.id), [3]);
  assertEquals(animeOnly?.clusterKey, "anilist:3");
  assertEquals(animeOnly?.summary.source, "anilist");
  assertEquals(animeOnly?.members[0]?.matchMethod, "anilist_representative");
});

Deno.test("unsupported formats ignore TV matches and remain standalone anime-only", () => {
  for (const format of ["MOVIE", "OVA", "SPECIAL", "MUSIC"] as const) {
    const resolved = resolveCanonicalAnimeSeries(
      buildAnimeClusters([anime(10, { format })]),
      [match(10, 999, "tmdb_external_id", 1)],
    );
    assertEquals(resolved.length, 1);
    assertEquals(resolved[0]?.clusterKey, "anilist:10");
    assertEquals(resolved[0]?.tmdbTvId, null);
    assertEquals(resolved[0]?.summary.source, "anilist");
    assertEquals(resolved[0]?.requiresReview, false);
  }
});

Deno.test("merges separate components with the same TMDB ID before global ordering", () => {
  const early = anime(10, { title: "Early", date: { year: 1998 } });
  const middle = anime(20, {
    title: "Middle",
    date: { year: 2000 },
    relations: { edges: [{ relationType: "PREQUEL", node: early }] },
  });
  const late = anime(30, { title: "Late", date: { year: 2002 } });
  const clusters = buildAnimeClusters([middle, late]);
  assertEquals(clusters.length, 2);

  const resolved = resolveCanonicalAnimeSeries(clusters, [
    match(30, 500, "tmdb_title_year", 0.75),
    match(20, 500, "tmdb_external_id", 0.9),
  ]);
  assertEquals(resolved.length, 1);
  const series = resolved[0];
  assert(series !== undefined);
  assertEquals(series.clusterKey, "tmdb:tv:500");
  assertEquals(series.members.map((member) => member.media.id), [10, 20, 30]);
  assertEquals(series.members.map((member) => member.memberPosition), [1, 2, 3]);
  assertEquals(series.members.filter((member) => member.isRepresentative).length, 1);
  assertEquals(series.members[0]?.media.id, 10);
  assertEquals(series.summary.id, "tmdb:tv:500");
  assertEquals(series.summary.matchedSeason, "Middle");
  assertEquals(series.members[0]?.matchMethod, "tmdb_external_id");
  assertEquals(series.members[0]?.matchConfidence, 0.9);
});

Deno.test("a single member with ambiguous TMDB IDs remains reviewable anime-only", () => {
  const resolved = resolveCanonicalAnimeSeries(
    buildAnimeClusters([anime(1)]),
    [match(1, 100), match(1, 200)],
  );
  assertEquals(resolved.length, 1);
  assertEquals(resolved[0]?.clusterKey, "anilist:1");
  assertEquals(resolved[0]?.tmdbTvId, null);
  assertEquals(resolved[0]?.requiresReview, true);
});

Deno.test("representative-only TMDB match still badges the searched later season", () => {
  const seasonOne = anime(1, { title: "Season One", date: { year: 2000 } });
  const seasonTwo = anime(2, {
    title: "Season Two",
    date: { year: 2001 },
    relations: { edges: [{ relationType: "PREQUEL", node: seasonOne }] },
  });
  const resolved = resolveCanonicalAnimeSeries(
    buildAnimeClusters([seasonTwo]),
    [match(1, 123)],
  );
  assertEquals(resolved.length, 1);
  assertEquals(resolved[0]?.summary.matchedSeason, "Season Two");
});

Deno.test("exact high-popularity series outranks low-engagement movies and specials", () => {
  const flagship = {
    id: 100,
    media_type: "tv",
    name: "Attack on Titan",
    first_air_date: "2013-04-07",
    popularity: 350,
    vote_count: 18_000,
  };
  const liveAction = {
    id: 200,
    media_type: "movie",
    title: "Attack on Titan",
    release_date: "2015-08-01",
    popularity: 2,
    vote_count: 12,
  };
  const special = {
    ...anime(300, { format: "SPECIAL", title: "Attack on Titan" }),
    popularity: 10,
  };
  const recap = {
    ...anime(400, { format: "MOVIE", title: "Attack on Titan: Chronicle" }),
    popularity: 25,
  };
  const ranked = rankMediaResults("attack on titan", [
    {
      summary: normalizeStandaloneAnime(recap),
      anilistPopularity: recap.popularity,
      canonicalTmdbLinked: false,
    },
    {
      summary: normalizeTmdbSummary(liveAction),
      tmdb: liveAction,
      canonicalTmdbLinked: true,
    },
    {
      summary: normalizeStandaloneAnime(special),
      anilistPopularity: special.popularity,
      canonicalTmdbLinked: false,
    },
    {
      summary: normalizeTmdbSummary(flagship),
      tmdb: flagship,
      anilistPopularity: 800_000,
      canonicalTmdbLinked: true,
    },
  ]);

  const winner = ranked[0];
  assert(winner !== undefined);
  assertEquals(winner.summary.id, "tmdb:tv:100");
  assertEquals(winner.titleTier, 3);
  assert(winner.score > (ranked[1]?.score ?? -Infinity));
  assert(
    ranked.every((candidate) =>
      candidate.summary.id !== "anilist:400" || candidate.titleTier === 2
    ),
  );
});

Deno.test("duplicate TMDB and AniList anime movies collapse into one TMDB card", () => {
  const tmdbMovie = {
    id: 500,
    media_type: "movie",
    title: "Attack on Titan: ~ Wings of Freedom ~ Part I",
    release_date: "2014-11-22",
  };
  const anilistMovie = anime(700, {
    format: "MOVIE",
    title: "Attack on Titan: Wings of Freedom Part 1",
    date: { year: 2015, month: 1, day: 1 },
  });
  const matches = matchAnimeMoviesToTmdb([tmdbMovie], [anilistMovie]);
  assertEquals(matches, [{
    anilistId: 700,
    tmdbMovieId: 500,
    matchType: "normalized",
  }]);

  const duplicateIds = new Set(matches.map((movie) => movie.anilistId));
  const merged = [
    normalizeTmdbSummary(tmdbMovie),
    ...[anilistMovie]
      .filter((movie) => !duplicateIds.has(movie.id))
      .map(normalizeStandaloneAnime),
  ];
  assertEquals(merged.length, 1);
  assertEquals(merged[0]?.id, "tmdb:movie:500");
  assertEquals(merged[0]?.source, "tmdb");
});

Deno.test("searching bleach ranks the main TV series ahead of movies, OVAs, and trailers", () => {
  const bleachTv = {
    id: 10,
    format: "TV" as const,
    title: { userPreferred: "Bleach", romaji: "Bleach", native: "BLEACH" },
    startDate: { year: 2004, month: 10, day: 5 },
    popularity: 850_000,
  };
  const bleachMovie = {
    id: 11,
    format: "MOVIE" as const,
    title: {
      userPreferred: "Bleach: Memories of Nobody",
      romaji: "Bleach: Memories of Nobody",
    },
    startDate: { year: 2006 },
    popularity: 120_000,
  };
  const bleachOva = {
    id: 12,
    format: "OVA" as const,
    title: { userPreferred: "Bleach OVA", romaji: "Bleach OVA" },
    startDate: { year: 2005 },
    popularity: 60_000,
  };
  const bleachSpecial = {
    id: 13,
    format: "SPECIAL" as const,
    title: { userPreferred: "Bleach Special", romaji: "Bleach Special" },
    startDate: { year: 2004 },
    popularity: 30_000,
  };
  const bleachTrailer = {
    id: 14,
    format: "MUSIC" as const,
    title: { userPreferred: "Bleach Trailer", romaji: "Bleach Trailer" },
    startDate: { year: 2004 },
    popularity: 500,
  };

  const ranked = rankMediaResults("bleach", [
    {
      summary: normalizeStandaloneAnime(bleachTrailer),
      anilistPopularity: bleachTrailer.popularity,
      canonicalTmdbLinked: false,
      format: bleachTrailer.format,
    },
    {
      summary: normalizeStandaloneAnime(bleachSpecial),
      anilistPopularity: bleachSpecial.popularity,
      canonicalTmdbLinked: false,
      format: bleachSpecial.format,
    },
    {
      summary: normalizeStandaloneAnime(bleachOva),
      anilistPopularity: bleachOva.popularity,
      canonicalTmdbLinked: false,
      format: bleachOva.format,
    },
    {
      summary: normalizeStandaloneAnime(bleachMovie),
      anilistPopularity: bleachMovie.popularity,
      canonicalTmdbLinked: false,
      format: bleachMovie.format,
    },
    {
      summary: normalizeStandaloneAnime(bleachTv),
      anilistPopularity: bleachTv.popularity,
      canonicalTmdbLinked: false,
      format: bleachTv.format,
    },
  ]);

  const top = ranked[0];
  assert(top !== undefined);
  assertEquals(top.summary.id, "anilist:10");
  assertEquals(top.summary.title, "Bleach");
  assertEquals(top.titleTier, 3);

  const indexOf = (id: number) =>
    ranked.findIndex((candidate) => candidate.summary.id === `anilist:${id}`);
  assert(indexOf(10) === 0, "main Bleach TV series must be first");
  assert(indexOf(11) > indexOf(10), "TV must outrank movie");
  assert(indexOf(12) > indexOf(11), "movie must outrank OVA");
  assert(indexOf(13) > indexOf(12), "OVA must outrank special");
  assert(indexOf(14) > indexOf(13), "special must outrank trailer/MUSIC");
});
