import { parseWatchProviders, WATCH_PROVIDER_OFFER_TYPES } from "@cine-verse/contracts";

type WatchProviderDTO = ReturnType<typeof parseWatchProviders>[number];

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? value as Record<string, unknown>
    : {};
}

function list(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(record) : [];
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function tmdbImage(path: unknown): string | null {
  const value = text(path);
  return value ? `https://image.tmdb.org/t/p/w500${value}` : null;
}

/**
 * Normalize TMDB's snake_case watch/providers payload to the shared camelCase
 * DTO before runtime contract validation.
 */
export function normalizeWatchProviders(
  body: unknown,
  country: string,
): WatchProviderDTO[] {
  const regional = record(record(body).results)[country.toUpperCase()];
  const link = text(record(regional).link);
  const mapped = WATCH_PROVIDER_OFFER_TYPES.flatMap((offerType) =>
    list(record(regional)[offerType]).flatMap((provider) => {
      const id = numberValue(provider.provider_id);
      if (id === null) return [];
      return [{
        id,
        name: text(provider.provider_name) ?? "Unknown provider",
        logoUrl: tmdbImage(provider.logo_path),
        offerType,
        watchUrl: link,
      }];
    })
  );

  return parseWatchProviders(mapped);
}
