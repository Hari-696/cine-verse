import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import React from "react";
import { AbhinayamLogo } from "../components/AbhinayamLogo";
import { ProfileDropdown } from "../components/hud/ProfileDropdown";
import { edgeGet } from "../lib/edge";

interface TrendingItem {
  id: number;
  title: string | null;
  posterUrl: string | null;
  year: number | null;
  rating: number | null;
  kind: "movie" | "tv" | "anime";
  country: string | null;
}

const PLATFORMS = [
  { name: "Netflix", id: "netflix" },
  { name: "Prime Video", id: "primevideo" },
  { name: "Apple TV+", id: "appletv" },
  { name: "Disney+ Hotstar", id: "hotstar" },
  { name: "JioCinema", id: "jiocinema" },
  { name: "Crunchyroll", id: "crunchyroll" },
  { name: "MUBI", id: "mubi" },
  { name: "SonyLIV", id: "sonyliv" },
  { name: "Zee5", id: "zee5" },
  { name: "Aha", id: "aha" },
];

export function BrowsePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [items, setItems] = React.useState<TrendingItem[]>([]);
  const [platform, setPlatform] = React.useState<string | null>(null);

  // Parse platform from URL query parameter
  const urlPlatform = new URLSearchParams(location.search).get("platform");

  // Function to fetch browse feed
  async function fetchBrowseFeed() {
    try {
      const response = await edgeGet<{
        movies: TrendingItem[];
        series: TrendingItem[];
        anime: TrendingItem[];
      }>("browse-feed", {
        platform,
      } as Record<string, string | number | undefined>);
      setItems([...response.movies, ...response.series, ...response.anime]);
    } catch (error) {
      console.error("browse-feed error:", error);
      setItems([]);
    }
  }

  useEffect(() => {
    // Set platform state from URL
    if (urlPlatform !== null) {
      setPlatform(urlPlatform); // eslint-disable-line react-hooks/exhaustive-deps
    }
    // Fetch browse feed
    fetchBrowseFeed();
  }, [urlPlatform, fetchBrowseFeed]);

  // Split items by kind for section rendering
  const animeItems = items.filter((item) => item.kind === "anime");
  const otherItems = items.filter((item) => item.kind !== "anime");

  const handlePlatformClick = (id: string) => {
    // Update URL query parameter
    const search = new URLSearchParams(location.search);
    if (platform === id) {
      search.delete("platform");
      setPlatform(null);
    } else {
      search.set("platform", id);
      setPlatform(id);
    }
    navigate(`?${search.toString()}`, { replace: true });
  };

  return (
    <div className="app-background min-h-screen w-full">
      <header className="sticky top-0 z-40 w-full border-b border-border bg-[var(--glass-bg)] backdrop-blur-md">
        <div className="mx-auto flex h-[72px] w-full max-w-[1480px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/" className="flex shrink-0 items-center" aria-label="Abhinayam home">
              <span className="min-[420px]:hidden">
                <AbhinayamLogo variant="icon" className="h-8 w-8" />
              </span>
              <span className="hidden min-[420px]:block">
                <AbhinayamLogo variant="full" className="h-7 w-auto" />
              </span>
            </Link>
            <span aria-hidden="true" className="h-5 w-px shrink-0 bg-[var(--border)]" />
            <Link to="/" className="truncate rounded-lg px-2 py-1 text-sm font-medium text-muted-foreground">
              Globe
            </Link>
          </div>
          <ProfileDropdown />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1480px] px-4 pb-20 sm:px-6 lg:px-8">
        {/* Trending Now section */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="mb-0 text-sm font-medium text-muted-foreground uppercase tracking-wider">
              Trending Now
            </h2>
            <div className="h-px bg-gradient-to-br from-gray-600/30 to-gray-400/30 scrim"></div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {otherItems.slice(0, 12).map((item) => (
              <div
                key={item.id}
                className="border rounded-lg overflow-hidden group hover:shadow-lg transition-shadow poster-card"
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
              </div>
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
              <div
                key={item.id}
                className="border rounded-lg overflow-hidden group hover:shadow-lg transition-shadow anime-card"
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
              </div>
            ))}
          </div>
        </section>
      </main>
      <section aria-label="Streaming platforms" className="mt-8">
        <h2 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wider">
          Streaming platforms in your catalog
        </h2>
        <div className="flex flex-wrap gap-2">
          {PLATFORMS.map((p) => (
            <button
              key={p.id}
              onClick={() => handlePlatformClick(p.id)}
              className={`
                rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors
                border-${p.id}-600/30 bg-${p.id}-600/10 text-${p.id}-600
                hover:border-${p.id}-500 hover:text-${p.id}-500
              `}
              aria-pressed={platform === p.id}
            >
              {p.name}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}