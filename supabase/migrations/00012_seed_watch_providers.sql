-- Seed the watch-provider catalog so the "Where do you watch?" onboarding
-- section and Settings page provider list are populated on Supabase Cloud.
-- seed.sql is not applied by `supabase db push`; this migration guarantees the
-- provider rows exist after any deployment.
INSERT INTO public.streaming_providers (tmdb_provider_id, name, display_priority)
VALUES
  (8, 'Netflix', 10),
  (9, 'Amazon Prime Video', 20),
  (337, 'Disney+', 30),
  (350, 'Apple TV+', 40),
  (15, 'Hulu', 50),
  (283, 'Crunchyroll', 60),
  (531, 'Paramount+', 70),
  (1899, 'Max', 80)
ON CONFLICT (tmdb_provider_id) DO NOTHING;
