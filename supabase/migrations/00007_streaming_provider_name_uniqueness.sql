-- TMDB can expose multiple provider IDs for the same display name.
ALTER TABLE public.streaming_providers DROP CONSTRAINT IF EXISTS streaming_providers_name_key;

-- Keep the upstream TMDB provider ID as the canonical primary key.
ALTER TABLE public.streaming_providers RENAME COLUMN id TO tmdb_provider_id;

-- Refresh the caller-scoped profile RPC for the renamed provider identity column.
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
  IF p_display_name IS NOT NULL AND length(p_display_name) > 80 THEN
    RAISE EXCEPTION 'Display name must be at most 80 characters' USING ERRCODE = '22023';
  END IF;
  IF p_country IS NOT NULL AND p_country !~ '^[A-Z]{2}$' THEN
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
    WHERE tmdb_provider_id = ANY(p_provider_ids);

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
