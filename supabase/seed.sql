-- Small onboarding catalog. Regional availability is refreshed from TMDB on detail views.
INSERT INTO public.streaming_providers (id, name, display_priority)
VALUES
  (8, 'Netflix', 10),
  (9, 'Amazon Prime Video', 20),
  (337, 'Disney+', 30),
  (350, 'Apple TV+', 40),
  (15, 'Hulu', 50),
  (283, 'Crunchyroll', 60),
  (531, 'Paramount+', 70),
  (1899, 'Max', 80)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  display_priority = EXCLUDED.display_priority;
