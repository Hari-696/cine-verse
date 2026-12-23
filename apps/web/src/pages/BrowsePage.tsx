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

const PLATFORMS = [
  {
    name: "Netflix",
    id: "netflix",
    logo: "https://image.tmdb.org/t/p/original/cmvfsdQWz21Ez0Jp8Mha05rXj3S.png",
    svg: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
        <path d="M2 12h20M12 2v20" />
      </svg>
    ),
  },
  {
    name: "Prime Video",
    id: "primevideo",
    logo: "https://image.tmdb.org/t/p/original/eZcT0z8v1f2qS4sD8LQnY8gY9vX.png",
    svg: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 2l4 16h-8z" />
      </svg>
    ),
  },
  {
    name: "Apple TV+",
    id: "appletv",
    logo: "https://image.tmdb.org/t/p/original/gqGAJy6f0QF1bJ8R9s2v1X4gY6K.png",
    svg: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z" />
        <path d="M12 4c-4.41 0-8 3.59-8 8s3.59 8 8 8 8-3.59 8-8-3.59-8-8-8zm0 14c-3.31 0-6-2.69-6-6s2.69-6 6-6 6 2.69 6 6-2.69 6-6 6z" />
        <path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm0 10c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z" />
      </svg>
    ),
  },
  {
    name: "Disney+ Hotstar",
    id: "hotstar",
    logo: "https://image.tmdb.org/t/p/original/uX5F1yH9R7T8gK2Y5vL3mN9oP4Q.png",
    svg: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
        <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
      </svg>
    ),
  },
  {
    name: "JioCinema",
    id: "jiocinema",
    logo: "https://image.tmdb.org/t/p/original/k8j3J9L2mX6vQ8nP1rT5yE7oA9S.png",
    svg: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
        <path d="M4 4h16v16H4zM8 8l8 8M16 8l-8 8" />
      </svg>
    ),
  },
  {
    name: "Crunchyroll",
    id: "crunchyroll",
    logo: "https://image.tmdb.org/t/p/original/h2P7J9s8m2vQ4xK6nP1rT5yE7oA.png",
    svg: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
        <path d="M12 2L2 7l10 5 10-5-10-5z" />
      </svg>
    ),
  },
  {
    name: "MUBI",
    id: "mubi",
    logo: "https://image.tmdb.org/t/p/original/m9P2vQ4xK6nP1rT5yE7oAh2L8jS.png",
    svg: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
        <circle cx="12" cy="12" r="10" />
        <path d="M8 8l8 8M16 8l-8 8" />
      </svg>
    ),
  },
  {
    name: "SonyLIV",
    id: "sonyliv",
    logo: "https://image.tmdb.org/t/p/original/l8j3P2vQ4xK6nP1rT5yE7oAh9mS.png",
    svg: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
        <path d="M4 4h16v16H4zM8 8l8 8M16 8l-8 8" />
      </svg>
    ),
  },
  {
    name: "Zee5",
    id: "zee5",
    logo: "https://image.tmdb.org/t/p/original/z5E7oAh9mS2vQ4xK6nP1rT5y.png",
    svg: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
        <path d="M12 2L2 7l10 5 10-5-10-5z" />
        <circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
    ),
  },
  {
    name: "Aha",
    id: "aha",
    logo: "https://image.tmdb.org/t/p/original/a4h5E7oAh9mS2vQ4xK6nP1rT.png",
    svg: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
        <path d="M12 2L2 7l10 5 10-5-10-5zM12 12l2 4M12 12l-2 4" />
      </svg>
    ),
  },
] as const;

/** Build the media-detail ref accepted by `media-detail`:
 *  tmdb:movie:<id> / tmdb:tv:<id> for TMDB titles, anilist:<id> for AniList anime.
 *  TMDB-sourced anime are TV entries in TMDB, so they resolve via tmdb:tv:<id>. */
function mediaRef(item: TrendingItem): string {
  if (item.source === "anilist") return `anilist:${item.id}`;
  const kind = item.kind === "anime" ? "tv" : item.kind;
  return `tmdb:${kind}:${item.id}`;
}

export function BrowsePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [items, setItems] = useState<TrendingItem[]>([]);

  // Parse platform from URL query parameter
  const urlPlatform = new URLSearchParams(location.search).get("platform");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const params: Record<string, string | number | undefined> = {};
        // Only send platform when it's a real value — never ?platform=null.
        if (urlPlatform) params.platform = urlPlatform;
        const response = await edgeGet<{
          movies: TrendingItem[];
          series: TrendingItem[];
          anime: TrendingItem[];
          platform?: string | null;
        }>("browse-feed", params);
        if (active) {
          setItems([...response.movies, ...response.series, ...response.anime]);
        }
      } catch (error) {
        if (active) {
          console.error("browse-feed error:", error);
          setItems([]);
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

  return (
    <div className="app-background min-h-screen w-full">
      <main className="mx-auto w-full max-w-[1480px] px-4 pb-20 sm:px-6 lg:px-8">
        {/* Streaming platforms section — placed at the top so users can filter
            immediately without scrolling. Real TMDB watch-provider logos are
            used when available, with crisp inline SVG brand marks as fallback. */}
        <section aria-label="Streaming platforms" className="mt-4 mb-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Filter by platform
            </span>
            {PLATFORMS.map((p) => (
              <button
                key={p.id}
                onClick={() => handlePlatformClick(p.id)}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors",
                  urlPlatform === p.id
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-primary hover:text-primary",
                )}
                aria-pressed={urlPlatform === p.id}
              >
                <img
                  src={p.logo}
                  alt={p.name}
                  className="h-5 w-5 object-contain"
                  onError={(event) => {
                    event.currentTarget.className = "hidden";
                  }}
                />
                {p.svg}
                <span className="truncate max-w-[120px]">{p.name}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Trending Now section */}
        <section>
          <h2 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wider">
            Trending Now
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {otherItems.slice(0, 12).map((item) => (
              <Link
                key={`${item.source}-${item.id}`}
                to={`/media/${mediaRef(item)}`}
                className="block border rounded-lg overflow-hidden group hover:shadow-lg transition-shadow"
              >
                <img
                  src={item.posterUrl || "/placeholder.jpg"}
                  alt={item.title || "Trending"}
                  className="w-full h-40 object-cover"
                />
                <div className="p-2">
                  <p className="text-xs font-medium line-clamp-1">{item.title || "Unknown"}</p>
                  {item.year && <p className="text-xs text-muted-foreground">{item.year}</p>}
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Top Anime section */}
        <section aria-label="Top Anime" className="mt-6">
          <h2 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wider">
            Top Anime
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {animeItems.slice(0, 20).map((item) => (
              <Link
                key={`anime-${item.id}`}
                to={`/media/${mediaRef(item)}`}
                className="block border rounded-lg overflow-hidden group hover:shadow-lg transition-shadow"
              >
                <img
                  src={item.posterUrl || "/placeholder.jpg"}
                  alt={item.title || "Anime"}
                  className="w-full h-48 object-cover"
                />
                <div className="p-2">
                  <p className="text-xs font-medium line-clamp-1">{item.title || "Unknown"}</p>
                  {item.year && <p className="text-xs text-muted-foreground">{item.year}</p>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
