import { Map } from "../components/Map";

export function MapPage() {
  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">
            Geographic discovery
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-[-0.04em] sm:text-4xl">
            Map
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Your watchlist, pinned to where each movie, series, and anime comes
            from. Built on OpenStreetMap tiles—no paid maps API required.
          </p>
        </div>
      </div>
      <Map />
    </div>
  );
}
