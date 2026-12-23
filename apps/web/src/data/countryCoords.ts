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
  AF: { code: "AF", lat: 33.9, lng: 67.7, name: "Afghanistan" },
  AL: { code: "AL", lat: 41.2, lng: 20.2, name: "Albania" },
  DZ: { code: "DZ", lat: 28.0, lng: 3.0, name: "Algeria" },
  AD: { code: "AD", lat: 42.5, lng: 1.6, name: "Andorra" },
  AO: { code: "AO", lat: -11.2, lng: 17.5, name: "Angola" },
  AG: { code: "AG", lat: 17.1, lng: -61.8, name: "Antigua and Barbuda" },
  AR: { code: "AR", lat: -34.6, lng: -58.4, name: "Argentina" },
  AM: { code: "AM", lat: 40.2, lng: 45.1, name: "Armenia" },
  AU: { code: "AU", lat: -25.3, lng: 133.8, name: "Australia" },
  AT: { code: "AT", lat: 47.5, lng: 14.2, name: "Austria" },
  AZ: { code: "AZ", lat: 40.4, lng: 47.5, name: "Azerbaijan" },
  BS: { code: "BS", lat: 25.1, lng: -77.3, name: "Bahamas" },
  BH: { code: "BH", lat: 26.1, lng: 50.6, name: "Bahrain" },
  BD: { code: "BD", lat: 23.7, lng: 90.4, name: "Bangladesh" },
  BB: { code: "BB", lat: 13.2, lng: -59.6, name: "Barbados" },
  BY: { code: "BY", lat: 53.7, lng: 27.9, name: "Belarus" },
  BE: { code: "BE", lat: 50.5, lng: 4.2, name: "Belgium" },
  BZ: { code: "BZ", lat: 17.3, lng: -88.5, name: "Belize" },
  BJ: { code: "BJ", lat: 9.3, lng: 2.3, name: "Benin" },
  BT: { code: "BT", lat: 27.5, lng: 90.4, name: "Bhutan" },
  BO: { code: "BO", lat: -16.3, lng: -63.6, name: "Bolivia" },
  BA: { code: "BA", lat: 44.0, lng: 18.0, name: "Bosnia and Herzegovina" },
  BW: { code: "BW", lat: -22.3, lng: 24.5, name: "Botswana" },
  BR: { code: "BR", lat: -14.2, lng: -51.9, name: "Brazil" },
  BN: { code: "BN", lat: 4.5, lng: 114.4, name: "Brunei" },
  BG: { code: "BG", lat: 42.7, lng: 25.3, name: "Bulgaria" },
  BF: { code: "BF", lat: 12.2, lng: -1.5, name: "Burkina Faso" },
  BI: { code: "BI", lat: -3.4, lng: 29.9, name: "Burundi" },
  KH: { code: "KH", lat: 12.6, lng: 104.9, name: "Cambodia" },
  CM: { code: "CM", lat: 7.4, lng: 12.4, name: "Cameroon" },
  CA: { code: "CA", lat: 56.1, lng: -106.3, name: "Canada" },
  CV: { code: "CV", lat: 16.1, lng: -24.1, name: "Cabo Verde" },
  CF: { code: "CF", lat: 6.6, lng: 20.9, name: "Central African Republic" },
  TD: { code: "TD", lat: 15.4, lng: 18.7, name: "Chad" },
  CL: { code: "CL", lat: -35.7, lng: -71.5, name: "Chile" },
  CN: { code: "CN", lat: 35.9, lng: 104.1, name: "China" },
  CO: { code: "CO", lat: 4.6, lng: -74.1, name: "Colombia" },
  KM: { code: "KM", lat: -11.8, lng: 43.5, name: "Comoros" },
  CD: { code: "CD", lat: -4.0, lng: 21.8, name: "Congo (Democratic Republic)" },
  CG: { code: "CG", lat: -0.2, lng: 15.8, name: "Congo (Republic)" },
  CR: { code: "CR", lat: 9.7, lng: -83.8, name: "Costa Rica" },
  CI: { code: "CI", lat: 7.6, lng: -5.3, name: "Côte d'Ivoire" },
  HR: { code: "HR", lat: 45.2, lng: 15.3, name: "Croatia" },
  CU: { code: "CU", lat: 21.5, lng: -79.7, name: "Cuba" },
  CY: { code: "CY", lat: 35.1, lng: 33.4, name: "Cyprus" },
  CZ: { code: "CZ", lat: 49.7, lng: 15.5, name: "Czechia" },
  DK: { code: "DK", lat: 56.2, lng: 9.5, name: "Denmark" },
  DJ: { code: "DJ", lat: 11.8, lng: 42.6, name: "Djibouti" },
  DM: { code: "DM", lat: 15.4, lng: -61.4, name: "Dominica" },
  DO: { code: "DO", lat: 18.8, lng: -70.4, name: "Dominican Republic" },
  EC: { code: "EC", lat: -1.8, lng: -78.2, name: "Ecuador" },
  EG: { code: "EG", lat: 26.1, lng: 30.1, name: "Egypt" },
  SV: { code: "SV", lat: 13.7, lng: -88.9, name: "El Salvador" },
  GQ: { code: "GQ", lat: 1.7, lng: 10.5, name: "Equatorial Guinea" },
  ER: { code: "ER", lat: 15.2, lng: 38.8, name: "Eritrea" },
  EE: { code: "EE", lat: 58.7, lng: 25.8, name: "Estonia" },
  SZ: { code: "SZ", lat: -26.5, lng: 31.5, name: "Eswatini" },
  ET: { code: "ET", lat: 9.1, lng: 40.5, name: "Ethiopia" },
  FJ: { code: "FJ", lat: -17.7, lng: 178.1, name: "Fiji" },
  FI: { code: "FI", lat: 61.9, lng: 25.7, name: "Finland" },
  FR: { code: "FR", lat: 46.2, lng: 2.2, name: "France" },
  GA: { code: "GA", lat: -0.8, lng: 11.6, name: "Gabon" },
  GM: { code: "GM", lat: 13.4, lng: -15.3, name: "Gambia" },
  GE: { code: "GE", lat: 42.3, lng: 43.5, name: "Georgia" },
  DE: { code: "DE", lat: 51.1, lng: 10.4, name: "Germany" },
  GH: { code: "GH", lat: 7.9, lng: -1.2, name: "Ghana" },
  GR: { code: "GR", lat: 39.1, lng: 21.8, name: "Greece" },
  GD: { code: "GD", lat: 12.3, lng: -61.5, name: "Grenada" },
  GT: { code: "GT", lat: 15.7, lng: -90.2, name: "Guatemala" },
  GN: { code: "GN", lat: 9.9, lng: -9.7, name: "Guinea" },
  GW: { code: "GW", lat: 11.8, lng: -15.3, name: "Guinea-Bissau" },
  GY: { code: "GY", lat: 4.8, lng: -58.9, name: "Guyana" },
  HT: { code: "HT", lat: 18.9, lng: -72.3, name: "Haiti" },
  HN: { code: "HN", lat: 15.2, lng: -86.3, name: "Honduras" },
  HU: { code: "HU", lat: 47.1, lng: 19.5, name: "Hungary" },
  IS: { code: "IS", lat: 64.9, lng: -18.1, name: "Iceland" },
  IN: { code: "IN", lat: 20.6, lng: 78.9, name: "India" },
  ID: { code: "ID", lat: -0.8, lng: 113.9, name: "Indonesia" },
  IR: { code: "IR", lat: 32.4, lng: 53.7, name: "Iran" },
  IQ: { code: "IQ", lat: 33.2, lng: 43.7, name: "Iraq" },
  IE: { code: "IE", lat: 53.1, lng: -8.2, name: "Ireland" },
  IL: { code: "IL", lat: 31.0, lng: 34.8, name: "Israel" },
  IT: { code: "IT", lat: 41.9, lng: 12.5, name: "Italy" },
  JM: { code: "JM", lat: 18.2, lng: -77.5, name: "Jamaica" },
  JP: { code: "JP", lat: 36.2, lng: 138.3, name: "Japan" },
  JO: { code: "JO", lat: 30.6, lng: 36.2, name: "Jordan" },
  KZ: { code: "KZ", lat: 48.0, lng: 67.0, name: "Kazakhstan" },
  KE: { code: "KE", lat: -0.9, lng: 37.9, name: "Kenya" },
  KI: { code: "KI", lat: -3.4, lng: -169.6, name: "Kiribati" },
  KP: { code: "KP", lat: 40.0, lng: 127.0, name: "North Korea" },
  KR: { code: "KR", lat: 35.9, lng: 127.8, name: "South Korea" },
  KW: { code: "KW", lat: 29.3, lng: 47.7, name: "Kuwait" },
  KG: { code: "KG", lat: 41.3, lng: 74.3, name: "Kyrgyzstan" },
  LA: { code: "LA", lat: 19.9, lng: 102.5, name: "Laos" },
  LV: { code: "LV", lat: 56.9, lng: 24.9, name: "Latvia" },
  LB: { code: "LB", lat: 33.9, lng: 35.9, name: "Lebanon" },
  LS: { code: "LS", lat: -29.6, lng: 28.3, name: "Lesotho" },
  LR: { code: "LR", lat: 6.4, lng: -9.4, name: "Liberia" },
  LY: { code: "LY", lat: 26.3, lng: 17.2, name: "Libya" },
  LI: { code: "LI", lat: 47.2, lng: 9.5, name: "Liechtenstein" },
  LT: { code: "LT", lat: 55.2, lng: 23.9, name: "Lithuania" },
  LU: { code: "LU", lat: 49.8, lng: 6.1, name: "Luxembourg" },
  MG: { code: "MG", lat: -18.8, lng: 46.9, name: "Madagascar" },
  MW: { code: "MW", lat: -13.3, lng: 34.3, name: "Malawi" },
  MY: { code: "MY", lat: 4.2, lng: 101.9, name: "Malaysia" },
  MV: { code: "MV", lat: 3.2, lng: 73.2, name: "Maldives" },
  ML: { code: "ML", lat: 17.6, lng: -3.9, name: "Mali" },
  MT: { code: "MT", lat: 35.9, lng: 14.4, name: "Malta" },
  MH: { code: "MH", lat: 7.1, lng: 171.2, name: "Marshall Islands" },
  MR: { code: "MR", lat: 21.0, lng: -10.0, name: "Mauritania" },
  MU: { code: "MU", lat: -20.3, lng: 57.5, name: "Mauritius" },
  MX: { code: "MX", lat: 23.6, lng: -102.5, name: "Mexico" },
  FM: { code: "FM", lat: 7.4, lng: 150.6, name: "Micronesia" },
  MD: { code: "MD", lat: 47.3, lng: 28.6, name: "Moldova" },
  MC: { code: "MC", lat: 43.7, lng: 7.4, name: "Monaco" },
  MN: { code: "MN", lat: 46.9, lng: 103.8, name: "Mongolia" },
  ME: { code: "ME", lat: 42.7, lng: 19.2, name: "Montenegro" },
  MA: { code: "MA", lat: 31.8, lng: -7.1, name: "Morocco" },
  MZ: { code: "MZ", lat: -18.7, lng: 35.0, name: "Mozambique" },
  MM: { code: "MM", lat: 21.9, lng: 95.9, name: "Myanmar" },
  NA: { code: "NA", lat: -22.1, lng: 17.5, name: "Namibia" },
  NR: { code: "NR", lat: -0.5, lng: 166.9, name: "Nauru" },
  NP: { code: "NP", lat: 28.4, lng: 83.8, name: "Nepal" },
  NL: { code: "NL", lat: 52.1, lng: 5.3, name: "Netherlands" },
  NZ: { code: "NZ", lat: -40.9, lng: 174.9, name: "New Zealand" },
  NI: { code: "NI", lat: 12.9, lng: -85.2, name: "Nicaragua" },
  NE: { code: "NE", lat: 17.6, lng: 8.0, name: "Niger" },
  NG: { code: "NG", lat: 9.1, lng: 8.7, name: "Nigeria" },
  MK: { code: "MK", lat: 41.7, lng: 21.7, name: "North Macedonia" },
  NO: { code: "NO", lat: 60.4, lng: 8.4, name: "Norway" },
  OM: { code: "OM", lat: 21.5, lng: 55.9, name: "Oman" },
  PK: { code: "PK", lat: 30.4, lng: 69.4, name: "Pakistan" },
  PW: { code: "PW", lat: 7.5, lng: 134.6, name: "Palau" },
  PA: { code: "PA", lat: 9.0, lng: -80.0, name: "Panama" },
  PG: { code: "PG", lat: -6.3, lng: 144.2, name: "Papua New Guinea" },
  PY: { code: "PY", lat: -23.4, lng: -58.4, name: "Paraguay" },
  PE: { code: "PE", lat: -9.2, lng: -75.0, name: "Peru" },
  PH: { code: "PH", lat: 12.8, lng: 121.8, name: "Philippines" },
  PL: { code: "PL", lat: 51.9, lng: 19.1, name: "Poland" },
  PT: { code: "PT", lat: 39.4, lng: -8.0, name: "Portugal" },
  QA: { code: "QA", lat: 25.4, lng: 51.2, name: "Qatar" },
  RO: { code: "RO", lat: 45.9, lng: 24.9, name: "Romania" },
  RU: { code: "RU", lat: 61.5, lng: 105.3, name: "Russia" },
  RW: { code: "RW", lat: -1.9, lng: 29.9, name: "Rwanda" },
  KN: { code: "KN", lat: 17.4, lng: -62.8, name: "Saint Kitts and Nevis" },
  LC: { code: "LC", lat: 13.9, lng: -60.9, name: "Saint Lucia" },
  VC: { code: "VC", lat: 12.9, lng: -61.2, name: "Saint Vincent and the Grenadines" },
  WS: { code: "WS", lat: -13.8, lng: -172.0, name: "Samoa" },
  SM: { code: "SM", lat: 43.9, lng: 12.4, name: "San Marino" },
  ST: { code: "ST", lat: 0.2, lng: 6.6, name: "Sao Tome and Principe" },
  SA: { code: "SA", lat: 23.4, lng: 45.1, name: "Saudi Arabia" },
  SN: { code: "SN", lat: 14.5, lng: -14.5, name: "Senegal" },
  RS: { code: "RS", lat: 44.1, lng: 20.9, name: "Serbia" },
  SC: { code: "SC", lat: -4.6, lng: 55.5, name: "Seychelles" },
  SL: { code: "SL", lat: 8.5, lng: -11.8, name: "Sierra Leone" },
  SG: { code: "SG", lat: 1.4, lng: 103.8, name: "Singapore" },
  SK: { code: "SK", lat: 48.7, lng: 19.5, name: "Slovakia" },
  SI: { code: "SI", lat: 46.1, lng: 14.9, name: "Slovenia" },
  SB: { code: "SB", lat: -9.1, lng: 159.7, name: "Solomon Islands" },
  SO: { code: "SO", lat: 5.1, lng: 46.2, name: "Somalia" },
  ZA: { code: "ZA", lat: -30.2, lng: 22.9, name: "South Africa" },
  SS: { code: "SS", lat: 7.0, lng: 29.0, name: "South Sudan" },
  ES: { code: "ES", lat: 40.1, lng: -3.7, name: "Spain" },
  LK: { code: "LK", lat: 7.9, lng: 80.8, name: "Sri Lanka" },
  SD: { code: "SD", lat: 15.0, lng: 30.4, name: "Sudan" },
  SR: { code: "SR", lat: 3.9, lng: -56.0, name: "Suriname" },
  SE: { code: "SE", lat: 60.1, lng: 18.6, name: "Sweden" },
  CH: { code: "CH", lat: 46.8, lng: 8.2, name: "Switzerland" },
  SY: { code: "SY", lat: 34.8, lng: 38.9, name: "Syria" },
  TW: { code: "TW", lat: 23.6, lng: 121.0, name: "Taiwan" },
  TJ: { code: "TJ", lat: 39.0, lng: 71.0, name: "Tajikistan" },
  TZ: { code: "TZ", lat: -6.4, lng: 34.8, name: "Tanzania" },
  TH: { code: "TH", lat: 15.8, lng: 100.8, name: "Thailand" },
  TL: { code: "TL", lat: -8.9, lng: 125.9, name: "Timor-Leste" },
  TG: { code: "TG", lat: 8.6, lng: 0.8, name: "Togo" },
  TO: { code: "TO", lat: -21.2, lng: -175.2, name: "Tonga" },
  TT: { code: "TT", lat: 10.7, lng: -61.2, name: "Trinidad and Tobago" },
  TN: { code: "TN", lat: 33.9, lng: 9.5, name: "Tunisia" },
  TR: { code: "TR", lat: 38.7, lng: 35.2, name: "Türkiye" },
  TM: { code: "TM", lat: 38.9, lng: 59.6, name: "Turkmenistan" },
  TV: { code: "TV", lat: -8.5, lng: 179.2, name: "Tuvalu" },
  UG: { code: "UG", lat: 1.4, lng: 32.3, name: "Uganda" },
  UA: { code: "UA", lat: 48.4, lng: 31.2, name: "Ukraine" },
  AE: { code: "AE", lat: 23.6, lng: 53.7, name: "United Arab Emirates" },
  GB: { code: "GB", lat: 54.7, lng: -3.5, name: "United Kingdom" },
  US: { code: "US", lat: 37.1, lng: -95.7, name: "United States" },
  UY: { code: "UY", lat: -32.5, lng: -55.8, name: "Uruguay" },
  UZ: { code: "UZ", lat: 41.4, lng: 63.6, name: "Uzbekistan" },
  VU: { code: "VU", lat: -15.4, lng: 167.0, name: "Vanuatu" },
  VA: { code: "VA", lat: 41.9, lng: 12.5, name: "Vatican City" },
  VE: { code: "VE", lat: 6.4, lng: -66.6, name: "Venezuela" },
  VN: { code: "VN", lat: 14.1, lng: 108.2, name: "Vietnam" },
  YE: { code: "YE", lat: 15.6, lng: 48.3, name: "Yemen" },
  ZM: { code: "ZM", lat: -13.1, lng: 27.8, name: "Zambia" },
  ZW: { code: "ZW", lat: -19.0, lng: 29.2, name: "Zimbabwe" },
  HK: { code: "HK", lat: 22.3, lng: 114.2, name: "Hong Kong" },
  MO: { code: "MO", lat: 22.2, lng: 113.6, name: "Macao" },
  PR: { code: "PR", lat: 18.2, lng: -66.4, name: "Puerto Rico" },
  PS: { code: "PS", lat: 31.9, lng: 35.2, name: "Palestine" },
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
