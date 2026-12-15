-- Add full TV/anime detail columns so cached catalog rows can be fully hydrated
-- and served without re-fetching from upstream.
ALTER TABLE public.media_items
  ADD COLUMN IF NOT EXISTS season_count integer
    CHECK (season_count IS NULL OR season_count >= 0),
  ADD COLUMN IF NOT EXISTS status text,
  ADD COLUMN IF NOT EXISTS original_language text;

CREATE INDEX IF NOT EXISTS media_items_status_idx
  ON public.media_items (status);
