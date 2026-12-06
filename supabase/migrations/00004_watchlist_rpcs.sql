-- All client mutations authenticate with the caller's JWT, never a user_id argument.
-- SECURITY DEFINER functions deliberately pin search_path and qualify every object.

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
    user_id, media_id, rank, status, rank_entered_at, decay_days, decay_due_at
  ) VALUES (
    v_uid, p_media_id, p_rank, 'active', v_now, v_days, v_due_at
  )
  ON CONFLICT (user_id, media_id) DO UPDATE SET
    rank = EXCLUDED.rank,
    status = 'active',
    rank_entered_at = EXCLUDED.rank_entered_at,
    decay_days = EXCLUDED.decay_days,
    decay_due_at = EXCLUDED.decay_due_at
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

CREATE OR REPLACE FUNCTION public.set_watchlist_rank(
  p_media_id uuid,
  p_rank integer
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
  v_previous integer;
  v_item public.watchlist_items;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_rank NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'Rank must be between 1 and 5' USING ERRCODE = '22023';
  END IF;

  SELECT decay_days, rank INTO v_days, v_previous
  FROM public.watchlist_items
  WHERE user_id = v_uid AND media_id = p_media_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Watchlist item not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_rank = 5 THEN
    v_days := NULL;
    v_due_at := NULL;
  ELSE
    SELECT decay_days INTO v_days
    FROM public.user_rank_settings
    WHERE user_id = v_uid AND rank = p_rank;

    v_days := coalesce(v_days, CASE p_rank WHEN 1 THEN 14 WHEN 2 THEN 30 WHEN 3 THEN 60 ELSE 90 END);
  END IF;

  UPDATE public.watchlist_items
  SET
    rank = p_rank,
    rank_entered_at = v_now,
    decay_days = v_days,
    decay_due_at = CASE
      WHEN p_rank = 5 OR status = 'watched' THEN NULL
      ELSE v_now + (v_days * interval '1 day')
    END
  WHERE user_id = v_uid AND media_id = p_media_id
  RETURNING * INTO v_item;

  INSERT INTO public.watchlist_events (
    user_id, media_id, event_type, previous_rank, new_rank
  ) VALUES (
    v_uid, p_media_id, 'rank_changed', v_previous, p_rank
  );

  RETURN v_item;
END;
$$;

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
  SET status = 'watched', decay_due_at = NULL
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
    END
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

CREATE OR REPLACE FUNCTION public.dismiss_media(p_media_id uuid)
RETURNS void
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
  IF NOT EXISTS (SELECT 1 FROM public.media_items WHERE id = p_media_id) THEN
    RAISE EXCEPTION 'Media item not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_item
  FROM public.watchlist_items
  WHERE user_id = v_uid AND media_id = p_media_id
  FOR UPDATE;

  INSERT INTO public.dismissed_media (user_id, media_id)
  VALUES (v_uid, p_media_id)
  ON CONFLICT (user_id, media_id) DO NOTHING;

  DELETE FROM public.watchlist_items
  WHERE user_id = v_uid AND media_id = p_media_id;

  INSERT INTO public.watchlist_events (user_id, media_id, event_type, previous_rank)
  VALUES (v_uid, p_media_id, 'dismissed', v_item.rank);
END;
$$;

CREATE OR REPLACE FUNCTION public.undo_dismissal(p_media_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.dismissed_media
  WHERE user_id = v_uid AND media_id = p_media_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_count > 0 THEN
    INSERT INTO public.watchlist_events (user_id, media_id, event_type)
    VALUES (v_uid, p_media_id, 'dismissal_undone');
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_rank_decay(
  p_rank integer,
  p_decay_days integer
)
RETURNS public.user_rank_settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_setting public.user_rank_settings;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_rank NOT BETWEEN 1 AND 4 THEN
    RAISE EXCEPTION 'Decay settings are available only for Ranks 1-4' USING ERRCODE = '22023';
  END IF;
  IF p_decay_days NOT BETWEEN 1 AND 365 THEN
    RAISE EXCEPTION 'Decay days must be between 1 and 365' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.user_rank_settings (user_id, rank, decay_days)
  VALUES (v_uid, p_rank, p_decay_days)
  ON CONFLICT (user_id, rank) DO UPDATE SET decay_days = EXCLUDED.decay_days
  RETURNING * INTO v_setting;

  UPDATE public.watchlist_items
  SET
    decay_days = p_decay_days,
    decay_due_at = rank_entered_at + (p_decay_days * interval '1 day')
  WHERE user_id = v_uid
    AND rank = p_rank
    AND status = 'active';

  RETURN v_setting;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_profile(
  p_display_name text DEFAULT NULL,
  p_country text DEFAULT NULL,
  p_provider_ids integer[] DEFAULT NULL,
  p_complete_onboarding boolean DEFAULT false
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_display_name text := nullif(btrim(p_display_name), '');
  v_country text := upper(btrim(p_country));
  v_profile public.profiles;
  v_requested_count integer;
  v_existing_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF v_display_name IS NOT NULL AND length(v_display_name) > 80 THEN
    RAISE EXCEPTION 'Display name must be at most 80 characters' USING ERRCODE = '22023';
  END IF;
  IF v_country IS NOT NULL AND v_country !~ '^[A-Z]{2}$' THEN
    RAISE EXCEPTION 'Country must be an ISO 3166-1 alpha-2 code' USING ERRCODE = '22023';
  END IF;
  IF coalesce(p_complete_onboarding, false)
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = v_uid AND coalesce(v_country, country) IS NOT NULL
    ) THEN
    RAISE EXCEPTION 'Select a country before completing onboarding' USING ERRCODE = '22023';
  END IF;

  IF p_provider_ids IS NOT NULL THEN
    SELECT count(DISTINCT provider_id) INTO v_requested_count
    FROM unnest(p_provider_ids) AS requested(provider_id);
    SELECT count(*) INTO v_existing_count
    FROM public.streaming_providers
    WHERE id = ANY(p_provider_ids);

    IF v_requested_count <> v_existing_count THEN
      RAISE EXCEPTION 'One or more streaming providers are invalid' USING ERRCODE = '22023';
    END IF;

    DELETE FROM public.user_providers WHERE user_id = v_uid;
    INSERT INTO public.user_providers (user_id, provider_id)
    SELECT DISTINCT v_uid, provider_id
    FROM unnest(p_provider_ids) AS requested(provider_id);
  END IF;

  UPDATE public.profiles
  SET
    display_name = coalesce(v_display_name, display_name),
    country = coalesce(v_country, country),
    onboarding_completed_at = CASE
      WHEN coalesce(p_complete_onboarding, false) THEN now()
      ELSE onboarding_completed_at
    END
  WHERE id = v_uid
  RETURNING * INTO v_profile;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.add_to_watchlist(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_watchlist_rank(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_watchlist_watched(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.restore_watchlist_item(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.dismiss_media(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.undo_dismissal(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_rank_decay(integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_profile(text, text, integer[], boolean) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.add_to_watchlist(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_watchlist_rank(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_watchlist_watched(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_watchlist_item(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dismiss_media(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.undo_dismissal(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_rank_decay(integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_profile(text, text, integer[], boolean) TO authenticated;
