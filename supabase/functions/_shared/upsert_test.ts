import {
  deduplicateUpsertRows,
  mergeTmdbAvailabilityRows,
  mergeTmdbPeopleRows,
  mergeTmdbProviderRows,
  TMDB_PROVIDER_CONFLICT_COLUMNS,
  type TmdbAvailabilityUpsertRow,
  type TmdbPeopleUpsertRow,
  type TmdbProviderUpsertRow,
} from "./upsert.ts";

Deno.test("TMDB provider metadata deduplicates by provider id and keeps the highest priority", () => {
  const rows: TmdbProviderUpsertRow[] = [
    {
      tmdb_provider_id: 8,
      name: "Netflix duplicate",
      logo_url: null,
      display_priority: 50,
    },
    {
      tmdb_provider_id: 8,
      name: "Netflix",
      logo_url: "https://image.tmdb.org/t/p/w500/netflix.jpg",
      display_priority: 10,
    },
    {
      tmdb_provider_id: 8,
      name: "Netflix",
      logo_url: null,
      display_priority: 20,
    },
    {
      tmdb_provider_id: 3,
      name: "Apple TV",
      logo_url: null,
      display_priority: 30,
    },
  ];

  const unique = deduplicateUpsertRows(
    rows,
    TMDB_PROVIDER_CONFLICT_COLUMNS,
    mergeTmdbProviderRows,
  );
  if (unique.length !== 2) throw new Error("Expected duplicate providers to be removed");
  const netflix = unique.find((provider) => provider.tmdb_provider_id === 8);
  if (netflix?.name !== "Netflix" || netflix?.display_priority !== 10) {
    throw new Error("Highest-priority provider metadata was not retained");
  }
  if (netflix?.logo_url !== "https://image.tmdb.org/t/p/w500/netflix.jpg") {
    throw new Error("Provider logo metadata was not merged");
  }

  const keys = unique.map((provider) => String(provider.tmdb_provider_id));
  if (new Set(keys).size !== keys.length) {
    throw new Error("Provider upsert payload contains a duplicate conflict key");
  }
});

Deno.test("distinct TMDB provider IDs sharing one display name remain distinct", () => {
  const rows: TmdbProviderUpsertRow[] = [
    {
      tmdb_provider_id: 9,
      name: "Amazon Prime Video",
      logo_url: null,
      display_priority: 10,
    },
    {
      tmdb_provider_id: 10,
      name: "Amazon Prime Video",
      logo_url: null,
      display_priority: 20,
    },
  ];

  const unique = deduplicateUpsertRows(
    rows,
    TMDB_PROVIDER_CONFLICT_COLUMNS,
    mergeTmdbProviderRows,
  );
  if (unique.length !== 2) {
    throw new Error("Providers with distinct TMDB IDs must not be collapsed by name");
  }
  if (!unique.every((provider) => provider.name === "Amazon Prime Video")) {
    throw new Error("Provider display names were not preserved");
  }
});

Deno.test("duplicate TMDB people metadata is merged before the tmdb_id upsert", () => {
  const rows: TmdbPeopleUpsertRow[] = [
    { tmdb_id: 42, name: "Unknown", profile_url: null },
    {
      tmdb_id: 42,
      name: "Ava Example",
      profile_url: "https://image.tmdb.org/t/p/w500/ava.jpg",
    },
    { tmdb_id: 42, name: "Ava Duplicate", profile_url: null },
  ];

  const unique = deduplicateUpsertRows(rows, ["tmdb_id"], mergeTmdbPeopleRows);
  if (unique.length !== 1) throw new Error("Expected one person row");
  if (unique[0]?.name !== "Ava Example") {
    throw new Error("Best available person metadata was not retained");
  }
  if (unique[0]?.profile_url === null) {
    throw new Error("Person profile metadata was not merged");
  }
});

Deno.test("availability rows deduplicate by the complete PostgreSQL conflict key", () => {
  const rows: TmdbAvailabilityUpsertRow[] = [
    {
      media_id: "media-1",
      provider_id: 8,
      country: "IN",
      offer_type: "flatrate",
      watch_url: null,
    },
    {
      media_id: "media-1",
      provider_id: 8,
      country: "IN",
      offer_type: "flatrate",
      watch_url: "https://www.themoviedb.org/movie/42/watch",
    },
    {
      media_id: "media-1",
      provider_id: 8,
      country: "IN",
      offer_type: "rent",
      watch_url: null,
    },
  ];

  const unique = deduplicateUpsertRows(
    rows,
    ["media_id", "provider_id", "country", "offer_type"],
    mergeTmdbAvailabilityRows,
  );
  if (unique.length !== 2) throw new Error("Expected one row per offer type");
  if (unique[0]?.watch_url === null) throw new Error("Availability URL was not merged");
  const keys = unique.map((row) =>
    [row.media_id, row.provider_id, row.country, row.offer_type].join(":")
  );
  if (new Set(keys).size !== keys.length) {
    throw new Error("Availability upsert payload contains a duplicate conflict key");
  }
});
