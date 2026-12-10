import { buildWatchProviderUrl, normalizeWatchProviders } from "./watch-providers.ts";

Deno.test("TMDB watch providers map snake_case fields into validated camelCase DTOs", () => {
  const providers = normalizeWatchProviders(
    {
      results: {
        IN: {
          link: "https://www.themoviedb.org/movie/42/watch?locale=IN",
          flatrate: [{
            provider_id: 8,
            provider_name: "Netflix",
            logo_path: "/netflix.jpg",
            display_priority: 1,
          }],
          rent: [{
            provider_id: 3,
            provider_name: "Google Play Movies",
            logo_path: "/google-play.jpg",
            display_priority: 2,
          }],
          buy: [{
            provider_id: 2,
            provider_name: "Apple TV",
            logo_path: "/apple.jpg",
            display_priority: 3,
          }],
        },
      },
    },
    "in",
    "Dune: Part Two",
  );

  if (providers.length !== 3) throw new Error("Expected three provider offers");
  const [subscription, rent, buy] = providers;
  if (subscription?.id !== 8 || subscription?.name !== "Netflix") {
    throw new Error("Subscription provider was not normalized");
  }
  if (subscription?.logoUrl !== "https://image.tmdb.org/t/p/w500/netflix.jpg") {
    throw new Error("Provider logo URL was not normalized");
  }
  if (subscription?.offerType !== "flatrate") {
    throw new Error("Subscription offer type was not preserved");
  }
  if (
    subscription?.watchUrl !== "https://www.netflix.com/search?q=Dune%3A%20Part%20Two"
  ) {
    throw new Error("Provider-specific title search link was not built");
  }
  if (rent?.offerType !== "rent" || buy?.offerType !== "buy") {
    throw new Error("Rent and buy offer types were not preserved");
  }
  if (rent?.watchUrl !== "https://www.themoviedb.org/movie/42/watch?locale=IN") {
    throw new Error("Unknown provider did not retain the regional TMDB fallback");
  }
  if (buy?.watchUrl !== "https://tv.apple.com/search?term=Dune%3A%20Part%20Two") {
    throw new Error("Apple provider deep link was not built");
  }
});

Deno.test("provider deep links use deterministic platform title searches", () => {
  const title = "Spider-Man: No Way Home";
  const encodedTitle = "Spider-Man%3A%20No%20Way%20Home";
  const cases = [
    {
      input: {
        tmdbProviderId: 8,
        providerName: "Netflix",
        title,
        tmdbWatchLink: "https://www.themoviedb.org/movie/42/watch",
      },
      expected: `https://www.netflix.com/search?q=${encodedTitle}`,
    },
    {
      input: {
        tmdbProviderId: 2100,
        providerName: "Amazon Prime Video with Ads",
        title,
        tmdbWatchLink: "https://www.themoviedb.org/movie/42/watch",
      },
      expected: `https://www.primevideo.com/search?phrase=${encodedTitle}`,
    },
    {
      input: {
        tmdbProviderId: 2336,
        providerName: "JioHotstar",
        title,
        tmdbWatchLink: "https://www.themoviedb.org/movie/42/watch",
      },
      expected: `https://www.hotstar.com/in/explore?search_query=${encodedTitle}`,
    },
    {
      input: {
        tmdbProviderId: 350,
        providerName: "Apple TV+",
        title,
        tmdbWatchLink: "https://www.themoviedb.org/movie/42/watch",
      },
      expected: `https://tv.apple.com/search?term=${encodedTitle}`,
    },
    {
      input: {
        tmdbProviderId: 192,
        providerName: "YouTube",
        title,
        tmdbWatchLink: "https://www.themoviedb.org/movie/42/watch",
      },
      expected: `https://www.youtube.com/results?search_query=${encodedTitle}`,
    },
    {
      input: {
        tmdbProviderId: 283,
        providerName: "Crunchyroll",
        title,
        tmdbWatchLink: "https://www.themoviedb.org/movie/42/watch",
      },
      expected: `https://www.crunchyroll.com/search?q=${encodedTitle}`,
    },
    {
      input: {
        tmdbProviderId: 237,
        providerName: "Sony Liv",
        title,
        tmdbWatchLink: "https://www.themoviedb.org/movie/42/watch",
      },
      expected: `https://www.sonyliv.com/search?query=${encodedTitle}`,
    },
    {
      input: {
        tmdbProviderId: 232,
        providerName: "Zee5",
        title,
        tmdbWatchLink: "https://www.themoviedb.org/movie/42/watch",
      },
      expected: `https://www.zee5.com/search?q=${encodedTitle}`,
    },
  ];

  for (const testCase of cases) {
    const actual = buildWatchProviderUrl(testCase.input);
    if (actual !== testCase.expected) {
      throw new Error(`Expected ${testCase.expected}, received ${actual}`);
    }
  }

  const nameFallbacks = [
    {
      providerName: "Amazon Video",
      expected: `https://www.primevideo.com/search?phrase=${encodedTitle}`,
    },
    {
      providerName: "Disney+ Hotstar",
      expected: `https://www.hotstar.com/in/explore?search_query=${encodedTitle}`,
    },
    {
      providerName: "Apple Store",
      expected: `https://tv.apple.com/search?term=${encodedTitle}`,
    },
    {
      providerName: "SonyLIV",
      expected: `https://www.sonyliv.com/search?query=${encodedTitle}`,
    },
  ];
  for (const testCase of nameFallbacks) {
    const actual = buildWatchProviderUrl({
      tmdbProviderId: 9999,
      providerName: testCase.providerName,
      title,
      tmdbWatchLink: "https://www.themoviedb.org/movie/42/watch",
    });
    if (actual !== testCase.expected) {
      throw new Error(`Expected ${testCase.expected}, received ${actual}`);
    }
  }
});

Deno.test("unknown providers fall back to the regional TMDB watch link", () => {
  const fallback = "https://www.themoviedb.org/movie/42/watch?locale=IN";
  const actual = buildWatchProviderUrl({
    tmdbProviderId: 9999,
    providerName: "Regional Streaming Service",
    title: "Dune",
    tmdbWatchLink: fallback,
  });
  if (actual !== fallback) throw new Error("TMDB watch fallback was not preserved");
});

Deno.test("watch provider normalization returns an empty list for an unavailable region", () => {
  const providers = normalizeWatchProviders(
    {
      results: { US: { flatrate: [] } },
    },
    "IN",
    "Dune: Part Two",
  );
  if (providers.length !== 0) throw new Error("Expected no providers for IN");
});
