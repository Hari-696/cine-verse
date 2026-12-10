-- Automated priority decay. pg_cron is optional in embedded/local environments;
-- the decay function remains available for the dispatcher and tests.
DO $$
BEGIN
  BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron is unavailable; watchlist decay will run on demand';
  END;
END;
$$;

CREATE TABLE public.notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_id uuid REFERENCES public.media_items(id) ON DELETE SET NULL,
  event_type text NOT NULL DEFAULT 'priority_decay' CHECK (event_type IN ('priority_decay')),
  previous_rank integer NOT NULL CHECK (previous_rank BETWEEN 1 AND 4),
  new_rank integer NOT NULL CHECK (new_rank BETWEEN 2 AND 5),
  title text NOT NULL,
  body text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(data) = 'object'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  available_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (new_rank = previous_rank + 1)
);

CREATE INDEX notifications_user_created_idx
  ON public.notifications (user_id, created_at DESC, id DESC);
CREATE INDEX notifications_pending_idx
  ON public.notifications (available_at, id)
  WHERE status = 'pending';

REVOKE ALL ON TABLE public.notifications FROM anon, authenticated;
GRANT SELECT ON TABLE public.notifications TO authenticated;
GRANT ALL ON TABLE public.notifications TO service_role;
GRANT ALL ON SEQUENCE public.notifications_id_seq TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY notifications_select_self ON public.notifications
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

-- A single invocation demotes every overdue active item exactly one rank.
-- New deadlines use the user's configured interval for the destination rank.
CREATE OR REPLACE FUNCTION public.process_watchlist_decay()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_item record;
  v_new_rank integer;
  v_days integer;
  v_count integer := 0;
  v_now timestamptz := clock_timestamp();
BEGIN
  FOR v_item IN
    SELECT
      wi.id,
      wi.user_id,
      wi.media_id,
      wi.rank AS previous_rank,
      mi.title
    FROM public.watchlist_items AS wi
    INNER JOIN public.media_items AS mi ON mi.id = wi.media_id
    WHERE wi.status = 'active'
      AND wi.rank BETWEEN 1 AND 4
      AND wi.decay_due_at <= v_now
    ORDER BY wi.decay_due_at, wi.id
    FOR UPDATE OF wi SKIP LOCKED
  LOOP
    v_new_rank := v_item.previous_rank + 1;

    IF v_new_rank = 5 THEN
      v_days := NULL;
    ELSE
      SELECT settings.decay_days INTO v_days
      FROM public.user_rank_settings AS settings
      WHERE settings.user_id = v_item.user_id
        AND settings.rank = v_new_rank;

      v_days := coalesce(
        v_days,
        CASE v_new_rank WHEN 1 THEN 14 WHEN 2 THEN 30 WHEN 3 THEN 60 ELSE 90 END
      );
    END IF;

    UPDATE public.watchlist_items
    SET
      rank = v_new_rank,
      rank_entered_at = v_now,
      decay_days = v_days,
      decay_due_at = CASE
        WHEN v_new_rank = 5 THEN NULL
        ELSE v_now + (v_days * interval '1 day')
      END
    WHERE id = v_item.id;

    INSERT INTO public.notifications (
      user_id,
      media_id,
      event_type,
      previous_rank,
      new_rank,
      title,
      body,
      data
    ) VALUES (
      v_item.user_id,
      v_item.media_id,
      'priority_decay',
      v_item.previous_rank,
      v_new_rank,
      'Priority dropped',
      format('“%s” moved from Rank %s to Rank %s.', v_item.title, v_item.previous_rank, v_new_rank),
      jsonb_build_object(
        'mediaId', v_item.media_id::text,
        'previousRank', v_item.previous_rank,
        'newRank', v_new_rank
      )
    );

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.process_watchlist_decay() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_watchlist_decay() TO service_role;

-- Supabase projects with pg_cron enabled run this hourly. The dynamic call
-- keeps the migration portable to embedded PostgreSQL and local PGlite.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    BEGIN
      EXECUTE 'SELECT cron.schedule(''cine-verse-watchlist-decay-hourly'', ''0 * * * *'', ''SELECT public.process_watchlist_decay()'')';
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Unable to schedule the pg_cron watchlist decay job';
    END;
  END IF;
END;
$$;
