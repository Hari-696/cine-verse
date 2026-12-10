const WATCH_PROVIDER_OFFER_TYPES = [
  "flatrate",
  "free",
  "ads",
  "rent",
  "buy",
] as const;

interface ProviderSearchTarget {
  tmdbProviderIds: readonly number[];
  normalizedNames: readonly string[];
  searchUrl: (encodedTitle: string) => string;
}

const PROVIDER_SEARCH_TARGETS: readonly ProviderSearchTarget[] = [
  {
    tmdbProviderIds: [8, 175, 1796],
    normalizedNames: [
      "netflix",
      "netflix kids",
      "netflix standard with ads",
      "netflix with ads",
    ],
    searchUrl: (title) => `https://www.netflix.com/search?q=${title}`,
  },
  {
    tmdbProviderIds: [9, 10, 119, 613, 2100],
    normalizedNames: [
      "amazon prime video",
      "amazon prime video with ads",
      "amazon prime video free with ads",
      "amazon video",
      "prime video",
    ],
    searchUrl: (title) => `https://www.primevideo.com/search?phrase=${title}`,
  },
  {
    tmdbProviderIds: [122, 2336],
    normalizedNames: [
      "jiohotstar",
      "jio hotstar",
      "disney hotstar",
      "hotstar",
    ],
    searchUrl: (title) => `https://www.hotstar.com/in/explore?search_query=${title}`,
  },
  {
    tmdbProviderIds: [2, 350],
    normalizedNames: [
      "apple tv",
      "apple tv store",
      "apple store",
      "apple tv plus",
    ],
    searchUrl: (title) => `https://tv.apple.com/search?term=${title}`,
  },
  {
    tmdbProviderIds: [188, 192, 235, 2528],
    normalizedNames: [
      "youtube",
      "youtube free",
      "youtube premium",
      "youtube tv",
    ],
    searchUrl: (title) => `https://www.youtube.com/results?search_query=${title}`,
  },
  {
    tmdbProviderIds: [283],
    normalizedNames: ["crunchyroll"],
    searchUrl: (title) => `https://www.crunchyroll.com/search?q=${title}`,
  },
  {
    tmdbProviderIds: [237],
    normalizedNames: ["sonyliv", "sony liv"],
    searchUrl: (title) => `https://www.sonyliv.com/search?query=${title}`,
  },
  {
    tmdbProviderIds: [232],
    normalizedNames: ["zee5"],
    searchUrl: (title) => `https://www.zee5.com/search?q=${title}`,
  },
];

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

function normalizeProviderName(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\+/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ");
}

export interface WatchProviderUrlInput {
  tmdbProviderId: number;
  providerName: string;
  title: string;
  tmdbWatchLink: string | null;
}

/** Build a provider-specific title-search URL, falling back to TMDB's watch page. */
export function buildWatchProviderUrl(input: WatchProviderUrlInput): string | null {
  const normalizedName = normalizeProviderName(input.providerName);
  const target = PROVIDER_SEARCH_TARGETS.find((candidate) =>
    candidate.tmdbProviderIds.includes(input.tmdbProviderId) ||
    candidate.normalizedNames.includes(normalizedName)
  );
  if (!target) return input.tmdbWatchLink;
  return target.searchUrl(encodeURIComponent(input.title.trim()));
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
  title: string,
): WatchProviderDTO[] {
  const regional = record(record(body).results)[country.toUpperCase()];
  const link = text(record(regional).link);
  const mapped = WATCH_PROVIDER_OFFER_TYPES.flatMap((offerType) =>
    list(record(regional)[offerType]).flatMap((provider) => {
      const id = numberValue(provider.provider_id);
      if (id === null) return [];
      const name = text(provider.provider_name) ?? "Unknown provider";
      return [{
        id,
        name,
        logoUrl: tmdbImage(provider.logo_path),
        offerType,
        watchUrl: buildWatchProviderUrl({
          tmdbProviderId: id,
          providerName: name,
          title,
          tmdbWatchLink: link,
        }),
      }];
    })
  );

  return parseWatchProviders(mapped);
}
