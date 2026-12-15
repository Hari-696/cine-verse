/**
 * Country coordinate dataset for the CineGlobe homepage.
 *
 * ISO-3166 alpha-2 country codes mapped to `{ lat, lng, name }` country
 * centers, plus lightweight GeoJSON polygons used for click-to-zoom.
 *
 * The polygon set is intentionally small (an 8-point ring around each
 * country center) so the polygons layer stays cheap to render and hit-test
 * while still being large enough to tap on a globe view.
 */

export interface CountryCoord {
  code: string;
  lat: number;
  lng: number;
  name: string;
}

export const COUNTRY_COORDS: Record<string, CountryCoord> = {
  AR: { code: "AR", lat: -34.6, lng: -58.4, name: "Argentina" },
  AU: { code: "AU", lat: -25.3, lng: 133.8, name: "Australia" },
  AT: { code: "AT", lat: 47.5, lng: 14.2, name: "Austria" },
  BE: { code: "BE", lat: 50.5, lng: 4.2, name: "Belgium" },
  BR: { code: "BR", lat: -14.2, lng: -51.9, name: "Brazil" },
  CA: { code: "CA", lat: 56.1, lng: -106.3, name: "Canada" },
  CL: { code: "CL", lat: -35.7, lng: -71.5, name: "Chile" },
  CN: { code: "CN", lat: 35.9, lng: 104.1, name: "China" },
  CO: { code: "CO", lat: 4.6, lng: -74.1, name: "Colombia" },
  CZ: { code: "CZ", lat: 49.7, lng: 15.5, name: "Czechia" },
  DK: { code: "DK", lat: 56.2, lng: 9.5, name: "Denmark" },
  EG: { code: "EG", lat: 26.1, lng: 30.1, name: "Egypt" },
  FI: { code: "FI", lat: 61.9, lng: 25.7, name: "Finland" },
  FR: { code: "FR", lat: 46.2, lng: 2.2, name: "France" },
  DE: { code: "DE", lat: 51.1, lng: 10.4, name: "Germany" },
  GR: { code: "GR", lat: 39.1, lng: 21.8, name: "Greece" },
  HK: { code: "HK", lat: 22.3, lng: 114.2, name: "Hong Kong" },
  HU: { code: "HU", lat: 47.1, lng: 19.5, name: "Hungary" },
  IN: { code: "IN", lat: 20.6, lng: 78.9, name: "India" },
  ID: { code: "ID", lat: -0.8, lng: 113.9, name: "Indonesia" },
  IE: { code: "IE", lat: 53.1, lng: -8.2, name: "Ireland" },
  IL: { code: "IL", lat: 31.0, lng: 34.8, name: "Israel" },
  IT: { code: "IT", lat: 41.9, lng: 12.5, name: "Italy" },
  JP: { code: "JP", lat: 36.2, lng: 138.3, name: "Japan" },
  KE: { code: "KE", lat: -0.9, lng: 37.9, name: "Kenya" },
  MY: { code: "MY", lat: 4.2, lng: 101.9, name: "Malaysia" },
  MX: { code: "MX", lat: 23.6, lng: -102.5, name: "Mexico" },
  NL: { code: "NL", lat: 52.1, lng: 5.3, name: "Netherlands" },
  NZ: { code: "NZ", lat: -40.9, lng: 174.9, name: "New Zealand" },
  NG: { code: "NG", lat: 9.1, lng: 8.7, name: "Nigeria" },
  NO: { code: "NO", lat: 60.4, lng: 8.4, name: "Norway" },
  PH: { code: "PH", lat: 12.8, lng: 121.8, name: "Philippines" },
  PL: { code: "PL", lat: 51.9, lng: 19.1, name: "Poland" },
  PT: { code: "PT", lat: 39.4, lng: -8.0, name: "Portugal" },
  RO: { code: "RO", lat: 45.9, lng: 24.9, name: "Romania" },
  SA: { code: "SA", lat: 23.4, lng: 45.1, name: "Saudi Arabia" },
  SG: { code: "SG", lat: 1.4, lng: 103.8, name: "Singapore" },
  ZA: { code: "ZA", lat: -30.2, lng: 22.9, name: "South Africa" },
  KR: { code: "KR", lat: 35.9, lng: 127.8, name: "South Korea" },
  ES: { code: "ES", lat: 40.1, lng: -3.7, name: "Spain" },
  SE: { code: "SE", lat: 60.1, lng: 18.6, name: "Sweden" },
  CH: { code: "CH", lat: 46.8, lng: 8.2, name: "Switzerland" },
  TW: { code: "TW", lat: 23.6, lng: 121.0, name: "Taiwan" },
  TH: { code: "TH", lat: 15.8, lng: 100.8, name: "Thailand" },
  TR: { code: "TR", lat: 38.7, lng: 35.2, name: "T\u00fcrkiye" },
  AE: { code: "AE", lat: 23.6, lng: 53.7, name: "United Arab Emirates" },
  GB: { code: "GB", lat: 54.7, lng: -3.5, name: "United Kingdom" },
  US: { code: "US", lat: 37.1, lng: -95.7, name: "United States" },
  VN: { code: "VN", lat: 14.1, lng: 108.2, name: "Vietnam" },
} as const;

export const COUNTRY_CODES = Object.keys(COUNTRY_COORDS);

/** Lookup a country's coordinates by ISO-3166 alpha-2 code. */
export function countryCoordsForCode(code: string | null): CountryCoord | null {
  if (!code) return null;
  return COUNTRY_COORDS[code.toUpperCase()] ?? null;
}

/** Lightweight 8-point ring polygon around a country center, in [lng, lat]. */
function countryRing(code: string): [number, number][][] | null {
  const country = COUNTRY_COORDS[code];
  if (!country) return null;
  const radiusLng = 4.5;
  const radiusLat = 2.6;
  const ring: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    ring.push([country.lng + Math.cos(angle) * radiusLng, country.lat + Math.sin(angle) * radiusLat]);
  }
  ring.push(ring[0] as [number, number]);
  return [ring];
}

/** Minimal GeoJSON subset used by the globe polygons layer. */
interface GeoJSONPolygon {
  type: "Polygon";
  coordinates: [number, number][][];
}

interface GeoJSONFeature<P = unknown> {
  type: "Feature";
  properties: P;
  geometry: GeoJSONPolygon;
}

interface GeoJSONFeatureCollection<P = unknown> {
  type: "FeatureCollection";
  features: GeoJSONFeature<P>[];
}

/** Country ring polygons keyed by ISO-3166 alpha-2 code, as GeoJSON features. */
export const COUNTRY_POLYGONS: GeoJSONFeatureCollection<{ code: string }> = {
  type: "FeatureCollection",
  features: COUNTRY_CODES.map((code) => ({
    type: "Feature",
    properties: { code },
    geometry: { type: "Polygon", coordinates: countryRing(code)! },
  })),
};
