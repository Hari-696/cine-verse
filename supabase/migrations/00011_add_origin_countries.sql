-- Store the ISO-3166-1 alpha-2 country(ies) where each title originates.
-- Populated from TMDB origin_country / production_countries and AniList
-- countryOfOrigin during catalog ingestion and detail refresh.
ALTER TABLE public.media_items
  ADD COLUMN origin_countries text[] NOT NULL DEFAULT '{}'
    CHECK (array_to_string(origin_countries, ',') ~ '^([A-Z]{2}(,[A-Z]{2})*)?$');

CREATE INDEX media_items_origin_countries_idx
  ON public.media_items USING gin (origin_countries);
