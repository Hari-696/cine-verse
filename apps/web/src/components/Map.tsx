import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useMapData } from "../hooks/useMapData";
import { useProfile } from "../hooks/useProfile";
import { useTheme } from "../lib/theme";
import { countryCentroid } from "../lib/country-centroids";
import { type MapCountry, type MapTitle } from "../lib/map";
import { type Rank, isRank } from "@cine-verse/contracts";

const rankStyles: Record<Rank, string> = {
  1: "border-rose-400/30 bg-rose-400/10 text-rose-200",
  2: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  3: "border-violet-400/30 bg-violet-400/10 text-violet-200",
  4: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200",
  5: "border-slate-400/30 bg-slate-400/10 text-slate-300",
};

const DARK_TILE_URL = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
const LIGHT_TILE_URL = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
const TILE_ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors © CARTO';

const HOME_COLOR = "#22d3ee";
const COUNTRY_COLOR = "#15803d";

const DEFAULT_CENTER: [number, number] = [20, 0];
const DEFAULT_ZOOM = 2;

function providerChips(providers: MapTitle["providersInCountry"]): string {
  return providers
    .slice(0, 3)
    .map((provider) => provider.name)
    .join(", ");
}

function rankBadgeEl(rank: number): HTMLSpanElement {
  // The database constrains watchlist rank to 1–5.
  const safeRank: Rank = (isRank(rank) ? rank : 3) as Rank;
  const span = document.createElement("span");
  span.className = `inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide ${rankStyles[safeRank]}`;
  span.textContent = `R${safeRank}`;
  return span;
}

function buildPopupContent(country: MapCountry): HTMLElement {
  const container = document.createElement("div");
  container.className = "map-popup p-2";
  container.style.minWidth = "230px";
  container.style.maxWidth = "260px";

  const header = document.createElement("h3");
  header.className = "text-sm font-bold mb-1 leading-none";
  header.style.color = country.isHome ? HOME_COLOR : "inherit";
  header.textContent = country.isHome
    ? `🏠 ${country.name} (your region)`
    : country.name;
  container.appendChild(header);

  const count = document.createElement("p");
  count.className = "text-[11px] text-muted-foreground mb-2 leading-none";
  count.textContent =
    country.titleCount === 0
      ? "No streamable watchlist titles here yet."
      : `${country.titleCount} title${
          country.titleCount === 1 ? "" : "s"
          } streamable`;
  container.appendChild(count);

  if (country.titleCount > 0) {
    const list = document.createElement("ul");
    list.className = "map-popup-list";
    list.style.padding = "0";
    list.style.margin = "0";
    list.style.listStyle = "none";

    for (const title of country.titles) {
      const item = document.createElement("li");
      item.className =
        "flex items-start gap-2 mb-2 last:mb-0 border-b border-border/50 pb-1 last:border-0";
      item.style.fontSize = "12px";

      const poster = document.createElement("div");
      poster.className = "shrink-0";
      poster.style.width = "34px";
      poster.style.height = "50px";
      poster.style.background = "#272144";
      poster.style.borderRadius = "4px";
      poster.style.overflow = "hidden";
      if (title.posterUrl) {
        const img = document.createElement("img");
        img.src = title.posterUrl;
        img.alt = title.title;
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.objectFit = "cover";
        img.style.display = "block";
        poster.appendChild(img);
      } else {
        const initials = document.createElement("span");
        initials.className = "flex h-full w-full items-center justify-center text-[10px] font-bold text-white/60";
        initials.textContent = title.title
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((word) => word[0]?.toUpperCase())
          .join("");
        poster.appendChild(initials);
      }
      item.appendChild(poster);

      const body = document.createElement("div");
      body.className = "flex-1 min-w-0";

      const titleEl = document.createElement("div");
      titleEl.className = "font-medium leading-tight";
      titleEl.textContent = title.title;
      body.appendChild(titleEl);

      const meta = document.createElement("div");
      meta.className = "flex items-center gap-2 mt-0.5";
      meta.style.fontSize = "11px";
      meta.style.color = "var(--muted-foreground)";

      const rankEl = document.createElement("div");
      rankEl.appendChild(rankBadgeEl(title.rank));
      meta.appendChild(rankEl);

      const providersEl = document.createElement("span");
      providersEl.className = "text-muted-foreground truncate";
      providersEl.textContent = providerChips(title.providersInCountry);
      meta.appendChild(providersEl);

      body.appendChild(meta);
      item.appendChild(body);
      list.appendChild(item);
    }
    container.appendChild(list);
  }

  return container;
}

export function Map() {
  const mapData = useMapData();
  const profile = useProfile();
  const { theme } = useTheme();
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<MapCountry | null>(null);

  const countries = useMemo(() => mapData.data ?? [], [mapData.data]);
  const homeCountry = profile.data?.country ?? null;
  const tileUrl = theme === "dark" ? DARK_TILE_URL : LIGHT_TILE_URL;

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    const map = L.map(mapRef.current, {
      zoomControl: true,
      attributionControl: true,
      touchZoom: true,
      scrollWheelZoom: true,
      minZoom: 2,
      worldCopyJump: false,
      maxBounds: [[-85, -180], [85, 180]],
      maxBoundsViscosity: 1.0,
    });
    const tileLayer = L.tileLayer(tileUrl, {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 19,
      noWrap: true,
    }).addTo(map);

    tileLayerRef.current = tileLayer;
    mapInstanceRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      layerGroupRef.current?.clearLayers();
      tileLayerRef.current?.remove();
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      layerGroupRef.current = null;
    };
  }, [tileUrl]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    const latlngs: L.LatLngExpression[] = [];
    const homeMarker = countryCentroid(homeCountry);
    if (homeMarker) latlngs.push(homeMarker);

    for (const country of countries) {
      const centroid = countryCentroid(country.code);
      if (!centroid) continue;
      const [lat, lng] = centroid;
      latlngs.push([lat, lng]);

      const isHome = country.isHome;
      const circle = L.circleMarker([lat, lng], {
        radius: isHome ? 11 : Math.min(14, Math.max(6, 4 + country.titleCount * 2)),
        color: isHome ? HOME_COLOR : COUNTRY_COLOR,
        fillColor: isHome ? HOME_COLOR : COUNTRY_COLOR,
        fillOpacity: isHome ? 0.7 : 0.55,
        weight: isHome ? 3 : 2,
      }).addTo(layerGroup);

      circle.bindPopup(buildPopupContent(country), {
        maxWidth: 260,
        className: "leaflet-popup-custom",
      });
      circle.on("click", () => {
        map.flyTo([lat, lng], isHome ? 5 : 6, { duration: 1 });
        setSelectedCountry(country);
      });
    }

    if (latlngs.length > 0) {
      map.fitBounds(latlngs as L.LatLngBoundsExpression, {
        padding: [60, 60],
        maxZoom: 6,
      });
    } else if (homeMarker) {
      map.setView(homeMarker, 4);
    } else {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    }
  }, [countries, homeCountry]);

  if (mapData.isLoading) {
    return (
      <div className="map-container flex h-[600px] w-full items-center justify-center">
        <div className="text-sm text-muted-foreground">Loading your map…</div>
      </div>
    );
  }
  if (mapData.error) {
    return (
      <div className="panel p-8 text-center">
        <p className="text-sm text-destructive">
          {mapData.error.message ?? "Could not load the map."}
        </p>
        <button
          className="button-primary mt-4"
          onClick={() => void mapData.refetch()}
        >
          Reload map
        </button>
      </div>
    );
  }

  const hasHomeCountry = Boolean(homeCountry);

  return (
    <div className="relative z-0 overflow-hidden rounded-xl border border-border bg-card h-[600px] w-full">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-2 h-full w-full p-2">
        <div className="h-full w-full min-w-0 rounded-lg overflow-hidden" ref={mapRef} />
        <aside className="bg-card text-card-foreground border border-border rounded-xl flex flex-col h-full overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h2 className="text-sm font-bold">Regions</h2>
            <p className="text-xs text-muted-foreground">
              {countries.length} region{countries.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {!hasHomeCountry ? (
              <div className="rounded-lg border border-dashed border-border bg-muted p-3 text-xs text-muted-foreground text-center">
                Set your country in Settings to center the map on your region.
              </div>
            ) : null}
            {countries.map((country) => (
              <button
                key={country.code}
                type="button"
                onClick={() => {
                  const centroid = countryCentroid(country.code);
                  if (!centroid) return;
                  const map = mapInstanceRef.current;
                  if (!map) return;
                  map.flyTo(centroid, country.isHome ? 5 : 6, { duration: 1 });
                  setSelectedCountry(country);
                }}
                className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition ${
                  selectedCountry?.code === country.code
                    ? "border-accent bg-accent/10 text-accent-bright"
                    : country.isHome
                      ? "border-cyan-400/30 bg-cyan-400/5 text-cyan-200"
                      : "border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <div className="shrink-0" style={{ width: 8, height: 8, borderRadius: "50%", background: country.isHome ? HOME_COLOR : COUNTRY_COLOR }} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="font-medium truncate">{country.name}</span>
                    {country.isHome && <span className="text-[10px] font-bold text-cyan-400">home</span>}
                  </div>
                  <span className="text-[11px] text-muted-foreground truncate">
                    {country.titleCount} title{country.titleCount === 1 ? "" : "s"}
                  </span>
                </div>
              </button>
            ))}
            {countries.length === 0 && (
              <p className="text-xs text-muted-foreground text-center">
                Add titles to your watchlist and view their detail pages to see
                where they stream.
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
