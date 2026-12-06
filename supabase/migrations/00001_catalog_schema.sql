-- Cine-Verse catalog. Only trusted server roles may write these tables.
-- gen_random_uuid() is built into PostgreSQL 15; no extension is required.

CREATE TABLE public.media_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('movie', 'tv', 'anime')),
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  original_title text,
  overview text NOT NULL DEFAULT '',
  poster_url text,
  backdrop_url text,
  release_date date,
  year integer CHECK (year IS NULL OR year BETWEEN 1800 AND 2200),
  runtime_minutes integer CHECK (runtime_minutes IS NULL OR runtime_minutes > 0),
  episode_count integer CHECK (episode_count IS NULL OR episode_count >= 0),
  vote_average numeric(4, 2) CHECK (vote_average IS NULL OR vote_average BETWEEN 0 AND 10),
  trailer_youtube_id text,
  genres text[] NOT NULL DEFAULT '{}',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  canonical_source text NOT NULL CHECK (canonical_source IN ('tmdb', 'anilist')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX media_items_title_search_idx
  ON public.media_items USING gin (to_tsvector('simple', title));
CREATE INDEX media_items_release_date_idx ON public.media_items (release_date);

CREATE TABLE public.media_external_ids (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id uuid NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('tmdb', 'anilist')),
  external_id text NOT NULL CHECK (length(btrim(external_id)) > 0),
  media_kind text NOT NULL CHECK (media_kind IN ('movie', 'tv', 'anime')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id, media_kind),
  UNIQUE (media_id, source, media_kind)
);

CREATE INDEX media_external_ids_media_id_idx ON public.media_external_ids (media_id);

-- One row per AniList entry; many entries may resolve to one canonical series.
CREATE TABLE public.anime_series_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id uuid NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
  anilist_id bigint NOT NULL UNIQUE,
  cluster_key text NOT NULL,
  member_position integer NOT NULL CHECK (member_position > 0),
  is_representative boolean NOT NULL DEFAULT false,
  match_method text NOT NULL CHECK (
    match_method IN ('tmdb_external_id', 'tmdb_title_year', 'anilist_representative', 'manual')
  ),
  match_confidence numeric(4, 3) NOT NULL CHECK (match_confidence BETWEEN 0 AND 1),
  mapping_version integer NOT NULL DEFAULT 1 CHECK (mapping_version > 0),
  requires_review boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cluster_key, anilist_id)
);

CREATE INDEX anime_series_members_media_id_idx ON public.anime_series_members (media_id);
CREATE INDEX anime_series_members_cluster_idx
  ON public.anime_series_members (cluster_key, member_position, anilist_id);
CREATE UNIQUE INDEX anime_series_one_representative_idx
  ON public.anime_series_members (cluster_key)
  WHERE is_representative;

CREATE TABLE public.people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tmdb_id integer UNIQUE,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  profile_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.media_credits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id uuid NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
  person_id uuid REFERENCES public.people(id) ON DELETE CASCADE,
  credit_key text NOT NULL,
  role text NOT NULL CHECK (role IN ('cast', 'crew')),
  character_or_job text,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (media_id, credit_key)
);

CREATE INDEX media_credits_person_idx ON public.media_credits (person_id);
CREATE INDEX media_credits_media_order_idx
  ON public.media_credits (media_id, display_order);

CREATE TABLE public.studios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (source IN ('tmdb', 'anilist')),
  external_id text NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);

CREATE TABLE public.media_studios (
  media_id uuid NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
  studio_id uuid NOT NULL REFERENCES public.studios(id) ON DELETE CASCADE,
  is_primary boolean NOT NULL DEFAULT false,
  PRIMARY KEY (media_id, studio_id)
);

CREATE TABLE public.media_relations (
  media_id uuid NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
  related_media_id uuid NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
  relation_type text NOT NULL CHECK (
    relation_type IN ('PREQUEL', 'SEQUEL', 'SIDE_STORY', 'SPIN_OFF', 'ADAPTATION', 'OTHER')
  ),
  source text NOT NULL DEFAULT 'anilist' CHECK (source IN ('tmdb', 'anilist')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (media_id, related_media_id, relation_type, source),
  CHECK (media_id <> related_media_id)
);

CREATE INDEX media_relations_related_idx ON public.media_relations (related_media_id);

CREATE TABLE public.streaming_providers (
  id integer PRIMARY KEY,
  name text NOT NULL UNIQUE,
  logo_url text,
  display_priority integer NOT NULL DEFAULT 1000,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.watch_provider_coverage (
  provider_id integer NOT NULL REFERENCES public.streaming_providers(id) ON DELETE CASCADE,
  country char(2) NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider_id, country)
);

CREATE TABLE public.media_watch_providers (
  media_id uuid NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
  provider_id integer NOT NULL REFERENCES public.streaming_providers(id) ON DELETE CASCADE,
  country char(2) NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
  offer_type text NOT NULL CHECK (offer_type IN ('flatrate', 'free', 'ads', 'rent', 'buy')),
  watch_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (media_id, provider_id, country, offer_type)
);

CREATE INDEX media_watch_providers_lookup_idx
  ON public.media_watch_providers (media_id, country, offer_type);

CREATE TABLE public.api_cache (
  cache_key text PRIMARY KEY,
  response jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > fetched_at)
);

CREATE INDEX api_cache_expiry_idx ON public.api_cache (expires_at);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER media_items_set_updated_at
BEFORE UPDATE ON public.media_items
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
