"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import * as THREE from "three";
import Globe, { type GlobeMethods } from "react-globe.gl";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useTheme } from "@/lib/theme";
import { countryCoordsForCode } from "@/data/countryCoords";
import { COUNTRIES_110M } from "@/data/countries-110m";
import type { GlobeDot } from "./globeDots";
import { GLOBE_CATEGORY_COLORS } from "./globeDots";
import { CountryInspectorDrawer } from "./CountryInspectorDrawer";
import { PosterPopover } from "./PosterPopover";

interface CineGlobeProps {
  dots: GlobeDot[];
  activeCategory: "all" | "movie" | "tv" | "anime";
  /** Fired when a country polygon is clicked, with its ISO-3166 code. */
  onCountryFocus?: (countryCode: string) => void;
  /** An external overlay (the globe filter drawer) is open: pause the
   * globe's auto-rotation while it stays open. On close, rotation only
   * resumes when no other pause source (dot popover, inspector drawer)
   * is still holding it paused. */
  externalOverlayOpen?: boolean;
  /** Globe data is (re)fetching while the Country Inspector Drawer is open:
   * show the skeleton grid inside the drawer instead of stale/empty dots. */
  inspectorLoading?: boolean;
}

const BACKGROUND_BY_THEME: Record<"light" | "dark", string> = {
  light: "#eef2f7",
  dark: "#111827",
};

const ATMOSPHERE_BY_THEME: Record<"light" | "dark", string> = {
  light: "#22d3ee",
  dark: "#3b82f6",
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

// ── Pinned country polaroids (adapted from the 21st.dev GlobePolaroids) ──────
// Tilted polaroid poster cards pinned to the globe surface above the top
// countries by rating. Rendered through react-globe.gl's HTML-elements layer
// (no second canvas): globe.gl positions each element via CSS2DRenderer, which
// overwrites the root element's transform every frame, so tilt/scale styling
// lives on an inner card element.

const POLAROID_FEATURED_COUNTRIES = [
  "US",
  "JP",
  "IN",
  "KR",
  "GB",
  "FR",
] as const;
const POLAROID_MAX_COUNT = 5;
// Alternating tilt angles (deg), cycling per pinned card.
const POLAROID_ROTATIONS = [-5, 4, -3, 6, -6, 3, 5, -4] as const;

interface GlobePolaroid extends GlobeDot {
  polaroidRotation: number;
}

/**
 * Pick the highest-rated dot with a valid poster per distinct country,
 * preferring the featured countries, capped at POLAROID_MAX_COUNT.
 *
 * Returns a map of country code -> ranked list of dots (by rating desc,
 * then year desc, then title asc) so the caller can rotate through the
 * top/trending titles per country over time.
 */
function pickPolaroidDots(dots: GlobeDot[]): Map<string, GlobeDot[]> {
  const byCountry = new Map<string, GlobeDot[]>();
  for (const dot of dots) {
    if (!dot.posterUrl) continue;
    const code = dot.countryCode.trim().toUpperCase();
    if (code.length !== 2) continue;
    const list = byCountry.get(code) ?? [];
    list.push(dot);
    byCountry.set(code, list);
  }
  // Sort each country's list by rating desc, then year desc, then title asc.
  for (const list of byCountry.values()) {
    list.sort(
      (a, b) =>
        (b.rating ?? -1) - (a.rating ?? -1) ||
        (b.year ?? 0) - (a.year ?? 0) ||
        (a.title ?? "").localeCompare(b.title ?? ""),
    );
  }
  return byCountry;
}

function haversineAngularSeparation(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.asin(Math.sqrt(a));
  return c; // angular distance in radians
}

/**
 * Select up to POLAROID_MAX_COUNT polaroid dots from the per-country ranked
 * lists, preferring featured countries and enforcing minimum angular
 * separation. The `rotationIndex` advances which dot within each country's
 * ranked list is shown (cycling), so polaroids rotate through top/trending
 * titles over time.
 */
function selectPolaroids(
  byCountry: Map<string, GlobeDot[]>,
  rotationIndex: number,
): GlobeDot[] {
  const MIN_ANGULAR_SEP = 35 * (Math.PI / 180); // ~35° in radians
  const selected: GlobeDot[] = [];

  // Helper: pick the dot at rotationIndex (cycling) for a country.
  const dotAt = (code: string): GlobeDot | undefined => {
    const list = byCountry.get(code);
    if (!list || list.length === 0) return undefined;
    return list[rotationIndex % list.length];
  };

  // 1. Add featured countries (US, JP, IN, KR, GB, FR), filtering by angular separation
  for (const code of POLAROID_FEATURED_COUNTRIES) {
    const dot = dotAt(code);
    if (!dot) continue;
    const tooClose = selected.some(
      (s) => haversineAngularSeparation(s.lat, s.lng, dot.lat, dot.lng) < MIN_ANGULAR_SEP,
    );
    if (!tooClose) {
      selected.push(dot);
    }
    if (selected.length >= POLAROID_MAX_COUNT) break;
  }

  // 2. Add remaining countries (non-featured), sorted by best rating, filtering by angular separation
  if (selected.length < POLAROID_MAX_COUNT) {
    const rest = [...byCountry.entries()]
      .filter(
        ([code]) =>
          code !== "US" && code !== "JP" && code !== "IN" && code !== "KR" && code !== "GB" && code !== "FR",
      )
      .sort(
        ([, aList], [, bList]) =>
          (bList[0]?.rating ?? -1) - (aList[0]?.rating ?? -1) ||
          (aList[0]?.countryCode ?? "").localeCompare(bList[0]?.countryCode ?? ""),
      );

    for (const [code] of rest) {
      if (selected.length >= POLAROID_MAX_COUNT) break;
      const dot = dotAt(code);
      if (!dot) continue;
      const tooClose = selected.some(
        (s) => haversineAngularSeparation(s.lat, s.lng, dot.lat, dot.lng) < MIN_ANGULAR_SEP,
      );
      if (!tooClose) {
        selected.push(dot);
      }
    }
  }

  return selected;
}

export function CineGlobe({
  dots,
  activeCategory,
  onCountryFocus,
  externalOverlayOpen = false,
  inspectorLoading = false,
}: CineGlobeProps) {
  const { theme } = useTheme();
  const globeRef = useRef<GlobeMethods | undefined>(undefined);

  // Three.js globe material so continents render crisply without a pitch-black sphere.
  const globeMaterial = useMemo(() => {
    const colorDark = "#0f172a"; // rich dark navy for dark mode
    const colorLight = "#dbeafe"; // clean soft slate/blue for light mode
    const color = theme === "dark" ? colorDark : colorLight;
    return new THREE.MeshPhongMaterial({
      color,
      specular: 0x333333,
      shininess: 30,
      side: THREE.DoubleSide,
    });
  }, [theme]);
  const [size, setSize] = useState(initialSize);
  const [selectedDot, setSelectedDot] = useState<GlobeDot | null>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const [hoveredCountry, setHoveredCountry] = useState<{
    code: string;
    name: string;
  } | null>(null);
  // Country Inspector Drawer: the inspected country is kept while the drawer
  // animates closed so its header does not blank mid-transition.
  const [inspector, setInspector] = useState<{
    code: string;
    name: string;
  } | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [rotationIndex, setRotationIndex] = useState(0);
  const ignoreNextGlobeClick = useRef(false);
  const autoRotatePaused = useRef(false);

  // ── Country hover tooltip (AnimatedTooltip spring aesthetic) ──────────────
  // Pointer coordinates live in motion values so cursor tracking never
  // re-renders the globe; the tooltip position is clamped inside the
  // viewport through transforms, and the subtle cursor-driven tilt mirrors
  // AnimatedTooltip's spring language.
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const tiltSource = useMotionValue(0);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [pointerInside, setPointerInside] = useState(false);

  const tiltSpringConfig = { stiffness: 100, damping: 5 };
  const tooltipX = useTransform(pointerX, (value) => {
    const width = tooltipRef.current?.offsetWidth ?? 220;
    return Math.min(Math.max(value + 14, 12), window.innerWidth - width - 12);
  });
  const tooltipY = useTransform(pointerY, (value) => {
    const height = tooltipRef.current?.offsetHeight ?? 64;
    return Math.min(
      Math.max(value - height - 16, 12),
      window.innerHeight - height - 12,
    );
  });
  const tooltipRotate = useSpring(
    useTransform(tiltSource, [-100, 100], [-8, 8]),
    tiltSpringConfig,
  );
  const tooltipTranslateX = useSpring(
    useTransform(tiltSource, [-100, 100], [-10, 10]),
    tiltSpringConfig,
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      pointerX.set(event.clientX);
      pointerY.set(event.clientY);
      // Normalized cursor position (-100..100) drives the subtle tooltip tilt.
      tiltSource.set(
        ((event.clientX / Math.max(window.innerWidth, 1)) * 2 - 1) * 100,
      );
    },
    [pointerX, pointerY, tiltSource],
  );

  const handlePointerEnter = useCallback(() => {
    setPointerInside(true);
  }, []);

  const handlePointerLeave = useCallback(() => {
    setPointerInside(false);
  }, []);

  const filteredDots = useMemo(
    () =>
      dots.filter(
        (dot) => activeCategory === "all" || dot.category === activeCategory,
      ),
    [dots, activeCategory],
  );

  // Live title count for the hovered country within the active category.
  const hoveredTitleCount = useMemo(() => {
    if (!hoveredCountry) return 0;
    const code = hoveredCountry.code.toUpperCase();
    return filteredDots.filter(
      (dot) => dot.countryCode.trim().toUpperCase() === code,
    ).length;
  }, [filteredDots, hoveredCountry]);

  // Per-country ranked lists (top/trending by rating desc), so polaroids
  // always showcase a genuinely top title from each country.
  const byCountry = useMemo<Map<string, GlobeDot[]>>(
    () => pickPolaroidDots(filteredDots),
    [filteredDots],
  );

  // 60-second auto-rotation: advances the displayed polaroid for each country
  // to the next dot in its ranked list every minute. Cleans up on unmount.
  useEffect(() => {
    const timer = setInterval(() => {
      setRotationIndex((i) => i + 1);
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const polaroids = useMemo<GlobePolaroid[]>(
    () =>
      selectPolaroids(byCountry, rotationIndex).map((dot, index) => ({
        ...dot,
        polaroidRotation:
          POLAROID_ROTATIONS[index % POLAROID_ROTATIONS.length] ?? 0,
      })),
    [byCountry, rotationIndex],
  );

  // Stable ref so the imperative polaroid elements always invoke the latest
  // selection handler without re-creating their DOM nodes.
  const polaroidSelectRef = useRef<(dot: GlobeDot) => void>(() => {});

  const handlePolaroidSelect = useCallback((dot: GlobeDot) => {
    setSelectedDot(dot);
    const controls = globeRef.current?.controls();
    if (controls) {
      controls.autoRotate = false;
      autoRotatePaused.current = true;
    }
  }, []);

  useEffect(() => {
    polaroidSelectRef.current = handlePolaroidSelect;
  }, [handlePolaroidSelect]);

  // Build one polaroid card element per pinned country dot. globe.gl wraps the
  // returned element in a CSS2DObject and rewrites its transform every frame,
  // so all card styling (tilt, hover scale) lives on the inner card element.
  const handleHtmlElement = useCallback((datum: object) => {
    const dot = datum as GlobePolaroid;

    const root = document.createElement("div");
    root.className = "globe-polaroid";
    root.style.pointerEvents = "auto";
    // The globe container listens for pointerup in the capture phase to run
    // raycast clicks; swallowing pointerdown here keeps polaroid clicks from
    // being double-handled as globe clicks.
    root.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
    });

    const card = document.createElement("div");
    card.className = "globe-polaroid-card";
    card.style.setProperty("--polaroid-rot", `${dot.polaroidRotation}deg`);
    card.title = dot.title;
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "-1");
    card.setAttribute("aria-label", `Open ${dot.title}`);

    const img = document.createElement("img");
    img.className = "globe-polaroid-img";
    img.src = dot.posterUrl ?? "";
    img.alt = dot.title;
    img.loading = "lazy";
    img.decoding = "async";
    img.draggable = false;

    const caption = document.createElement("span");
    caption.className = "globe-polaroid-caption";
    caption.textContent = dot.countryCode.toUpperCase();

    card.append(img, caption);
    root.appendChild(card);

    card.addEventListener("click", (event) => {
      event.stopPropagation();
      polaroidSelectRef.current(dot);
    });

    return root;
  }, []);

  // Smooth opacity/blur fade for cards rotating to the far side of the globe
  // instead of globe.gl's default instant display toggle.
  const handleHtmlElementVisibility = useCallback(
    (el: HTMLElement, isVisible: boolean) => {
      el.dataset.hidden = isVisible ? "false" : "true";
    },
    [],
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
    // TEMP QA instrumentation
    (window as unknown as Record<string, unknown>).__cineGlobeControls = controls;
  }, []);

  // External overlays (the globe filter drawer, poster popover) pause
  // auto-rotation while open. On close, rotation resumes regardless of
  // autoRotatePaused.current, which tracks explicit user pauses (polaroid/dot
  // clicks). The inspector drawer has its own close handler that resets
  // autoRotatePaused.current.
  useEffect(() => {
    const controls = globeRef.current?.controls();
    if (!controls) return;
    if (externalOverlayOpen) {
      controls.autoRotate = false;
    } else if (!inspectorOpen) {
      controls.autoRotate = true;
      autoRotatePaused.current = false;
    }
  }, [externalOverlayOpen, inspectorOpen]);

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

  // Opens the Country Inspector Drawer for a country and pauses the globe's
  // auto-rotation while the drawer is open (resumed on close). Prefers the
  // curated COUNTRY_COORDS name, falling back to the polygon's Natural Earth
  // name and finally the raw ISO code.
  const openInspector = useCallback((code: string, name?: string | null) => {
    const normalized = code.trim().toUpperCase();
    setInspector({
      code: normalized,
      name:
        countryCoordsForCode(normalized)?.name ||
        name?.trim() ||
        normalized,
    });
    setInspectorOpen(true);
    const controls = globeRef.current?.controls();
    if (controls) {
      controls.autoRotate = false;
      autoRotatePaused.current = true;
    }
  }, []);

  // The drawer only fires onOpenChange for user-driven closes (Escape,
  // close button, outside press, swipe-down), so resuming rotation there
  // covers every dismissal path.
  const handleInspectorOpenChange = useCallback((open: boolean) => {
    setInspectorOpen(open);
    if (!open) {
      const controls = globeRef.current?.controls();
      if (controls && autoRotatePaused.current) {
        controls.autoRotate = true;
        autoRotatePaused.current = false;
      }
    }
  }, []);

  // PosterPopover's "More from {country}" action: dismiss the popover and
  // open the Country Inspector Drawer for that title's country.
  const handleInspectCountry = useCallback(
    (countryCode: string) => {
      setSelectedDot(null);
      openInspector(countryCode);
    },
    [openInspector],
  );

  const handlePolygonClick = useCallback(
    (_polygon: unknown, event: MouseEvent) => {
      event.stopPropagation();
      ignoreNextGlobeClick.current = true;
      const polygon = _polygon as {
        properties?: { code?: string | null; name?: string | null } | null;
        geometry?: unknown;
      };
      const countryCode = polygon.properties?.code;
      if (!countryCode) return;
      setSelectedDot(null);
      setHoveredCountry(null);
      onCountryFocus?.(countryCode);
      // Open the Country Inspector Drawer; the globe zooms to the country
      // behind it and rotation stays paused until the drawer closes.
      openInspector(countryCode, polygon.properties?.name);
      const globe = globeRef.current;
      const country = countryCoordsForCode(countryCode);
      if (!globe || !country) return;
      globe.pointOfView({ lat: country.lat, lng: country.lng, altitude: 1.1 }, 900);
    },
    [onCountryFocus, openInspector],
  );

  const handlePolygonHover = useCallback((polygon: unknown) => {
    const properties = (polygon as {
      properties?: { code?: string | null; name?: string | null } | null;
    })?.properties;
    const code = properties?.code ?? null;
    if (!code) {
      setHoveredCountry(null);
      return;
    }
    setHoveredCountry({ code, name: properties?.name ?? code });
  }, []);

  // Popover dismissal (close button, Escape, or click-outside inside
  // MorphingPopoverContent) unmounts the popover and resumes globe rotation.
  const handleClose = useCallback(() => {
    setSelectedDot(null);
    const controls = globeRef.current?.controls();
    if (controls && autoRotatePaused.current) {
      controls.autoRotate = true;
      autoRotatePaused.current = false;
    }
  }, []);

  const polygonCapColor = useCallback(
    (_feature: unknown) => {
      const code =
        (_feature as { properties?: { code: string } | null })?.properties
          ?.code ?? null;
      if (code === hoveredCountry?.code) return POLYGON_HOVER_BY_THEME[theme];
      return POLYGON_CAP_BY_THEME[theme];
    },
    [theme, hoveredCountry],
  );

  // The tooltip hides immediately when no polygon is hovered, when the
  // pointer leaves the globe container (e.g. over the HUD buttons), while
  // the PosterPopover is open, or while the Country Inspector Drawer is open.
  const showCountryTooltip =
    pointerInside && hoveredCountry !== null && selectedDot === null &&
    !inspectorOpen;
  const hoveredTitleLabel =
    hoveredTitleCount === 0
      ? "No titles in this filter"
      : `${hoveredTitleCount} ${hoveredTitleCount === 1 ? "title" : "titles"}`;

  return (
    <div
      className="fixed inset-0 z-0 bg-[var(--background)]"
      onPointerMove={handlePointerMove}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      <Globe
        ref={globeRef}
        width={size.width}
        height={size.height}
        backgroundColor={BACKGROUND_BY_THEME[theme]}
        showAtmosphere
        atmosphereColor={ATMOSPHERE_BY_THEME[theme]}
        rendererConfig={{ antialias: true, alpha: true }}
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
        polygonAltitude={0.012}
        polygonCapCurvatureResolution={2}
        polygonsTransitionDuration={400}
        onPolygonClick={handlePolygonClick}
        onPolygonHover={handlePolygonHover}
        globeMaterial={globeMaterial}
        htmlElementsData={polaroids}
        htmlElement={handleHtmlElement}
        htmlAltitude={0.04}
        htmlElementVisibilityModifier={handleHtmlElementVisibility}
      />
      {selectedDot && anchor && (
        <PosterPopover
          dot={selectedDot}
          x={anchor.x}
          y={anchor.y}
          onClose={handleClose}
          onInspectCountry={handleInspectCountry}
        />
      )}

      {/* Country Inspector Drawer: keyed by country code so the category
          filter pills reset when a different country is inspected. */}
      <CountryInspectorDrawer
        key={inspector?.code ?? "inspector"}
        open={inspectorOpen}
        countryCode={inspector?.code ?? null}
        dots={dots}
        loading={inspectorLoading}
        onOpenChange={handleInspectorOpenChange}
      />

      {/* Country hover tooltip: floating, cursor-following card that reuses
          the AnimatedTooltip spring entrance (stiffness 260 / damping 10),
          the subtle cursor-driven tilt springs, and the dual bottom gradient
          accent lines (emerald + sky). Deliberately rendered without
          AnimatePresence: AnimatePresence would gate the unmount on the
          underdamped entrance springs, and the spec requires the tooltip to
          disappear immediately when the hover ends. */}
      {showCountryTooltip && hoveredCountry && (
        <motion.div
          className="pointer-events-none fixed top-0 left-0 z-40"
          style={{ x: tooltipX, y: tooltipY }}
        >
          <motion.div
            ref={tooltipRef}
            initial={{ opacity: 0, y: 20, scale: 0.6 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: {
                type: "spring",
                stiffness: 260,
                damping: 10,
              },
            }}
            style={{
              rotate: tooltipRotate,
              translateX: tooltipTranslateX,
              whiteSpace: "nowrap",
            }}
            className="relative flex flex-col items-center justify-center rounded-md bg-foreground px-4 py-2 text-xs shadow-xl"
          >
            <div className="absolute inset-x-10 z-30 w-[20%] -bottom-px bg-gradient-to-r from-transparent via-emerald-500 to-transparent h-px" />
            <div className="absolute left-10 w-[40%] z-30 -bottom-px bg-gradient-to-r from-transparent via-sky-500 to-transparent h-px" />
            <div className="font-bold text-background relative z-30 text-base">
              {hoveredCountry.name}
            </div>
            <div className="text-muted-foreground text-xs">
              {hoveredTitleLabel}
            </div>
          </motion.div>
        </motion.div>
      )}
    </div>
  );
}
