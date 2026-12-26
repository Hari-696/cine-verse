import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { edgeGet } from "../lib/edge";
import { TiltCascadeCarousel } from "../components/ui/tilt-cascade-carousel";
import ScrySearch, { CINE_SCRY_SKINS } from "../components/ui/scry-flip-search-bar";
import { useTheme } from "../lib/theme";
import { FilterBar } from "../components/ui/filter-token-bar";
import type {
  FilterFieldDef,
  FilterOperatorDef,
  FilterOption,
  FilterSegment,
} from "../components/ui/filter-token-bar";
import {
  DEFAULT_FIELDS,
  DEFAULT_OPERATORS,
  newSegment,
} from "../components/ui/filter-token-bar";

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

const GENRE_OPTIONS: FilterOption[] = [
  { value: "28", label: "Action" },
  { value: "35", label: "Comedy" },
  { value: "18", label: "Drama" },
  { value: "27", label: "Horror" },
  { value: "878", label: "Sci-Fi" },
  { value: "10749", label: "Romance" },
  { value: "16", label: "Animation" },
  { value: "anime", label: "Anime" },
];

const PLATFORM_OPTIONS: FilterOption[] = PLATFORMS.map((p) => ({ value: p.id, label: p.name }));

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

  const initialFilters: FilterSegment[] = [];
  if (urlType && urlType !== "all") {
    initialFilters.push({
      id: "type",
      field: { key: "type", label: "Media Type", options: TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label })) },
      operator: { key: "is", label: "is" },
      values: [urlType],
    });
  }
  if (urlGenre) {
    initialFilters.push({
      id: "genre",
      field: { key: "genre", label: "Genre", options: GENRE_OPTIONS },
      operator: { key: "is", label: "is" },
      values: [urlGenre],
    });
  }
  if (urlSort && urlSort !== "trending") {
    initialFilters.push({
      id: "sort",
      field: { key: "sort", label: "Sort", options: SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label })) },
      operator: { key: "is", label: "is" },
      values: [urlSort],
    });
  }
  if (urlPlatform) {
    initialFilters.push({
      id: "platform",
      field: { key: "platform", label: "Platform", options: PLATFORM_OPTIONS },
      operator: { key: "is", label: "is" },
      values: [urlPlatform],
    });
  }

  const [browseFilters, setBrowseFilters] = useState<FilterSegment[]>(
    initialFilters.length ? initialFilters : [newSegment([...DEFAULT_FIELDS], [...DEFAULT_OPERATORS])],
  );

  const browseFields: FilterFieldDef[] = useMemo(
    () => [
      { key: "type", label: "Media Type", options: TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label })) },
      { key: "genre", label: "Genre", options: GENRE_OPTIONS },
      { key: "sort", label: "Sort", options: SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label })) },
      { key: "platform", label: "Platform", options: PLATFORM_OPTIONS },
    ],
    [],
  );

  const browseOperators: FilterOperatorDef[] = useMemo(
    () => [{ key: "is", label: "is" }, { key: "is_any_of", label: "is any of", multiple: true }, { key: "is_not", label: "is not" }],
    [],
  );

  const type = (browseFilters.find((f) => f.field.key === "type")?.values[0] ?? "all") as BrowseType | null;
  const genre = browseFilters.find((f) => f.field.key === "genre")?.values[0] ?? null;
  const sort = (browseFilters.find((f) => f.field.key === "sort")?.values[0] ?? "trending") as BrowseSort | null;
  const platform = browseFilters.find((f) => f.field.key === "platform")?.values[0] ?? null;

  const fetchFeed = useCallback(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetchBrowseFeed({
          platform,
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
  }, [platform, type, genre, sort]);

  useEffect(() => {
    fetchFeed();
  }, [fetchFeed]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [platform, type, genre, sort]);

  const normalizedSearch = debouncedSearch.trim().toLowerCase();
  const matchingItems = normalizedSearch
    ? items.filter((item) => (item.title ?? "").toLowerCase().includes(normalizedSearch))
    : items;
  const animeItems = matchingItems.filter((item) => item.kind === "anime");
  const otherItems = matchingItems.filter((item) => item.kind !== "anime");
  const filteredByType =
    type === "all" ? matchingItems : matchingItems.filter((item) => item.kind === type);

  const activeFilters = [
    type !== "all" && `type=${type}`,
    genre && `genre=${genre}`,
    sort !== "trending" && `sort=${sort}`,
    platform && `platform=${platform}`,
    debouncedSearch.trim() && `q=${debouncedSearch.trim()}`,
  ].filter(Boolean);

  const handleBrowseFiltersChange = useCallback(
    (next: FilterSegment[]) => {
      setBrowseFilters(next);
      const params = new URLSearchParams(location.search);
      const typeSeg = next.find((f) => f.field.key === "type");
      const genreSeg = next.find((f) => f.field.key === "genre");
      const sortSeg = next.find((f) => f.field.key === "sort");
      const platSeg = next.find((f) => f.field.key === "platform");

      const typeVal = typeSeg?.values[0];
      if (typeVal && typeVal !== "all") params.set("type", typeVal);
      else params.delete("type");

      const genreVal = genreSeg?.values[0];
      if (genreVal) params.set("genre", genreVal);
      else params.delete("genre");

      const sortVal = sortSeg?.values[0];
      if (sortVal && sortVal !== "trending") params.set("sort", sortVal);
      else params.delete("sort");

      const platVal = platSeg?.values[0];
      if (platVal) params.set("platform", platVal);
      else params.delete("platform");

      navigate(`?${params.toString()}`, { replace: true });
    },
    [location.search, navigate],
  );

  const handleResetBrowseFilters = useCallback(() => {
    setSearchQuery("");
    setDebouncedSearch("");
    setScryResetKey((k) => k + 1);
    setBrowseFilters([newSegment([...browseFields], [...browseOperators])]);
    navigate("?", { replace: true });
  }, [browseFields, browseOperators, navigate]);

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
          <FilterBar
            fields={browseFields}
            operators={browseOperators}
            filters={browseFilters}
            onChange={handleBrowseFiltersChange}
            onClear={handleResetBrowseFilters}
            addLabel="Add filter"
            clearLabel="Clear filters"
            maxSegments={6}
          />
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
