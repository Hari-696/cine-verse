-- Rich, user-owned watchlist metadata. Nullable fields are cleared explicitly
-- through the JSONB patch accepted by upsert_watchlist_entry.
ALTER TABLE public.watchlist_items
  ADD COLUMN watch_status text NOT NULL DEFAULT 'planning'
    CHECK (watch_status IN (
      'watching',
      'planning',
      'completed',
      'rewatching',
      'paused',
      'dropped'
    )),
  ADD COLUMN is_favorite boolean NOT NULL DEFAULT false,
  ADD COLUMN user_score numeric(3,1)
    CHECK (user_score IS NULL OR (user_score >= 0 AND user_score <= 10)),
  ADD COLUMN start_date date,
  ADD COLUMN end_date date,
  ADD COLUMN rewatches integer NOT NULL DEFAULT 0 CHECK (rewatches >= 0),
  ADD COLUMN notes text,
  ADD COLUMN season_progress jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(season_progress) = 'object');

-- Preserve the meaning of legacy completed rows when the richer lifecycle
-- field is introduced.
UPDATE public.watchlist_items
SET watch_status = 'completed'
WHERE status = 'watched';

-- Keep the legacy add RPC aligned with the richer status model.
CREATE OR REPLACE FUNCTION public.add_to_watchlist(
  p_media_id uuid,
  p_rank integer DEFAULT 3
)
RETURNS public.watchlist_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_days integer;
  v_due_at timestamptz;
  v_existing public.watchlist_items;
  v_item public.watchlist_items;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_rank NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'Rank must be between 1 and 5' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.media_items WHERE id = p_media_id) THEN
    RAISE EXCEPTION 'Media item not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_existing
  FROM public.watchlist_items
  WHERE user_id = v_uid AND media_id = p_media_id
  FOR UPDATE;

  IF p_rank = 5 THEN
    v_days := NULL;
    v_due_at := NULL;
  ELSE
    SELECT decay_days INTO v_days
    FROM public.user_rank_settings
    WHERE user_id = v_uid AND rank = p_rank;

    v_days := coalesce(v_days, CASE p_rank WHEN 1 THEN 14 WHEN 2 THEN 30 WHEN 3 THEN 60 ELSE 90 END);
    v_due_at := v_now + (v_days * interval '1 day');
  END IF;

  INSERT INTO public.watchlist_items (
    user_id, media_id, rank, status, rank_entered_at, decay_days, decay_due_at,
    watch_status, watched_at
  ) VALUES (
    v_uid, p_media_id, p_rank, 'active', v_now, v_days, v_due_at,
    'planning', NULL
  )
  ON CONFLICT (user_id, media_id) DO UPDATE SET
    rank = EXCLUDED.rank,
    status = 'active',
    rank_entered_at = EXCLUDED.rank_entered_at,
    decay_days = EXCLUDED.decay_days,
    decay_due_at = EXCLUDED.decay_due_at,
    watched_episodes = 0,
    watch_status = 'planning',
    watched_at = NULL
  RETURNING * INTO v_item;

  DELETE FROM public.dismissed_media
  WHERE user_id = v_uid AND media_id = p_media_id;

  INSERT INTO public.watchlist_events (
    user_id, media_id, event_type, previous_rank, new_rank
  ) VALUES (
    v_uid, p_media_id, 'added', v_existing.rank, p_rank
  );

  RETURN v_item;
END;
$$;

-- Manual completion/restoration update both status representations.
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
    watch_status = 'completed',
    watched_episodes = CASE
      WHEN total_episodes > 0 THEN total_episodes
      ELSE watched_episodes
    END,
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
    watch_status = 'planning',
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

-- Extension-compatible progress RPC now also mirrors completion into the rich
-- watch_status field. Existing callers and argument names remain unchanged.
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
    watch_status = CASE WHEN v_completed THEN 'completed' ELSE watch_status END,
    watched_at = CASE
      WHEN v_completed THEN coalesce(watched_at, v_now)
      ELSE watched_at
    END,
    decay_due_at = CASE WHEN v_completed THEN NULL ELSE decay_due_at END
  WHERE id = p_watchlist_item_id AND user_id = v_uid
  RETURNING * INTO v_item;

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

-- Upsert a rich entry by canonical media id. The patch is deliberately JSONB:
-- key presence controls mutation and an explicit JSON null clears a nullable
-- field. No caller-selected user id is accepted.
CREATE OR REPLACE FUNCTION public.upsert_watchlist_entry(
  p_media_id uuid,
  p_entry jsonb DEFAULT '{}'::jsonb,
  p_rank integer DEFAULT NULL,
  p_watched_episodes integer DEFAULT NULL,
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
  v_entry jsonb := coalesce(p_entry, '{}'::jsonb);
  v_item public.watchlist_items;
  v_exists boolean := false;
  v_was_watched boolean := false;
  v_rank integer;
  v_previous_rank integer;
  v_watch_status text;
  v_is_favorite boolean;
  v_user_score numeric;
  v_existing_watched_at timestamptz;
  v_start_date date;
  v_end_date date;
  v_rewatches integer;
  v_notes text;
  v_season_progress jsonb;
  v_watched_episodes integer;
  v_total_episodes integer;
  v_completed boolean;
  v_decay_days integer;
  v_decay_due_at timestamptz;
  v_media_episode_count integer;
  v_progress_key text;
  v_progress_value jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_media_id IS NULL THEN
    RAISE EXCEPTION 'Media item not found' USING ERRCODE = 'P0002';
  END IF;
  IF jsonb_typeof(v_entry) <> 'object' THEN
    RAISE EXCEPTION 'Watchlist entry patch must be an object' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_object_keys(v_entry) AS fields(entry_key)
    WHERE fields.entry_key NOT IN (
      'watch_status',
      'is_favorite',
      'user_score',
      'start_date',
      'end_date',
      'rewatches',
      'notes',
      'season_progress'
    )
  ) THEN
    RAISE EXCEPTION 'Watchlist entry patch contains an unknown field' USING ERRCODE = '22023';
  END IF;
  IF p_rank IS NOT NULL AND p_rank NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'Rank must be between 1 and 5' USING ERRCODE = '22023';
  END IF;
  IF p_watched_episodes IS NOT NULL AND p_watched_episodes < 0 THEN
    RAISE EXCEPTION 'Watched episodes must be zero or greater' USING ERRCODE = '22023';
  END IF;
  IF p_total_episodes IS NOT NULL AND p_total_episodes < 0 THEN
    RAISE EXCEPTION 'Total episodes must be zero or greater' USING ERRCODE = '22023';
  END IF;

  IF v_entry ? 'watch_status' THEN
    IF v_entry -> 'watch_status' = 'null'::jsonb OR
      jsonb_typeof(v_entry -> 'watch_status') <> 'string' THEN
      RAISE EXCEPTION 'Watch status must be a string' USING ERRCODE = '22023';
    END IF;
    v_watch_status := v_entry ->> 'watch_status';
    IF v_watch_status NOT IN (
      'watching', 'planning', 'completed', 'rewatching', 'paused', 'dropped'
    ) THEN
      RAISE EXCEPTION 'Watch status is invalid' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_entry ? 'is_favorite' THEN
    IF v_entry -> 'is_favorite' = 'null'::jsonb OR
      jsonb_typeof(v_entry -> 'is_favorite') <> 'boolean' THEN
      RAISE EXCEPTION 'Favorite must be a boolean' USING ERRCODE = '22023';
    END IF;
    v_is_favorite := (v_entry ->> 'is_favorite')::boolean;
  END IF;

  IF v_entry ? 'user_score' THEN
    IF v_entry -> 'user_score' <> 'null'::jsonb AND
      jsonb_typeof(v_entry -> 'user_score') <> 'number' THEN
      RAISE EXCEPTION 'User score must be a number or null' USING ERRCODE = '22023';
    END IF;
    v_user_score := (v_entry ->> 'user_score')::numeric;
    IF v_user_score IS NOT NULL AND (v_user_score < 0 OR v_user_score > 10) THEN
      RAISE EXCEPTION 'User score must be between 0 and 10' USING ERRCODE = '22023';
    END IF;
    IF v_user_score IS NOT NULL AND v_user_score <> trunc(v_user_score, 1) THEN
      RAISE EXCEPTION 'User score must have at most one decimal place' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_entry ? 'start_date' THEN
    IF v_entry -> 'start_date' <> 'null'::jsonb THEN
      IF jsonb_typeof(v_entry -> 'start_date') <> 'string' OR
        (v_entry ->> 'start_date') !~ '^\d{4}-\d{2}-\d{2}$' THEN
        RAISE EXCEPTION 'Start date must use YYYY-MM-DD' USING ERRCODE = '22023';
      END IF;
      v_start_date := (v_entry ->> 'start_date')::date;
    END IF;
  END IF;

  IF v_entry ? 'end_date' THEN
    IF v_entry -> 'end_date' <> 'null'::jsonb THEN
      IF jsonb_typeof(v_entry -> 'end_date') <> 'string' OR
        (v_entry ->> 'end_date') !~ '^\d{4}-\d{2}-\d{2}$' THEN
        RAISE EXCEPTION 'End date must use YYYY-MM-DD' USING ERRCODE = '22023';
      END IF;
      v_end_date := (v_entry ->> 'end_date')::date;
    END IF;
  END IF;

  IF v_entry ? 'rewatches' THEN
    IF v_entry -> 'rewatches' = 'null'::jsonb OR
      jsonb_typeof(v_entry -> 'rewatches') <> 'number' THEN
      RAISE EXCEPTION 'Rewatches must be a whole number' USING ERRCODE = '22023';
    END IF;
    v_rewatches := (v_entry ->> 'rewatches')::integer;
    IF v_rewatches < 0 OR v_rewatches <> trunc(v_rewatches) THEN
      RAISE EXCEPTION 'Rewatches must be zero or greater' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_entry ? 'notes' THEN
    IF v_entry -> 'notes' <> 'null'::jsonb AND
      jsonb_typeof(v_entry -> 'notes') <> 'string' THEN
      RAISE EXCEPTION 'Notes must be a string or null' USING ERRCODE = '22023';
    END IF;
    v_notes := v_entry ->> 'notes';
    IF v_notes IS NOT NULL AND length(v_notes) > 10000 THEN
      RAISE EXCEPTION 'Notes must be at most 10000 characters' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_entry ? 'season_progress' THEN
    IF v_entry -> 'season_progress' = 'null'::jsonb OR
      jsonb_typeof(v_entry -> 'season_progress') <> 'object' THEN
      RAISE EXCEPTION 'Season progress must be an object' USING ERRCODE = '22023';
    END IF;
    v_season_progress := v_entry -> 'season_progress';
    FOR v_progress_key, v_progress_value IN
      SELECT key, value FROM jsonb_each(v_season_progress)
    LOOP
      IF v_progress_key !~ '^(0|[1-9][0-9]*)$' THEN
        RAISE EXCEPTION 'Season progress keys must be season numbers' USING ERRCODE = '22023';
      END IF;
      IF jsonb_typeof(v_progress_value) <> 'number' THEN
        RAISE EXCEPTION 'Season progress values must be whole numbers' USING ERRCODE = '22023';
      END IF;
      IF (v_progress_value #>> '{}')::numeric <> trunc((v_progress_value #>> '{}')::numeric) THEN
        RAISE EXCEPTION 'Season progress values must be whole numbers' USING ERRCODE = '22023';
      END IF;
      IF (v_progress_value #>> '{}')::numeric < 0 THEN
        RAISE EXCEPTION 'Season progress values must be zero or greater' USING ERRCODE = '22023';
      END IF;
      IF (v_progress_value #>> '{}')::numeric > 100000 THEN
        RAISE EXCEPTION 'Season progress values are too large' USING ERRCODE = '22023';
      END IF;
    END LOOP;
  END IF;

  SELECT * INTO v_item
  FROM public.watchlist_items
  WHERE user_id = v_uid AND media_id = p_media_id
  FOR UPDATE;
  v_exists := FOUND;

  IF NOT v_exists THEN
    IF NOT EXISTS (SELECT 1 FROM public.media_items WHERE id = p_media_id) THEN
      RAISE EXCEPTION 'Media item not found' USING ERRCODE = 'P0002';
    END IF;
    SELECT episode_count INTO v_media_episode_count
    FROM public.media_items
    WHERE id = p_media_id;

    v_rank := coalesce(p_rank, 3);
    v_watch_status := coalesce(v_watch_status, 'planning');
    v_is_favorite := coalesce(v_is_favorite, false);
    v_rewatches := coalesce(v_rewatches, 0);
    v_season_progress := coalesce(v_season_progress, '{}'::jsonb);
    v_total_episodes := coalesce(p_total_episodes, v_media_episode_count);
    v_watched_episodes := coalesce(p_watched_episodes, 0);
  ELSE
    v_rank := coalesce(p_rank, v_item.rank);
    v_previous_rank := v_item.rank;
    v_watch_status := CASE
      WHEN v_entry ? 'watch_status' THEN v_watch_status
      ELSE v_item.watch_status
    END;
    v_is_favorite := CASE
      WHEN v_entry ? 'is_favorite' THEN v_is_favorite
      ELSE v_item.is_favorite
    END;
    v_user_score := CASE
      WHEN v_entry ? 'user_score' THEN v_user_score
      ELSE v_item.user_score
    END;
    v_start_date := CASE
      WHEN v_entry ? 'start_date' THEN v_start_date
      ELSE v_item.start_date
    END;
    v_end_date := CASE
      WHEN v_entry ? 'end_date' THEN v_end_date
      ELSE v_item.end_date
    END;
    v_rewatches := CASE
      WHEN v_entry ? 'rewatches' THEN v_rewatches
      ELSE v_item.rewatches
    END;
    v_notes := CASE
      WHEN v_entry ? 'notes' THEN v_notes
      ELSE v_item.notes
    END;
    v_season_progress := CASE
      WHEN v_entry ? 'season_progress' THEN v_season_progress
      ELSE v_item.season_progress
    END;
    v_watched_episodes := CASE
      WHEN p_watched_episodes IS NOT NULL THEN p_watched_episodes
      ELSE v_item.watched_episodes
    END;
    v_total_episodes := CASE
      WHEN p_total_episodes IS NOT NULL THEN p_total_episodes
      ELSE v_item.total_episodes
    END;
    v_was_watched := v_item.status = 'watched';
    v_existing_watched_at := v_item.watched_at;
  END IF;

  IF v_total_episodes > 0 THEN
    v_watched_episodes := least(v_watched_episodes, v_total_episodes);
  ELSIF v_total_episodes = 0 THEN
    v_watched_episodes := 0;
  END IF;
  v_completed := v_watch_status = 'completed' OR (
    v_total_episodes > 0 AND v_watched_episodes >= v_total_episodes
  );
  IF v_completed THEN
    v_watch_status := 'completed';
    IF v_total_episodes > 0 THEN
      v_watched_episodes := v_total_episodes;
    END IF;
  END IF;
  IF v_start_date IS NOT NULL AND v_end_date IS NOT NULL AND v_end_date < v_start_date THEN
    RAISE EXCEPTION 'End date cannot be before start date' USING ERRCODE = '22023';
  END IF;

  IF v_rank = 5 THEN
    v_decay_days := NULL;
    v_decay_due_at := NULL;
  ELSE
    SELECT settings.decay_days INTO v_decay_days
    FROM public.user_rank_settings AS settings
    WHERE settings.user_id = v_uid AND settings.rank = v_rank;
    v_decay_days := coalesce(
      v_decay_days,
      CASE v_rank WHEN 1 THEN 14 WHEN 2 THEN 30 WHEN 3 THEN 60 ELSE 90 END
    );
    IF v_completed THEN
      v_decay_due_at := NULL;
    ELSIF NOT v_exists OR v_rank <> v_previous_rank OR v_was_watched THEN
      v_decay_due_at := v_now + (v_decay_days * interval '1 day');
    ELSE
      v_decay_due_at := v_item.decay_due_at;
    END IF;
  END IF;

  INSERT INTO public.watchlist_items (
    user_id, media_id, rank, status, rank_entered_at, decay_days, decay_due_at,
    watched_episodes, total_episodes, watched_at, watch_status, is_favorite,
    user_score, start_date, end_date, rewatches, notes, season_progress
  ) VALUES (
    v_uid, p_media_id, v_rank,
    CASE WHEN v_completed THEN 'watched' ELSE 'active' END,
    CASE WHEN NOT v_exists OR v_rank <> v_previous_rank THEN v_now ELSE v_item.rank_entered_at END,
    v_decay_days, v_decay_due_at, v_watched_episodes, v_total_episodes,
    CASE
      WHEN v_completed THEN coalesce(v_existing_watched_at, v_now)
      ELSE NULL
    END,
    v_watch_status, v_is_favorite, v_user_score, v_start_date, v_end_date,
    v_rewatches, v_notes, v_season_progress
  )
  ON CONFLICT (user_id, media_id) DO UPDATE SET
    rank = EXCLUDED.rank,
    status = EXCLUDED.status,
    rank_entered_at = EXCLUDED.rank_entered_at,
    decay_days = EXCLUDED.decay_days,
    decay_due_at = EXCLUDED.decay_due_at,
    watched_episodes = EXCLUDED.watched_episodes,
    total_episodes = EXCLUDED.total_episodes,
    watched_at = EXCLUDED.watched_at,
    watch_status = EXCLUDED.watch_status,
    is_favorite = EXCLUDED.is_favorite,
    user_score = EXCLUDED.user_score,
    start_date = EXCLUDED.start_date,
    end_date = EXCLUDED.end_date,
    rewatches = EXCLUDED.rewatches,
    notes = EXCLUDED.notes,
    season_progress = EXCLUDED.season_progress
  RETURNING * INTO v_item;

  IF NOT v_exists THEN
    INSERT INTO public.watchlist_events (
      user_id, media_id, event_type, previous_rank, new_rank
    ) VALUES (
      v_uid, p_media_id, 'added', NULL, v_rank
    );
  ELSIF v_rank <> v_previous_rank THEN
    INSERT INTO public.watchlist_events (
      user_id, media_id, event_type, previous_rank, new_rank
    ) VALUES (
      v_uid, p_media_id, 'rank_changed', v_previous_rank, v_rank
    );
  END IF;
  IF v_completed AND NOT v_was_watched THEN
    INSERT INTO public.watchlist_events (
      user_id, media_id, event_type, previous_rank, new_rank
    ) VALUES (
      v_uid, p_media_id, 'watched', v_rank, v_rank
    );
  END IF;

  DELETE FROM public.dismissed_media
  WHERE user_id = v_uid AND media_id = p_media_id;

  RETURN v_item;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_watchlist_entry(uuid, jsonb, integer, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_watchlist_entry(uuid, jsonb, integer, integer, integer)
  TO authenticated;

REVOKE ALL ON FUNCTION public.add_to_watchlist(uuid, integer)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_watchlist_watched(uuid)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.restore_watchlist_item(uuid)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_episode_progress(uuid, integer, integer)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.add_to_watchlist(uuid, integer)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_watchlist_watched(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_watchlist_item(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_episode_progress(uuid, integer, integer)
  TO authenticated;
