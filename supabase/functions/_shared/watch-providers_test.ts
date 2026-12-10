import { normalizeWatchProviders } from "./watch-providers.ts";

Deno.test("TMDB watch providers map snake_case fields into validated camelCase DTOs", () => {
  const providers = normalizeWatchProviders({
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
          provider_name: "Apple TV",
          logo_path: "/apple.jpg",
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
  }, "in");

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
  if (subscription?.watchUrl !== "https://www.themoviedb.org/movie/42/watch?locale=IN") {
    throw new Error("Regional TMDB watch link was not preserved");
  }
  if (rent?.offerType !== "rent" || buy?.offerType !== "buy") {
    throw new Error("Rent and buy offer types were not preserved");
  }
});

Deno.test("watch provider normalization returns an empty list for an unavailable region", () => {
  const providers = normalizeWatchProviders({
    results: { US: { flatrate: [] } },
  }, "IN");
  if (providers.length !== 0) throw new Error("Expected no providers for IN");
});
