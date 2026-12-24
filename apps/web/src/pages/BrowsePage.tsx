import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { edgeGet } from "../lib/edge";
import { cn } from "@/lib/utils";

interface TrendingItem {
  id: number;
  title: string | null;
  posterUrl: string | null;
  year: number | null;
  rating: number | null;
  kind: "movie" | "tv" | "anime";
  country: string | null;
  source: "tmdb" | "anilist";
}

interface PlatformItem {
  slug: string;
  name: string;
  providerId: number;
  logoUrl: string | null;
}

interface BrowseFeedResponse {
  movies: TrendingItem[];
  series: TrendingItem[];
  anime: TrendingItem[];
  platform?: string | null;
  platforms: PlatformItem[];
}

// Local platform metadata (id + inline SVG brand mark). The real logo URL is
// resolved from browse-feed (fetched from TMDB's /watch/providers) so the
// frontend never hardcodes an invalid logo path.
const PLATFORMS = [
  { name: "Netflix", id: "netflix", providerId: 8 },
  { name: "Prime Video", id: "primevideo", providerId: 119 },
  { name: "Apple TV+", id: "appletv", providerId: 350 },
  { name: "Disney+ Hotstar", id: "hotstar", providerId: 122 },
  { name: "JioCinema", id: "jiocinema", providerId: 220 },
  { name: "Crunchyroll", id: "crunchyroll", providerId: 283 },
  { name: "MUBI", id: "mubi", providerId: 11 },
  { name: "SonyLIV", id: "sonyliv", providerId: 237 },
  { name: "Zee5", id: "zee5", providerId: 232 },
  { name: "Aha", id: "aha", providerId: 532 },
] as const;

function platformSvg(id: string): React.ReactNode {
  switch (id) {
    case "netflix":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
          <path d="M2 12h20M12 2v20" />
        </svg>
      );
    case "primevideo":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 2l4 16h-8z" />
        </svg>
      );
    case "appletv":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z" />
          <path d="M12 4c-4.41 0-8 3.59-8 8s3.59 8 8 8 8-3.59 8-8-3.59-8-8-8zm0 14c-3.31 0-6-2.69-6-6s2.69-6 6-6 6 2.69 6 6-2.69 6-6 6z" />
          <path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm0 10c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z" />
        </svg>
      );
    case "hotstar":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
          <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
        </svg>
      );
    case "jiocinema":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
          <path d="M4 4h16v16H4zM8 8l8 8M16 8l-8 8" />
        </svg>
      );
    case "crunchyroll":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
        </svg>
      );
    case "mubi":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
          <circle cx="12" cy="12" r="10" />
          <path d="M8 8l8 8M16 8l-8 8" />
        </svg>
      );
    case "sonyliv":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
          <path d="M4 4h16v16H4zM8 8l8 8M16 8l-8 8" />
        </svg>
      );
    case "zee5":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case "aha":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
          <path d="M12 2L2 7l10 5 10-5-10-5zM12 12l2 4M12 12l-2 4" />
        </svg>
      );
    default:
      return null;
  }
}

/** Build the media-detail ref accepted by `media-detail`:
 *  tmdb:movie:<id> / tmdb:tv:<id> for TMDB titles, anilist:<id> for AniList anime.
 *  TMDB-sourced anime are TV entries in TMDB, so they resolve via tmdb:tv:<id>. */
function mediaRef(item: TrendingItem): string {
  if (item.source === "anilist") return `anilist:${item.id}`;
  const kind = item.kind === "anime" ? "tv" : item.kind;
  return `tmdb:${kind}:${item.id}`;
}

// Dedupe concurrent browse-feed requests per platform. React StrictMode mounts
// effects twice in development, which otherwise fires two identical requests
// and lets a stale response race the user's platform selection.
const inflightBrowseFeeds = new Map<string, Promise<BrowseFeedResponse>>();

function fetchBrowseFeed(platform: string | null): Promise<BrowseFeedResponse> {
  const key = platform ?? "";
  const existing = inflightBrowseFeeds.get(key);
  if (existing) return existing;
  const params: Record<string, string | number | undefined> = {};
  // Only send platform when it's a real value — never ?platform=null.
  if (platform) params.platform = platform;
  const request = edgeGet<BrowseFeedResponse>("browse-feed", params).finally(() => {
    inflightBrowseFeeds.delete(key);
  });
  inflightBrowseFeeds.set(key, request);
  return request;
}

export function BrowsePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [items, setItems] = useState<TrendingItem[]>([]);
  // Real TMDB watch-provider logos keyed by slug, resolved from browse-feed.
  const [platforms, setPlatforms] = useState<Map<string, PlatformItem>>(
    new Map(),
  );

  // Parse platform from URL query parameter
  const urlPlatform = new URLSearchParams(location.search).get("platform");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetchBrowseFeed(urlPlatform);
        if (active) {
          setItems([...response.movies, ...response.series, ...response.anime]);
          const bySlug = new Map<string, PlatformItem>();
          for (const p of response.platforms ?? []) {
            bySlug.set(p.slug, p);
          }
          setPlatforms(bySlug);
        }
      } catch (error) {
        if (active) {
          console.error("browse-feed error:", error);
          setItems([]);
          setPlatforms(new Map());
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [urlPlatform]);

  // Scroll to the top whenever the platform filter changes so the user
  // immediately sees the filtered titles.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [urlPlatform]);

  // Split items by kind for section rendering
  const animeItems = items.filter((item) => item.kind === "anime");
  const otherItems = items.filter((item) => item.kind !== "anime");

  const handlePlatformClick = (id: string) => {
    // Update URL query parameter
    const search = new URLSearchParams(location.search);
    if (urlPlatform === id) {
      search.delete("platform");
    } else {
      search.set("platform", id);
    }
    navigate(`?${search.toString()}`, { replace: true });
  };

  // Merge local metadata with browse-feed logo URLs. Falls back to the local
  // entry (name/id) when browse-feed has no logo for a slug.
  const platformButtons = PLATFORMS.map((p) => {
    const server = platforms.get(p.id);
    const logoUrl = server?.logoUrl ?? null;
    return { ...p, logoUrl };
  });

  return (
    <div className="app-background min-h-screen w-full">
      <main className="mx-auto w-full max-w-[1480px] px-4 pb-20 sm:px-6 lg:px-8">
        <h1 className="mt-4 mb-4 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Browse
        </h1>
        {/* Streaming platforms section — placed at the top so users can filter
            immediately without scrolling. Real TMDB watch-provider logos come
            from browse-feed; inline SVG brand marks are the fallback. */}
        <section aria-label="Streaming platforms" className="mt-4 mb-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Filter by platform
            </span>
            {platformButtons.map((p) => (
              <button
                key={p.id}
                onClick={() => handlePlatformClick(p.id)}
                className={cn(
                  "flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-medium transition-colors",
                  urlPlatform === p.id
                    ? "border-primary bg-primary/10 text-primary"
                    : "text-muted-foreground hover:border-primary hover:text-primary",
                )}
                aria-pressed={urlPlatform === p.id}
              >
                {p.logoUrl ? (
                  <img
                    src={p.logoUrl}
                    alt={p.name}
                    className="h-5 w-5 object-contain"
                    onError={(event) => {
                      event.currentTarget.className = "hidden";
                    }}
                  />
                ) : (
                  platformSvg(p.id)
                )}
                <span className="truncate max-w-[120px]">{p.name}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Trending Now section */}
        <section>
          <h2 className="mb-3 text-xl font-semibold text-foreground sm:text-2xl">
            Trending Now
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {otherItems.slice(0, 12).map((item) => (
              <Link
                key={`${item.source}-${item.id}`}
                to={`/media/${mediaRef(item)}`}
                className="block border border-border bg-card text-card-foreground rounded-lg overflow-hidden group hover:shadow-lg transition-shadow"
              >
                <img
                  src={item.posterUrl || "/placeholder.jpg"}
                  alt={item.title || "Trending"}
                  className="w-full h-40 object-cover"
                />
                <div className="p-3">
                  <p className="text-sm font-semibold text-foreground line-clamp-2">{item.title || "Unknown"}</p>
                  {item.year && <p className="mt-1 text-xs text-muted-foreground">{item.year}</p>}
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Top Anime section */}
        <section aria-label="Top Anime" className="mt-8">
          <h2 className="mb-3 text-xl font-semibold text-foreground sm:text-2xl">
            Top Anime
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {animeItems.slice(0, 20).map((item) => (
              <Link
                key={`anime-${item.id}`}
                to={`/media/${mediaRef(item)}`}
                className="block border border-border bg-card text-card-foreground rounded-lg overflow-hidden group hover:shadow-lg transition-shadow"
              >
                <img
                  src={item.posterUrl || "/placeholder.jpg"}
                  alt={item.title || "Anime"}
                  className="w-full h-48 object-cover"
                />
                <div className="p-3">
                  <p className="text-sm font-semibold text-foreground line-clamp-2">{item.title || "Unknown"}</p>
                  {item.year && <p className="mt-1 text-xs text-muted-foreground">{item.year}</p>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
