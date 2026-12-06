CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '' CHECK (length(display_name) <= 80),
  country char(2) CHECK (country IS NULL OR country ~ '^[A-Z]{2}$'),
  onboarding_completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_rank_settings (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rank integer NOT NULL CHECK (rank BETWEEN 1 AND 4),
  decay_days integer NOT NULL CHECK (decay_days BETWEEN 1 AND 365),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, rank)
);

CREATE TABLE public.watchlist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
  rank integer NOT NULL DEFAULT 3 CHECK (rank BETWEEN 1 AND 5),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'watched')),
  rank_entered_at timestamptz NOT NULL DEFAULT now(),
  decay_days integer,
  decay_due_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, media_id),
  CHECK (
    (
      rank = 5
      AND decay_days IS NULL
      AND decay_due_at IS NULL
    )
    OR
    (
      rank BETWEEN 1 AND 4
      AND decay_days BETWEEN 1 AND 365
      AND (status = 'watched' OR decay_due_at IS NOT NULL)
    )
  )
);

CREATE INDEX watchlist_items_user_priority_idx
  ON public.watchlist_items (user_id, status, rank, rank_entered_at, id);
CREATE INDEX watchlist_items_decay_queue_idx
  ON public.watchlist_items (decay_due_at, id)
  WHERE status = 'active' AND rank BETWEEN 1 AND 4 AND decay_due_at IS NOT NULL;

CREATE TABLE public.dismissed_media (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, media_id)
);

CREATE TABLE public.watchlist_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_id uuid REFERENCES public.media_items(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (
    event_type IN ('added', 'rank_changed', 'watched', 'restored', 'dismissed', 'dismissal_undone')
  ),
  previous_rank integer CHECK (previous_rank IS NULL OR previous_rank BETWEEN 1 AND 5),
  new_rank integer CHECK (new_rank IS NULL OR new_rank BETWEEN 1 AND 5),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX watchlist_events_user_created_idx
  ON public.watchlist_events (user_id, created_at DESC, id DESC);

CREATE TABLE public.user_providers (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_id integer NOT NULL REFERENCES public.streaming_providers(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, provider_id)
);

CREATE TRIGGER profiles_set_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER user_rank_settings_set_updated_at
BEFORE UPDATE ON public.user_rank_settings
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER watchlist_items_set_updated_at
BEFORE UPDATE ON public.watchlist_items
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
