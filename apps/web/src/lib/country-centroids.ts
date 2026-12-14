/** Approximate latitude/longitude centroid for each supported country code.
 *
 * Used only to place map markers. No external geocoding API is called, keeping
 * this page within the $0 free-tier constraint (Leaflet + OpenStreetMap tiles).
 */
export type CountryCentroid = [latitude: number, longitude: number];

export const COUNTRY_CENTROIDS: Record<string, CountryCentroid> = {
  AR: [-34.6, -58.4],
  AU: [-25.3, 133.8],
  AT: [47.5, 13.3],
  BE: [50.5, 4.0],
  BR: [-14.2, -51.9],
  CA: [56.1, -106.3],
  CL: [-35.7, -71.5],
  CN: [35.0, 103.0],
  CO: [4.6, -74.1],
  CZ: [49.8, 15.5],
  DK: [56.3, 9.5],
  EG: [26.0, 30.0],
  FI: [61.9, 25.7],
  FR: [46.2, 2.2],
  DE: [51.1, 10.4],
  GR: [39.0, 22.0],
  HK: [22.3, 114.1],
  HU: [47.1, 19.5],
  IN: [20.5, 78.9],
  ID: [-0.8, 113.9],
  IE: [53.1, -8.0],
  IL: [31.0, 34.8],
  IT: [41.8, 12.5],
  JP: [36.2, 138.2],
  KE: [-0.6, 37.9],
  KR: [35.9, 127.7],
  MY: [4.2, 101.9],
  MX: [23.6, -102.5],
  NL: [52.3, 5.7],
  NZ: [-40.9, 174.8],
  NG: [9.0, 8.6],
  NO: [60.4, 8.4],
  PH: [12.8, 121.7],
  PL: [51.9, 19.1],
  PT: [39.3, -8.0],
  RO: [45.9, 24.9],
  RU: [61.5, 105.3],
  SA: [23.8, 45.0],
  SE: [60.1, 18.6],
  SG: [1.3, 103.8],
  ZA: [-30.5, 22.9],
  ES: [40.0, -3.7],
  CH: [46.8, 8.2],
  TH: [15.0, 100.7],
  TR: [38.9, 35.2],
  TW: [23.6, 120.9],
  AE: [23.4, 53.8],
  GB: [55.3, -3.4],
  US: [37.0, -95.7],
  VN: [14.0, 108.0],
} as const;

export function countryCentroid(code: string | null): CountryCentroid | null {
  if (!code) return null;
  return COUNTRY_CENTROIDS[code] ?? null;
}
