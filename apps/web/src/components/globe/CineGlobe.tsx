"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";
import { useTheme } from "@/lib/theme";
import { COUNTRY_CODES, countryCoordsForCode } from "@/data/countryCoords";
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
  light: "#f8fafc",
  dark: "#0a0a0a",
};

const ATMOSPHERE_BY_THEME: Record<"light" | "dark", string> = {
  light: "#3b82f6",
  dark: "#4338ca",
};

const POLYGON_CAP_BY_THEME: Record<"light" | "dark", string> = {
  light: "#e5e7eb",
  dark: "#1f1f23",
};

const initialSize = (): { width: number; height: number } => {
  if (typeof window === "undefined") return { width: 800, height: 600 };
  return { width: window.innerWidth, height: window.innerHeight };
};

export function CineGlobe({ dots, activeCategory, onCountryFocus }: CineGlobeProps) {
  const { theme } = useTheme();
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const [size, setSize] = useState(initialSize);
  const [selectedDot, setSelectedDot] = useState<GlobeDot | null>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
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
      const controls = globeRef.current?.controls();
      if (controls && autoRotatePaused.current) {
        controls.autoRotate = true;
        autoRotatePaused.current = false;
      }
    },
    [],
  );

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
      onCountryFocus?.(countryCode);
      const globe = globeRef.current;
      const country = countryCoordsForCode(countryCode);
      if (!globe || !country) return;
      const controls = globe.controls();
      controls.autoRotate = false;
      autoRotatePaused.current = true;
      globe.pointOfView({ lat: country.lat, lng: country.lng, altitude: 230 }, 900);
    },
    [onCountryFocus],
  );

  const handleClose = useCallback(() => {
    setSelectedDot(null);
  }, []);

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
        pointRadius={1.5}
        pointAltitude={0.05}
        pointResolution={4}
        pointsMerge
        pointsTransitionDuration={400}
        enablePointerInteraction
        showPointerCursor
        onPointClick={handlePointClick}
        onGlobeClick={handleGlobeClick}
        polygonsData={COUNTRY_CODES.map((code) => ({
          type: "Feature",
          properties: { code },
          geometry: {
            type: "Polygon",
            coordinates: countryRing(code),
          },
        }))}
        polygonGeoJsonGeometry={(feature) =>
          (feature as { geometry: unknown }).geometry as unknown as {
            type: string;
            coordinates: number[];
          }
        }
        polygonCapColor={POLYGON_CAP_BY_THEME[theme]}
        polygonSideColor="transparent"
        polygonStrokeColor={null}
        polygonAltitude={0}
        polygonCapCurvatureResolution={2}
        polygonsTransitionDuration={400}
        onPolygonClick={handlePolygonClick}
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

/** 8-point ring polygon around a country center, in [lng, lat] GeoJSON order. */
function countryRing(code: string): [number, number][][] {
  const country = countryCoordsForCode(code);
  if (!country) return [[[0, 0]]];
  const radiusLng = 4.5;
  const radiusLat = 2.6;
  const ring: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    ring.push([
      country.lng + Math.cos(angle) * radiusLng,
      country.lat + Math.sin(angle) * radiusLat,
    ]);
  }
  ring.push(ring[0] as [number, number]);
  return [ring];
}
