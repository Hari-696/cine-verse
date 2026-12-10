-- Minimal push-token registry for the Deno WebCrypto FCM dispatcher.
CREATE TABLE public.push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE CHECK (length(btrim(token)) BETWEEN 10 AND 4096),
  platform text NOT NULL DEFAULT 'web' CHECK (platform IN ('web', 'android', 'ios')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX push_tokens_user_idx ON public.push_tokens (user_id, updated_at DESC);

CREATE TRIGGER push_tokens_set_updated_at
BEFORE UPDATE ON public.push_tokens
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

REVOKE ALL ON TABLE public.push_tokens FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.push_tokens FROM anon, authenticated;
GRANT SELECT ON TABLE public.push_tokens TO authenticated;
GRANT ALL ON TABLE public.push_tokens TO service_role;

ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY push_tokens_select_self ON public.push_tokens
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

-- Claiming a notification before delivery prevents concurrent dispatchers from
-- sending the same pending event twice.
ALTER TABLE public.notifications
  DROP CONSTRAINT notifications_status_check;
ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_status_check
  CHECK (status IN ('pending', 'processing', 'sent', 'failed'));
ALTER TABLE public.notifications
  ADD COLUMN locked_at timestamptz;

CREATE OR REPLACE FUNCTION public.register_push_token(
  p_token text,
  p_platform text DEFAULT 'web'
)
RETURNS public.push_tokens
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_token text := btrim(p_token);
  v_platform text := lower(btrim(p_platform));
  v_push_token public.push_tokens;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF length(v_token) NOT BETWEEN 10 AND 4096 THEN
    RAISE EXCEPTION 'Push token length is invalid' USING ERRCODE = '22023';
  END IF;
  IF v_platform NOT IN ('web', 'android', 'ios') THEN
    RAISE EXCEPTION 'Push platform is invalid' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.push_tokens
    WHERE token = v_token AND user_id <> v_uid
  ) THEN
    RAISE EXCEPTION 'Push token is already registered' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.push_tokens (user_id, token, platform)
  VALUES (v_uid, v_token, v_platform)
  ON CONFLICT (token) DO UPDATE
    SET platform = EXCLUDED.platform
  RETURNING * INTO v_push_token;

  RETURN v_push_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.unregister_push_token(p_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.push_tokens
  WHERE user_id = v_uid AND token = btrim(p_token);
END;
$$;

REVOKE ALL ON FUNCTION public.register_push_token(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.unregister_push_token(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_push_token(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unregister_push_token(text) TO authenticated;
