import React, { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { edgeGet } from "../lib/edge";
import { cn } from "@/lib/utils";
import { TiltCascadeCarousel } from "../components/ui/tilt-cascade-carousel";
import { X } from "lucide-react";
import { AppCombobox } from "../components/ui/combobox";
import ScrySearch, { CINE_SCRY_SKINS } from "../components/ui/scry-flip-search-bar";
import { useTheme } from "../lib/theme";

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
  type?: string | null;
  genre?: string | null;
  sort?: string | null;
}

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

type BrowseType = "all" | "movie" | "tv" | "anime";
type BrowseSort = "trending" | "top_rated" | "newest";

const TYPE_OPTIONS: { value: BrowseType; label: string }[] = [
  { value: "all", label: "All" },
  { value: "movie", label: "Movies" },
  { value: "tv", label: "Series" },
  { value: "anime", label: "Anime" },
];

const SORT_OPTIONS: { value: BrowseSort; label: string }[] = [
  { value: "trending", label: "Trending" },
  { value: "top_rated", label: "Top Rated" },
  { value: "newest", label: "Newest" },
];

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
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8-8z" />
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

function mediaRef(item: TrendingItem): string {
  if (item.source === "anilist") return `anilist:${item.id}`;
  const kind = item.kind === "anime" ? "tv" : item.kind;
  return `tmdb:${kind}:${item.id}`;
}

const inflightBrowseFeeds = new Map<string, Promise<BrowseFeedResponse>>();

function fetchBrowseFeed(params: {
  platform?: string | null;
  type?: BrowseType | null;
  genre?: string | null;
  sort?: BrowseSort | null;
}): Promise<BrowseFeedResponse> {
  const key = JSON.stringify(params);
  const existing = inflightBrowseFeeds.get(key);
  if (existing) return existing;
  const query: Record<string, string | number | undefined> = {};
  if (params.platform) query.platform = params.platform;
  if (params.type) query.type = params.type;
  if (params.genre) query.genre = params.genre;
  if (params.sort) query.sort = params.sort;
  const request = edgeGet<BrowseFeedResponse>("browse-feed", query).finally(() => {
    inflightBrowseFeeds.delete(key);
  });
  inflightBrowseFeeds.set(key, request);
  return request;
}

export function BrowsePage() {
  const { theme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [items, setItems] = useState<TrendingItem[]>([]);
  const [platforms, setPlatforms] = useState<Map<string, PlatformItem>>(
    new Map(),
  );

  const search = new URLSearchParams(location.search);
  const urlPlatform = search.get("platform") ?? null;
  const urlType = search.get("type") as BrowseType | null;
  const urlGenre = search.get("genre") ?? null;
  const urlSort = search.get("sort") as BrowseSort | null;
  const urlQuery = search.get("q") ?? "";

  const [searchQuery, setSearchQuery] = useState(urlQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(urlQuery);
  const [scryResetKey, setScryResetKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const type = urlType ?? "all";
  const genre = urlGenre;
  const sort = urlSort ?? "trending";

  const fetchFeed = useCallback(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetchBrowseFeed({
          platform: urlPlatform,
          type,
          genre,
          sort,
        });
        if (active) {
          setItems([
            ...response.movies,
            ...response.series,
            ...response.anime,
          ]);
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
  }, [urlPlatform, type, genre, sort]);

  useEffect(() => {
    fetchFeed();
  }, [fetchFeed]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [urlPlatform, type, genre, sort]);

  const normalizedSearch = debouncedSearch.trim().toLowerCase();
  const matchingItems = normalizedSearch
    ? items.filter((item) => (item.title ?? "").toLowerCase().includes(normalizedSearch))
    : items;
  const animeItems = matchingItems.filter((item) => item.kind === "anime");
  const otherItems = matchingItems.filter((item) => item.kind !== "anime");
  const filteredByType =
    type === "all" ? matchingItems : matchingItems.filter((item) => item.kind === type);

  const handlePlatformClick = (id: string) => {
    const next = new URLSearchParams(location.search);
    if (urlPlatform === id) {
      next.delete("platform");
    } else {
      next.set("platform", id);
    }
    navigate(`?${next.toString()}`, { replace: true });
  };

  const handleTypeChange = (value: string) => {
    const next = new URLSearchParams(location.search);
    next.set("type", value as BrowseType);
    // Clear platform when switching media type so filters don't conflict.
    next.delete("platform");
    navigate(`?${next.toString()}`, { replace: true });
  };

  const handleGenreChange = (value: string) => {
    const next = new URLSearchParams(location.search);
    if (value === "") next.delete("genre");
    else next.set("genre", value);
    navigate(`?${next.toString()}`, { replace: true });
  };

  const handleSortChange = (value: string) => {
    const next = new URLSearchParams(location.search);
    next.set("sort", value as BrowseSort);
    navigate(`?${next.toString()}`, { replace: true });
  };

  const activeFilters = [
    type !== "all" && `type=${type}`,
    genre && `genre=${genre}`,
    sort !== "trending" && `sort=${sort}`,
    urlPlatform && `platform=${urlPlatform}`,
    debouncedSearch.trim() && `q=${debouncedSearch.trim()}`,
  ].filter(Boolean);

  const handleResetFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setScryResetKey((k) => k + 1);
    navigate("?", { replace: true });
  };

  const platformButtons = PLATFORMS.map((p) => {
    const server = platforms.get(p.id);
    const logoUrl = server?.logoUrl ?? null;
    return { ...p, logoUrl };
  });

  return (
    <div className="app-background min-h-screen w-full">
      <main className="mx-auto w-full max-w-[1480px] px-4 pb-20 sm:px-6 lg:px-8">
        <div className="mt-4 mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Browse
          </h1>
          <div className="w-full sm:w-auto sm:min-w-[260px]">
            <ScrySearch
              key={scryResetKey}
              size={48}
              showEcho={false}
              skin={CINE_SCRY_SKINS[theme]}
              placeholder="Filter titles…"
              label="Filter browse titles"
              onQueryChange={setSearchQuery}
              onSearch={(q) => {
                setSearchQuery(q);
                setDebouncedSearch(q);
                const next = new URLSearchParams(location.search);
                if (q) next.set("q", q);
                else next.delete("q");
                navigate(`?${next.toString()}`, { replace: true });
              }}
              className="sm:justify-items-end"
            />
          </div>
        </div>
        {/* Filter controls: type, genre, sort, platform */}
        <section aria-label="Browse filters" className="mt-4 mb-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Filter
            </span>
            <AppCombobox
              id="browse-type-filter"
              items={TYPE_OPTIONS.map((o) => ({ label: o.label, value: o.value }))}
              value={type}
              onValueChange={handleTypeChange}
              placeholder="Media type"
              searchable
            />
            <AppCombobox
              id="browse-sort-filter"
              items={SORT_OPTIONS.map((o) => ({ label: o.label, value: o.value }))}
              value={sort}
              onValueChange={handleSortChange}
              placeholder="Sort"
              searchable
            />
            <AppCombobox
              id="browse-genre-filter"
              items={[
                { label: "Any", value: "" },
                { label: "Action", value: "28" },
                { label: "Comedy", value: "35" },
                { label: "Drama", value: "18" },
                { label: "Horror", value: "27" },
                { label: "Sci-Fi", value: "878" },
                { label: "Romance", value: "10749" },
                { label: "Animation", value: "16" },
                { label: "Anime", value: "anime" },
              ]}
              value={genre ?? ""}
              onValueChange={handleGenreChange}
              placeholder="Genre"
              searchable
            />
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
            {activeFilters.length > 0 && (
              <button
                onClick={handleResetFilters}
                className="flex items-center gap-1.5 rounded-xl border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/20"
              >
                <X className="h-4 w-4" /> Reset filters
              </button>
            )}
          </div>
          {activeFilters.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Active: {activeFilters.join(", ")}
            </p>
          )}
        </section>

        {/* Featured Spotlight Carousel */}
        <section className="mb-8">
          <h2 className="mb-3 text-xl font-semibold text-foreground sm:text-2xl">
            Featured Spotlight
          </h2>
          <TiltCascadeCarousel
            items={filteredByType.slice(0, 10).map((item) => ({
              id: item.id,
              title: item.title,
              caption: `${item.year ? `${item.year} · ` : ""}${item.kind.toUpperCase()}`,
              src: item.posterUrl,
              badge: item.kind,
            }))}
            height="380px"
            slideSize="clamp(150px, 32vw, 230px)"
            loop={true}
            background="transparent"
            ariaLabel="Featured titles carousel"
            onSelect={(item) => {
              const fullItem = filteredByType.find((i) => i.id === item.id);
              if (fullItem) {
                navigate(`/media/${mediaRef(fullItem)}`);
              }
            }}
          />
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
