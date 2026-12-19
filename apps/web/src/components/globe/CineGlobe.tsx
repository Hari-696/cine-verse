"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";
import { useTheme } from "@/lib/theme";
import { countryCoordsForCode } from "@/data/countryCoords";
import { COUNTRIES_110M } from "@/data/countries-110m";
import type { GlobeDot } from "./globeDots";
import { GLOBE_CATEGORY_COLORS } from "./globeDots";
import { PosterPopover } from "./PosterPopover";

interface CineGlobeProps {
  dots: GlobeDot[];
  activeCategory: "all" | "movie" | "tv" | "anime";
  /** Fired when a country polygon is clicked, with its ISO-3166 code. */
  onCountryFocus?: (countryCode: string) => void;
}

const BACKGROUND_BY_THEME: Record<"light" | "dark", string> = {
  light: "#eef2f7",
  dark: "#060b16",
};

const ATMOSPHERE_BY_THEME: Record<"light" | "dark", string> = {
  light: "#3b82f6",
  dark: "#4338ca",
};

// Deep slate-black ocean with elevated slate land in dark mode;
// pale sky ocean with crisp mid-slate land fills in light mode. Both modes
// keep a strong ocean-vs-landmass contrast so continents read instantly.
const POLYGON_CAP_BY_THEME: Record<"light" | "dark", string> = {
  light: "#94a3b8",
  dark: "#24324a",
};
const POLYGON_BORDER_BY_THEME: Record<"light" | "dark", string> = {
  light: "rgba(51, 65, 85, 0.55)",
  dark: "rgba(148, 163, 184, 0.45)",
};
const POLYGON_HOVER_BY_THEME: Record<"light" | "dark", string> = {
  light: "#60a5fa",
  dark: "#334155",
};

const initialSize = (): { width: number; height: number } => {
  if (typeof window === "undefined") return { width: 800, height: 600 };
  return { width: window.innerWidth, height: window.innerHeight };
};

/** Real Natural Earth 110m country features that carry an ISO-3166 code. */
const COUNTRIES_WITH_CODE = COUNTRIES_110M.features.filter(
  (feature) => feature.properties?.code,
);

export function CineGlobe({ dots, activeCategory, onCountryFocus }: CineGlobeProps) {
  const { theme } = useTheme();
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const [size, setSize] = useState(initialSize);
  const [selectedDot, setSelectedDot] = useState<GlobeDot | null>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null);
  const ignoreNextGlobeClick = useRef(false);
  const autoRotatePaused = useRef(false);

  const filteredDots = useMemo(
    () =>
      dots.filter(
        (dot) => activeCategory === "all" || dot.category === activeCategory,
      ),
    [dots, activeCategory],
  );

  useEffect(() => {
    const update = () => {
      setSize({ width: window.innerWidth, height: window.innerHeight });
    };
    update();
    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, []);

  // Slow, subtle auto-rotation so the globe feels alive at 60fps.
  useEffect(() => {
    const globe = globeRef.current;
    if (!globe) return;
    const controls = globe.controls();
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.35;
    controls.enableDamping = true;
  }, []);

  // Track the selected dot's screen position so the popover can pin to it.
  useEffect(() => {
    const globe = globeRef.current;
    if (!selectedDot || !globe) {
      setAnchor(null);
      return;
    }
    const screen = globe.getScreenCoords(selectedDot.lat, selectedDot.lng, 0);
    setAnchor(screen ? { x: screen.x, y: screen.y } : null);
  }, [selectedDot]);

  const handlePointClick = useCallback(
    (_point: unknown, event: MouseEvent) => {
      event.stopPropagation();
      ignoreNextGlobeClick.current = true;
      const dot = _point as GlobeDot;
      setSelectedDot(dot);
      const controls = globeRef.current?.controls();
      if (controls) {
        controls.autoRotate = false;
        autoRotatePaused.current = true;
      }
    },
    [],
  );

  const handleGlobeClick = useCallback(() => {
    if (ignoreNextGlobeClick.current) {
      ignoreNextGlobeClick.current = false;
      return;
    }
    setSelectedDot(null);
    setHoveredCountry(null);
    const controls = globeRef.current?.controls();
    if (controls && autoRotatePaused.current) {
      controls.autoRotate = true;
      autoRotatePaused.current = false;
    }
  }, []);

  const handlePolygonClick = useCallback(
    (_polygon: unknown, event: MouseEvent) => {
      event.stopPropagation();
      ignoreNextGlobeClick.current = true;
      const polygon = _polygon as {
        properties?: { code: string } | null;
        geometry?: unknown;
      };
      const countryCode = polygon.properties?.code;
      if (!countryCode) return;
      setSelectedDot(null);
      setHoveredCountry(null);
      onCountryFocus?.(countryCode);
      const globe = globeRef.current;
      const country = countryCoordsForCode(countryCode);
      if (!globe || !country) return;
      const controls = globe.controls();
      controls.autoRotate = false;
      autoRotatePaused.current = true;
      globe.pointOfView({ lat: country.lat, lng: country.lng, altitude: 1.1 }, 900);
    },
    [onCountryFocus],
  );

  const handlePolygonHover = useCallback(
    (polygon: unknown) => {
      const code =
        (polygon as { properties?: { code: string } | null })?.properties?.code ??
        null;
      setHoveredCountry(code);
    },
    [],
  );

  const handleClose = useCallback(() => {
    setSelectedDot(null);
  }, []);

  const polygonCapColor = useCallback(
    (_feature: unknown) => {
      const code =
        (_feature as { properties?: { code: string } | null })?.properties
          ?.code ?? null;
      if (code === hoveredCountry) return POLYGON_HOVER_BY_THEME[theme];
      return POLYGON_CAP_BY_THEME[theme];
    },
    [theme, hoveredCountry],
  );

  return (
    <div className="fixed inset-0 z-0 bg-[var(--background)]">
      <Globe
        ref={globeRef}
        width={size.width}
        height={size.height}
        backgroundColor={BACKGROUND_BY_THEME[theme]}
        showAtmosphere
        atmosphereColor={ATMOSPHERE_BY_THEME[theme]}
        globeCurvatureResolution={2}
        pointsData={filteredDots}
        pointLat={(dot) => (dot as GlobeDot).lat}
        pointLng={(dot) => (dot as GlobeDot).lng}
        pointColor={(dot) => GLOBE_CATEGORY_COLORS[(dot as GlobeDot).category]}
        pointRadius={0.35}
        pointAltitude={0.015}
        pointResolution={8}
        pointsMerge={false}
        pointsTransitionDuration={400}
        enablePointerInteraction
        showPointerCursor
        onPointClick={handlePointClick}
        onGlobeClick={handleGlobeClick}
        polygonsData={COUNTRIES_WITH_CODE}
        polygonGeoJsonGeometry={(feature) =>
          (feature as { geometry: unknown }).geometry as unknown as {
            type: string;
            coordinates: number[];
          }
        }
        polygonCapColor={polygonCapColor}
        polygonSideColor="transparent"
        polygonStrokeColor={POLYGON_BORDER_BY_THEME[theme]}
        polygonAltitude={0}
        polygonCapCurvatureResolution={2}
        polygonsTransitionDuration={400}
        onPolygonClick={handlePolygonClick}
        onPolygonHover={handlePolygonHover}
      />
      {selectedDot && anchor && (
        <PosterPopover
          dot={selectedDot}
          x={anchor.x}
          y={anchor.y}
          onClose={handleClose}
        />
      )}
    </div>
  );
}
