"use client";

import {
  useCallback,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactElement } from "react";
import {
  parseAsFloat,
  parseAsInteger,
  parseAsString,
  useQueryState,
} from "nuqs";
import { RotateCcw } from "lucide-react";

import { cn } from "@/lib/utils";
import { countryCoordsForCode, COUNTRY_CODES, COUNTRY_COORDS } from "@/data/countryCoords";
import { Button } from "@/components/ui/button";
import { LiquidButton } from "@/components/ui/liquid-glass-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import {
  Drawer,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
} from "@/components/ui/drawer";

import type { GlobeDot } from "./globeDots";

/**
 * Globe filter drawer — the filter panel behind the globe homepage's
 * bottom-dock Filter button. Filter state lives in the URL query string via
 * nuqs (`yearMin`, `yearMax`, `ratingMin`, `ratingMax`, `country`) so the
 * globe, the badge counts, and this drawer all read one shared state.
 *
 * Sections: a release-year histogram + dual-thumb slider with min/max inputs
 * (adapted from the registry price-slider pattern, currency labels removed),
 * a rating dual-thumb slider with a live output, and country-of-origin quick
 * facet chips derived from the loaded dots (the honest facet available on
 * `GlobeDot` — dots carry no genre or vote-count fields).
 */

// ── Public filter state API ─────────────────────────────────────────────────

export interface GlobeFilterParams {
  yearMin: number | null;
  yearMax: number | null;
  ratingMin: number | null;
  ratingMax: number | null;
  /** ISO-3166 alpha-2, uppercase; null = all countries. */
  country: string | null;
}

/** Rating scale bounds shared by the slider, setters, and filters. */
const RATING_FLOOR = 0;
const RATING_CEIL = 10;

/**
 * Apply the active globe filters to a set of dots. All active filters AND
 * together; a dot with a null year/rating is excluded while the matching
 * filter is active. With no active filters the input array is returned
 * unchanged.
 */
export function filterDotsByGlobeFilters(
  dots: GlobeDot[],
  filters: GlobeFilterParams,
): GlobeDot[] {
  const { yearMin, yearMax, ratingMin, ratingMax, country } = filters;
  if (
    yearMin === null &&
    yearMax === null &&
    ratingMin === null &&
    ratingMax === null &&
    country === null
  ) {
    return dots;
  }
  const countryFilter = country === null ? null : country.trim().toUpperCase();
  return dots.filter((dot) => {
    if (yearMin !== null && (dot.year === null || dot.year < yearMin)) {
      return false;
    }
    if (yearMax !== null && (dot.year === null || dot.year > yearMax)) {
      return false;
    }
    if (ratingMin !== null && (dot.rating === null || dot.rating < ratingMin)) {
      return false;
    }
    if (ratingMax !== null && (dot.rating === null || dot.rating > ratingMax)) {
      return false;
    }
    if (
      countryFilter !== null &&
      countryFilter !== "" &&
      dot.countryCode.trim().toUpperCase() !== countryFilter
    ) {
      return false;
    }
    return true;
  });
}

/**
 * URL-backed globe filter state. Each setter normalizes toward "no
 * constraint" so the URL stays clean: null clears the key, rating bounds at
 * the extremes of the 0–10 scale (0 / 10) collapse to null, and country
 * codes are trimmed + uppercased (blank collapses to null). Year bounds have
 * no data-independent "no constraint" value, so callers (the drawer) map
 * full data-range selections to null.
 */
export function useGlobeFilterParams(): {
  filters: GlobeFilterParams;
  setYearMin: (value: number | null) => void;
  setYearMax: (value: number | null) => void;
  setRatingMin: (value: number | null) => void;
  setRatingMax: (value: number | null) => void;
  setCountry: (value: string | null) => void;
  resetFilters: () => void;
  activeFilterCount: number;
} {
  const [yearMinParam, setYearMinParam] = useQueryState(
    "yearMin",
    parseAsInteger,
  );
  const [yearMaxParam, setYearMaxParam] = useQueryState(
    "yearMax",
    parseAsInteger,
  );
  const [ratingMinParam, setRatingMinParam] = useQueryState(
    "ratingMin",
    parseAsFloat,
  );
  const [ratingMaxParam, setRatingMaxParam] = useQueryState(
    "ratingMax",
    parseAsFloat,
  );
  const [countryParam, setCountryParam] = useQueryState(
    "country",
    parseAsString,
  );

  const setYearMin = useCallback(
    (value: number | null) => {
      void setYearMinParam(
        value !== null && Number.isFinite(value) ? value : null,
      );
    },
    [setYearMinParam],
  );

  const setYearMax = useCallback(
    (value: number | null) => {
      void setYearMaxParam(
        value !== null && Number.isFinite(value) ? value : null,
      );
    },
    [setYearMaxParam],
  );

  const setRatingMin = useCallback(
    (value: number | null) => {
      void setRatingMinParam(
        value !== null && Number.isFinite(value) && value > RATING_FLOOR
          ? value
          : null,
      );
    },
    [setRatingMinParam],
  );

  const setRatingMax = useCallback(
    (value: number | null) => {
      void setRatingMaxParam(
        value !== null && Number.isFinite(value) && value < RATING_CEIL
          ? value
          : null,
      );
    },
    [setRatingMaxParam],
  );

  const setCountry = useCallback(
    (value: string | null) => {
      const normalized = value?.trim().toUpperCase();
      void setCountryParam(normalized ? normalized : null);
    },
    [setCountryParam],
  );

  const resetFilters = useCallback(() => {
    void setYearMinParam(null);
    void setYearMaxParam(null);
    void setRatingMinParam(null);
    void setRatingMaxParam(null);
    void setCountryParam(null);
  }, [
    setYearMinParam,
    setYearMaxParam,
    setRatingMinParam,
    setRatingMaxParam,
    setCountryParam,
  ]);

  const filters = useMemo<GlobeFilterParams>(
    () => ({
      yearMin: yearMinParam,
      yearMax: yearMaxParam,
      // A rating at the scale extreme is not a constraint; keep it out of
      // the state so `activeFilterCount` stays honest.
      ratingMin:
        ratingMinParam !== null && ratingMinParam > RATING_FLOOR
          ? ratingMinParam
          : null,
      ratingMax:
        ratingMaxParam !== null && ratingMaxParam < RATING_CEIL
          ? ratingMaxParam
          : null,
      country: countryParam?.trim().toUpperCase() || null,
    }),
    [yearMinParam, yearMaxParam, ratingMinParam, ratingMaxParam, countryParam],
  );

  const activeFilterCount = useMemo(
    () =>
      [
        filters.yearMin,
        filters.yearMax,
        filters.ratingMin,
        filters.ratingMax,
        filters.country,
      ].filter((value) => value !== null).length,
    [filters],
  );

  return {
    filters,
    setYearMin,
    setYearMax,
    setRatingMin,
    setRatingMax,
    setCountry,
    resetFilters,
    activeFilterCount,
  };
}

// ── Internals ───────────────────────────────────────────────────────────────

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** True below Tailwind's `sm` breakpoint, where the drawer drops to the bottom. */
const COMPACT_VIEWPORT_QUERY = "(max-width: 639px)";

function subscribeToCompactViewport(onStoreChange: () => void): () => void {
  const mediaQueryList = window.matchMedia(COMPACT_VIEWPORT_QUERY);
  mediaQueryList.addEventListener("change", onStoreChange);
  return () => mediaQueryList.removeEventListener("change", onStoreChange);
}

function getCompactViewportSnapshot(): boolean {
  return window.matchMedia(COMPACT_VIEWPORT_QUERY).matches;
}

function useIsCompactViewport(): boolean {
  // useSyncExternalStore subscribes to the media query without an
  // effect-driven setState sync (the store is read during render instead).
  return useSyncExternalStore(
    subscribeToCompactViewport,
    getCompactViewportSnapshot,
    // This Vite SPA has no SSR pass; the server snapshot never renders.
    () => false,
  );
}

interface YearHistogram {
  dataMinYear: number;
  dataMaxYear: number;
  bucketWidth: number;
  counts: number[];
  maxCount: number;
}

/**
 * Bucket the dots' non-null years across [dataMinYear, dataMaxYear]: one
 * bucket per year while the span is small (≤ 40 buckets), otherwise ~30
 * equal-width buckets. Returns null when no dot carries a year.
 */
function buildYearHistogram(dots: GlobeDot[]): YearHistogram | null {
  let dataMinYear = Number.POSITIVE_INFINITY;
  let dataMaxYear = Number.NEGATIVE_INFINITY;
  let titledYears = 0;
  for (const dot of dots) {
    const year = dot.year;
    if (year === null || !Number.isFinite(year)) continue;
    titledYears += 1;
    if (year < dataMinYear) dataMinYear = year;
    if (year > dataMaxYear) dataMaxYear = year;
  }
  if (titledYears === 0) return null;

  const span = dataMaxYear - dataMinYear;
  const bucketCount = span <= 39 ? span + 1 : 30;
  const bucketWidth = span > 0 ? span / bucketCount : 1;
  const counts = new Array<number>(bucketCount).fill(0);
  for (const dot of dots) {
    const year = dot.year;
    if (year === null || !Number.isFinite(year)) continue;
    const index =
      span > 0
        ? Math.min(
            bucketCount - 1,
            Math.floor((year - dataMinYear) / bucketWidth),
          )
        : 0;
    counts[index] = (counts[index] ?? 0) + 1;
  }
  const maxCount = counts.reduce((tallest, count) => Math.max(tallest, count), 0);
  return { dataMinYear, dataMaxYear, bucketWidth, counts, maxCount };
}

interface YearFilterSectionProps {
  dots: GlobeDot[];
  filters: GlobeFilterParams;
  onYearMinChange: (value: number | null) => void;
  onYearMaxChange: (value: number | null) => void;
}

function YearFilterSection({
  dots,
  filters,
  onYearMinChange,
  onYearMaxChange,
}: YearFilterSectionProps): ReactElement {
  const histogram = useMemo(() => buildYearHistogram(dots), [dots]);
  const id = useId();
  const [minDraft, setMinDraft] = useState<string | null>(null);
  const [maxDraft, setMaxDraft] = useState<string | null>(null);

  if (histogram === null) {
    return (
      <section className="space-y-2">
        <h3 className="font-medium text-foreground text-sm">Release year</h3>
        <p className="text-muted-foreground text-sm">
          No year data for these titles
        </p>
      </section>
    );
  }

  const { dataMinYear, dataMaxYear, bucketWidth, counts, maxCount } = histogram;
  const effectiveMin = filters.yearMin ?? dataMinYear;
  const effectiveMax = filters.yearMax ?? dataMaxYear;

  /** Clamp/round a candidate range into the data range and write it to the URL, collapsing full-range bounds to null. */
  const commitRange = (lo: number, hi: number): void => {
    const loClamped = clamp(Math.round(lo), dataMinYear, dataMaxYear);
    const hiClamped = clamp(Math.round(hi), dataMinYear, dataMaxYear);
    const finalLo = Math.min(loClamped, hiClamped);
    const finalHi = Math.max(loClamped, hiClamped);
    onYearMinChange(finalLo === dataMinYear ? null : finalLo);
    onYearMaxChange(finalHi === dataMaxYear ? null : finalHi);
  };

  const handleSliderChange = (values: number[]): void => {
    commitRange(values[0] ?? dataMinYear, values[1] ?? dataMaxYear);
  };

  const commitDraft = (raw: string, which: "min" | "max"): void => {
    const trimmed = raw.trim();
    const parsed = Number.parseInt(trimmed, 10);
    if (trimmed === "" || Number.isNaN(parsed)) {
      // Ignore empty/invalid input and snap back to the active range.
      if (which === "min") setMinDraft(null);
      else setMaxDraft(null);
      return;
    }
    commitRange(
      which === "min" ? parsed : effectiveMin,
      which === "max" ? parsed : effectiveMax,
    );
    if (which === "min") setMinDraft(null);
    else setMaxDraft(null);
  };

  return (
    <section className="space-y-3">
      <h3 className="font-medium text-foreground text-sm">Release year</h3>
      <div>
        {/* Histogram bars (decorative; the slider below carries the semantics) */}
        <div
          aria-hidden="true"
          className="flex h-12 w-full items-end gap-px px-3"
        >
          {counts.map((count, index) => {
            const rangeMin = dataMinYear + index * bucketWidth;
            const rangeMax = dataMinYear + (index + 1) * bucketWidth;
            const isSelected = rangeMin <= effectiveMax && rangeMax >= effectiveMin;
            return (
              <div
                className="flex flex-1 justify-center"
                key={String(index)}
                style={{
                  height: `${maxCount > 0 ? (count / maxCount) * 100 : 0}%`,
                }}
              >
                <span
                  className={cn(
                    "size-full",
                    isSelected ? "bg-primary/60" : "bg-primary/20",
                  )}
                />
              </div>
            );
          })}
        </div>
        <Slider
          aria-label="Release year range"
          max={dataMaxYear}
          min={dataMinYear}
          onValueChange={handleSliderChange}
          step={1}
          value={[effectiveMin, effectiveMax]}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label className="leading-none" htmlFor={`${id}-year-min`}>
            Min Year
          </Label>
          <Input
            aria-label="Minimum release year"
            id={`${id}-year-min`}
            inputMode="numeric"
            onBlur={() => {
              if (minDraft !== null) commitDraft(minDraft, "min");
            }}
            onChange={(event) => setMinDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && minDraft !== null) {
                commitDraft(minDraft, "min");
              }
            }}
            type="text"
            value={minDraft ?? String(effectiveMin)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label className="leading-none" htmlFor={`${id}-year-max`}>
            Max Year
          </Label>
          <Input
            aria-label="Maximum release year"
            id={`${id}-year-max`}
            inputMode="numeric"
            onBlur={() => {
              if (maxDraft !== null) commitDraft(maxDraft, "max");
            }}
            onChange={(event) => setMaxDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && maxDraft !== null) {
                commitDraft(maxDraft, "max");
              }
            }}
            type="text"
            value={maxDraft ?? String(effectiveMax)}
          />
        </div>
      </div>
    </section>
  );
}

interface RatingFilterSectionProps {
  filters: GlobeFilterParams;
  onRatingMinChange: (value: number | null) => void;
  onRatingMaxChange: (value: number | null) => void;
}

function RatingFilterSection({
  filters,
  onRatingMinChange,
  onRatingMaxChange,
}: RatingFilterSectionProps): ReactElement {
  const effectiveMin = filters.ratingMin ?? RATING_FLOOR;
  const effectiveMax = filters.ratingMax ?? RATING_CEIL;

  const handleSliderChange = (values: number[]): void => {
    const lo = values[0] ?? RATING_FLOOR;
    const hi = values[1] ?? RATING_CEIL;
    onRatingMinChange(lo > RATING_FLOOR ? lo : null);
    onRatingMaxChange(hi < RATING_CEIL ? hi : null);
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium text-foreground text-sm">Rating</h3>
        <output className="font-medium text-sm tabular-nums">
          {`${effectiveMin.toFixed(1)} – ${effectiveMax.toFixed(1)}`}
        </output>
      </div>
      <Slider
        aria-label="Rating range"
        max={RATING_CEIL}
        min={RATING_FLOOR}
        onValueChange={handleSliderChange}
        step={0.5}
        value={[effectiveMin, effectiveMax]}
      />
    </section>
  );
}

const COUNTRY_CHIP_CLASSES =
  "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors";
const COUNTRY_CHIP_ACTIVE = "bg-primary text-primary-foreground border-primary";
const COUNTRY_CHIP_IDLE =
  "border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground";

interface CountryFilterSectionProps {
  dots: GlobeDot[];
  country: string | null;
  onCountryChange: (value: string | null) => void;
}

function CountryFilterSection({
  dots,
  country,
  onCountryChange,
}: CountryFilterSectionProps): ReactElement {
  // All ISO-3166 countries from the coordinate dataset, ranked by title count
  // among the loaded dots (count desc, then code asc). Countries not present
  // in the dots still appear so any world country can be filtered; selecting
  // one with few/no cached dots makes media-globe query TMDB discover by
  // with_origin_country so real titles are always returned.
  const allCountries = useMemo(() => {
    const titleCounts = new Map<string, number>();
    for (const dot of dots) {
      const code = dot.countryCode.trim().toUpperCase();
      if (code === "") continue;
      titleCounts.set(code, (titleCounts.get(code) ?? 0) + 1);
    }
    return COUNTRY_CODES.map((code) => ({
      code,
      name: COUNTRY_COORDS[code]?.name ?? code,
      count: titleCounts.get(code) ?? 0,
    }));
  }, [dots]);

  const [search, setSearch] = useState("");

  const visibleFacets = useMemo(() => {
    const q = search.trim().toUpperCase();
    return allCountries
      .filter((c) => {
        if (!q) return true;
        return c.code.includes(q) || c.name.toUpperCase().includes(q);
      })
      .sort(
        (a, b) =>
          b.count - a.count ||
          (a.code < b.code ? -1 : a.code > b.code ? 1 : 0),
      );
  }, [allCountries, search]);

  // Keep the currently selected country visible even when filtered out by search.
  const hasSelected = visibleFacets.some((facet) => facet.code === country);

  return (
    <section className="space-y-3">
      <h3 className="font-medium text-foreground text-sm">Country</h3>
      <div className="flex flex-col gap-2">
        <Input
          id="country-filter-search"
          placeholder="Search countries…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-9 text-sm"
        />
        <div className="flex flex-wrap gap-1.5">
          <button
            aria-pressed={country === null}
            className={cn(
              COUNTRY_CHIP_CLASSES,
              country === null ? COUNTRY_CHIP_ACTIVE : COUNTRY_CHIP_IDLE,
            )}
            onClick={() => onCountryChange(null)}
            type="button"
          >
            All
          </button>
          {visibleFacets.map((facet) => {
            const isActive = country === facet.code;
            return (
              <button
                aria-pressed={isActive}
                className={cn(
                  COUNTRY_CHIP_CLASSES,
                  isActive ? COUNTRY_CHIP_ACTIVE : COUNTRY_CHIP_IDLE,
                )}
                key={facet.code}
                onClick={() => onCountryChange(isActive ? null : facet.code)}
                type="button"
                title={`${facet.name} (${facet.count} titles)`}
              >
                {facet.name}
              </button>
            );
          })}
          {!hasSelected && country !== null && (
            <button
              aria-pressed={false}
              className={cn(
                COUNTRY_CHIP_CLASSES,
                COUNTRY_CHIP_IDLE,
              )}
              onClick={() => onCountryChange(country)}
              type="button"
            >
              {countryCoordsForCode(country)?.name ?? country}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

// ── Drawer ──────────────────────────────────────────────────────────────────

export interface GlobeFilterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** All dots loaded for the globe's active category. */
  dots: GlobeDot[];
}

/**
 * Filter drawer for the globe homepage. Left-positioned on desktop,
 * bottom-positioned below 640px. Every control writes through to the URL
 * query state, so the globe and the "Show N titles" count always agree.
 */
export function GlobeFilterDrawer({
  open,
  onOpenChange,
  dots,
}: GlobeFilterDrawerProps): ReactElement {
  const {
    activeFilterCount,
    filters,
    resetFilters,
    setCountry,
    setRatingMax,
    setRatingMin,
    setYearMax,
    setYearMin,
  } = useGlobeFilterParams();
  const isCompact = useIsCompactViewport();
  const matchCount = useMemo(
    () => filterDotsByGlobeFilters(dots, filters).length,
    [dots, filters],
  );

  return (
    <Drawer
      onOpenChange={onOpenChange}
      open={open}
      position={isCompact ? "bottom" : "left"}
    >
      <DrawerPopup showBar showCloseButton>
        <DrawerHeader>
          <DrawerTitle>Filters</DrawerTitle>
          <DrawerDescription>
            {activeFilterCount === 0
              ? "No filters active"
              : `${activeFilterCount} active ${
                  activeFilterCount === 1 ? "filter" : "filters"
                }`}
          </DrawerDescription>
        </DrawerHeader>
        <DrawerPanel>
          <div className="space-y-5">
            <YearFilterSection
              dots={dots}
              filters={filters}
              onYearMaxChange={setYearMax}
              onYearMinChange={setYearMin}
            />
            <Separator />
            <RatingFilterSection
              filters={filters}
              onRatingMaxChange={setRatingMax}
              onRatingMinChange={setRatingMin}
            />
            <Separator />
            <CountryFilterSection
              country={filters.country}
              dots={dots}
              onCountryChange={setCountry}
            />
          </div>
        </DrawerPanel>
        <DrawerFooter>
          <Button
            className="sm:me-auto"
            disabled={activeFilterCount === 0}
            onClick={resetFilters}
            type="button"
            variant="outline"
          >
            <RotateCcw aria-hidden="true" />
            Reset filters
          </Button>
          <LiquidButton variant="default" size="lg" onClick={() => onOpenChange(false)}>
            Show {matchCount} {matchCount === 1 ? "title" : "titles"}
          </LiquidButton>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}