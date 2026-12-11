-- Episode progress is user-specific, so it belongs on the watchlist item.
-- The canonical catalog keeps its shared episode_count; this column snapshots
-- the total known when the item was added and can be refreshed by the RPC.
ALTER TABLE public.watchlist_items
  ADD COLUMN watched_episodes integer NOT NULL DEFAULT 0
    CHECK (watched_episodes >= 0),
  ADD COLUMN total_episodes integer
    CHECK (total_episodes IS NULL OR total_episodes >= 0),
  ADD COLUMN watched_at timestamptz;

-- Seed a known catalog episode count without trusting a client-provided total.
CREATE OR REPLACE FUNCTION public.initialize_watchlist_episode_total()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.total_episodes IS NULL THEN
    SELECT media.episode_count
    INTO NEW.total_episodes
    FROM public.media_items AS media
    WHERE media.id = NEW.media_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER watchlist_items_initialize_episode_total
BEFORE INSERT ON public.watchlist_items
FOR EACH ROW EXECUTE FUNCTION public.initialize_watchlist_episode_total();

-- Manual watched/restore operations keep watched_at consistent with status.
CREATE OR REPLACE FUNCTION public.mark_watchlist_watched(p_media_id uuid)
RETURNS public.watchlist_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_item public.watchlist_items;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.watchlist_items
  SET
    status = 'watched',
    decay_due_at = NULL,
    watched_at = coalesce(watched_at, now())
  WHERE user_id = v_uid AND media_id = p_media_id
  RETURNING * INTO v_item;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Watchlist item not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.watchlist_events (user_id, media_id, event_type, previous_rank, new_rank)
  VALUES (v_uid, p_media_id, 'watched', v_item.rank, v_item.rank);

  RETURN v_item;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_watchlist_item(p_media_id uuid)
RETURNS public.watchlist_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_item public.watchlist_items;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.watchlist_items
  SET
    status = 'active',
    rank_entered_at = v_now,
    decay_due_at = CASE
      WHEN rank = 5 THEN NULL
      ELSE v_now + (decay_days * interval '1 day')
    END,
    watched_at = NULL
  WHERE user_id = v_uid AND media_id = p_media_id
  RETURNING * INTO v_item;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Watchlist item not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.watchlist_events (user_id, media_id, event_type, previous_rank, new_rank)
  VALUES (v_uid, p_media_id, 'restored', v_item.rank, v_item.rank);

  RETURN v_item;
END;
$$;

-- Extension-ready progress endpoint. It never accepts a user id: ownership is
-- derived exclusively from auth.uid(), and the composite row is returned for
-- direct use by both the web client and a future browser extension.
CREATE OR REPLACE FUNCTION public.update_episode_progress(
  p_watchlist_item_id uuid,
  p_watched_episodes integer,
  p_total_episodes integer DEFAULT NULL
)
RETURNS public.watchlist_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_item public.watchlist_items;
  v_total integer;
  v_watched integer;
  v_completed boolean;
  v_was_watched boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_watched_episodes IS NULL OR p_watched_episodes < 0 THEN
    RAISE EXCEPTION 'Watched episodes must be zero or greater' USING ERRCODE = '22023';
  END IF;
  IF p_total_episodes IS NOT NULL AND p_total_episodes < 0 THEN
    RAISE EXCEPTION 'Total episodes must be zero or greater' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_item
  FROM public.watchlist_items
  WHERE id = p_watchlist_item_id AND user_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Watchlist item not found' USING ERRCODE = 'P0002';
  END IF;

  v_total := coalesce(p_total_episodes, v_item.total_episodes);
  v_watched := p_watched_episodes;
  IF v_total > 0 THEN
    v_watched := least(v_watched, v_total);
  ELSIF v_total = 0 THEN
    v_watched := 0;
  END IF;
  v_completed := v_total > 0 AND v_watched >= v_total;
  v_was_watched := v_item.status = 'watched';

  UPDATE public.watchlist_items
  SET
    watched_episodes = v_watched,
    total_episodes = v_total,
    status = CASE WHEN v_completed THEN 'watched' ELSE status END,
    watched_at = CASE
      WHEN v_completed THEN coalesce(watched_at, v_now)
      ELSE watched_at
    END,
    decay_due_at = CASE WHEN v_completed THEN NULL ELSE decay_due_at END
  WHERE id = p_watchlist_item_id AND user_id = v_uid
  RETURNING * INTO v_item;

  -- Repeated completion calls are idempotent and do not duplicate history.
  IF v_completed AND NOT v_was_watched THEN
    INSERT INTO public.watchlist_events (
      user_id, media_id, event_type, previous_rank, new_rank
    ) VALUES (
      v_uid, v_item.media_id, 'watched', v_item.rank, v_item.rank
    );
  END IF;

  RETURN v_item;
END;
$$;

REVOKE ALL ON FUNCTION public.update_episode_progress(uuid, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_episode_progress(uuid, integer, integer)
  TO authenticated;
