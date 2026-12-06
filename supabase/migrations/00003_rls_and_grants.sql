-- Catalog data is readable by signed-in users, but writable only by trusted servers.
REVOKE ALL ON TABLE
  public.media_items,
  public.media_external_ids,
  public.anime_series_members,
  public.people,
  public.media_credits,
  public.studios,
  public.media_studios,
  public.media_relations,
  public.streaming_providers,
  public.watch_provider_coverage,
  public.media_watch_providers,
  public.api_cache
FROM anon, authenticated;

GRANT SELECT ON TABLE
  public.media_items,
  public.media_external_ids,
  public.anime_series_members,
  public.people,
  public.media_credits,
  public.studios,
  public.media_studios,
  public.media_relations,
  public.streaming_providers,
  public.watch_provider_coverage,
  public.media_watch_providers
TO authenticated;

GRANT ALL ON TABLE
  public.media_items,
  public.media_external_ids,
  public.anime_series_members,
  public.people,
  public.media_credits,
  public.studios,
  public.media_studios,
  public.media_relations,
  public.streaming_providers,
  public.watch_provider_coverage,
  public.media_watch_providers,
  public.api_cache
TO service_role;

ALTER TABLE public.media_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_external_ids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anime_series_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.studios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_studios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_relations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.streaming_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_provider_coverage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_watch_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY media_items_read_authenticated ON public.media_items
  FOR SELECT TO authenticated USING (true);
CREATE POLICY media_external_ids_read_authenticated ON public.media_external_ids
  FOR SELECT TO authenticated USING (true);
CREATE POLICY anime_series_members_read_authenticated ON public.anime_series_members
  FOR SELECT TO authenticated USING (true);
CREATE POLICY people_read_authenticated ON public.people
  FOR SELECT TO authenticated USING (true);
CREATE POLICY media_credits_read_authenticated ON public.media_credits
  FOR SELECT TO authenticated USING (true);
CREATE POLICY studios_read_authenticated ON public.studios
  FOR SELECT TO authenticated USING (true);
CREATE POLICY media_studios_read_authenticated ON public.media_studios
  FOR SELECT TO authenticated USING (true);
CREATE POLICY media_relations_read_authenticated ON public.media_relations
  FOR SELECT TO authenticated USING (true);
CREATE POLICY streaming_providers_read_authenticated ON public.streaming_providers
  FOR SELECT TO authenticated USING (true);
CREATE POLICY watch_provider_coverage_read_authenticated ON public.watch_provider_coverage
  FOR SELECT TO authenticated USING (true);
CREATE POLICY media_watch_providers_read_authenticated ON public.media_watch_providers
  FOR SELECT TO authenticated USING (true);
-- api_cache intentionally has no client policy.

REVOKE ALL ON TABLE
  public.profiles,
  public.user_rank_settings,
  public.watchlist_items,
  public.dismissed_media,
  public.watchlist_events,
  public.user_providers
FROM anon, authenticated;

-- Required explicit mutation boundary: clients use security-definer RPCs instead.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.watchlist_items FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.user_rank_settings FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.watchlist_events FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.dismissed_media FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.profiles FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.user_providers FROM anon, authenticated;

GRANT SELECT ON TABLE
  public.profiles,
  public.user_rank_settings,
  public.watchlist_items,
  public.dismissed_media,
  public.watchlist_events,
  public.user_providers
TO authenticated;

GRANT ALL ON TABLE
  public.profiles,
  public.user_rank_settings,
  public.watchlist_items,
  public.dismissed_media,
  public.watchlist_events,
  public.user_providers
TO service_role;
GRANT ALL ON SEQUENCE public.watchlist_events_id_seq TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_rank_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watchlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dismissed_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watchlist_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_providers ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_select_self ON public.profiles
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = id);
CREATE POLICY user_rank_settings_select_self ON public.user_rank_settings
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY watchlist_items_select_self ON public.watchlist_items
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY dismissed_media_select_self ON public.dismissed_media
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY watchlist_events_select_self ON public.watchlist_events
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY user_providers_select_self ON public.user_providers
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.bootstrap_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_display_name text;
BEGIN
  v_display_name := left(
    coalesce(
      nullif(btrim(NEW.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(NEW.email, '@', 1), ''),
      'Cine-Verse member'
    ),
    80
  );

  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, v_display_name)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_rank_settings (user_id, rank, decay_days)
  VALUES
    (NEW.id, 1, 14),
    (NEW.id, 2, 30),
    (NEW.id, 3, 60),
    (NEW.id, 4, 90)
  ON CONFLICT (user_id, rank) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.bootstrap_new_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created_bootstrap_cine_verse
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.bootstrap_new_user();
