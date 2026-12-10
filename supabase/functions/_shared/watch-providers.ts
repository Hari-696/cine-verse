const WATCH_PROVIDER_OFFER_TYPES = [
  "flatrate",
  "free",
  "ads",
  "rent",
  "buy",
] as const;

type WatchProviderOfferType = (typeof WATCH_PROVIDER_OFFER_TYPES)[number];

export interface WatchProviderDTO {
  id: number;
  name: string;
  logoUrl: string | null;
  offerType: WatchProviderOfferType;
  watchUrl: string | null;
}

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

function parseWatchProvider(value: unknown, index: number): WatchProviderDTO {
  const input = record(value);
  const id = input.id;
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
    throw new Error(`watchProviders[${index}].id must be a positive integer.`);
  }
  if (typeof input.name !== "string") {
    throw new Error(`watchProviders[${index}].name must be a string.`);
  }
  if (input.logoUrl !== null && typeof input.logoUrl !== "string") {
    throw new Error(`watchProviders[${index}].logoUrl must be a string or null.`);
  }
  if (input.watchUrl !== null && typeof input.watchUrl !== "string") {
    throw new Error(`watchProviders[${index}].watchUrl must be a string or null.`);
  }
  if (
    typeof input.offerType !== "string" ||
    !WATCH_PROVIDER_OFFER_TYPES.some((offerType) => offerType === input.offerType)
  ) {
    throw new Error(`watchProviders[${index}].offerType is invalid.`);
  }

  return {
    id,
    name: input.name,
    logoUrl: input.logoUrl,
    offerType: input.offerType as WatchProviderOfferType,
    watchUrl: input.watchUrl,
  };
}

function parseWatchProviders(value: unknown): WatchProviderDTO[] {
  if (!Array.isArray(value)) {
    throw new Error("watchProviders must be an array.");
  }
  return value.map(parseWatchProvider);
}

/**
 * Normalize TMDB's snake_case watch/providers payload to the camelCase DTO
 * shape returned by the shared web contracts.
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
