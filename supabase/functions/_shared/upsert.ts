function conflictKeyPart(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  const encoded = JSON.stringify(value);
  return encoded === undefined ? String(value) : `${typeof value}:${encoded}`;
}

/**
 * Remove duplicate rows for one PostgreSQL ON CONFLICT target before an
 * upsert. The optional merge callback must be deterministic.
 */
export function deduplicateUpsertRows<T>(
  rows: readonly T[],
  conflictColumns: readonly (keyof T & string)[],
  merge: (existing: T, incoming: T) => T = (existing) => existing,
): T[] {
  const unique = new Map<string, T>();
  for (const row of rows) {
    const key = conflictColumns
      .map((column) => conflictKeyPart(row[column]))
      .join("\u001f");
    if (!unique.has(key)) {
      unique.set(key, row);
      continue;
    }
    unique.set(key, merge(unique.get(key) as T, row));
  }
  return [...unique.values()];
}

export interface TmdbPeopleUpsertRow {
  tmdb_id: number;
  name: string;
  profile_url: string | null;
}

export function mergeTmdbPeopleRows(
  existing: TmdbPeopleUpsertRow,
  incoming: TmdbPeopleUpsertRow,
): TmdbPeopleUpsertRow {
  const preferredName = existing.name !== "Unknown"
    ? existing.name
    : incoming.name !== "Unknown"
    ? incoming.name
    : existing.name;
  return {
    tmdb_id: existing.tmdb_id,
    name: preferredName,
    profile_url: existing.profile_url ?? incoming.profile_url,
  };
}

export interface TmdbCreditUpsertRow {
  media_id: string;
  person_id: string;
  credit_key: string;
  role: "cast" | "crew";
  character_or_job: string | null;
  display_order: number;
}

export function mergeTmdbCreditRows(
  existing: TmdbCreditUpsertRow,
  incoming: TmdbCreditUpsertRow,
): TmdbCreditUpsertRow {
  return {
    ...existing,
    character_or_job: existing.character_or_job ?? incoming.character_or_job,
    display_order: Math.min(existing.display_order, incoming.display_order),
  };
}

export const TMDB_PROVIDER_CONFLICT_COLUMNS = ["tmdb_provider_id"] as const;

export interface TmdbProviderUpsertRow {
  tmdb_provider_id: number;
  name: string;
  logo_url: string | null;
  display_priority: number;
}

export function mergeTmdbProviderRows(
  existing: TmdbProviderUpsertRow,
  incoming: TmdbProviderUpsertRow,
): TmdbProviderUpsertRow {
  const preferred = existing.display_priority < incoming.display_priority
    ? existing
    : existing.display_priority > incoming.display_priority
    ? incoming
    : existing.name <= incoming.name
    ? existing
    : incoming;
  const fallback = preferred === existing ? incoming : existing;
  return {
    tmdb_provider_id: existing.tmdb_provider_id,
    name: preferred.name !== "Unknown" ? preferred.name : fallback.name,
    logo_url: preferred.logo_url ?? fallback.logo_url,
    display_priority: Math.min(existing.display_priority, incoming.display_priority),
  };
}

export interface TmdbAvailabilityUpsertRow {
  media_id: string;
  provider_id: number;
  country: string;
  offer_type: string;
  watch_url: string | null;
}

export function mergeTmdbAvailabilityRows(
  existing: TmdbAvailabilityUpsertRow,
  incoming: TmdbAvailabilityUpsertRow,
): TmdbAvailabilityUpsertRow {
  return {
    ...existing,
    watch_url: existing.watch_url ?? incoming.watch_url,
  };
}
