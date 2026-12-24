-- TREE TRACKER — Wave 3C LOCAL DRAFT Migration (REVIEW ONLY, NOT EXECUTED)
-- Scope:
--   - Private rate-limit storage table (HMAC-SHA256 daily hashes only; zero raw IP/NIM PII)
--   - Atomic RPC public.check_and_increment_submission_rate() restricted strictly to service_role
--   - Bounded cleanup RPC public.prune_expired_submission_rate_limits() restricted strictly to service_role
--
-- Explicit non-changes in this migration:
--   - Does NOT modify or drop storage.objects policies (tree_photos_public_insert remains intact until cutover).
--   - Does NOT revoke anon/authenticated EXECUTE on public.submit_tree (remains intact until cutover).
--   - Does NOT alter public.trees, public.admin_profiles, or any existing data.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Private rate-limit bucket table (service_role only)
-- ---------------------------------------------------------------------------
-- bucket_key format: (ip|nim):YYYY-MM-DD:<64-char-lowercase-hex-hmac-sha256>
-- Strict CHECK prevents accidental storage of raw IP addresses or NIM values.
CREATE TABLE IF NOT EXISTS public.submission_rate_limits (
  bucket_key text PRIMARY KEY,
  request_count integer NOT NULL CHECK (request_count >= 1),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  window_expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT submission_rate_limits_bucket_key_format_chk CHECK (
    bucket_key ~ '^(ip|nim):[0-9]{4}-[0-9]{2}-[0-9]{2}:[0-9a-f]{64}$'
  ),
  CONSTRAINT submission_rate_limits_window_order_chk CHECK (
    window_expires_at > window_started_at
  )
);

CREATE INDEX IF NOT EXISTS submission_rate_limits_expires_at_idx
  ON public.submission_rate_limits (window_expires_at);

ALTER TABLE public.submission_rate_limits ENABLE ROW LEVEL SECURITY;

-- Default deny for all client roles; only service_role may read/write.
REVOKE ALL ON TABLE public.submission_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.submission_rate_limits TO service_role;

-- ---------------------------------------------------------------------------
-- 2. Atomic check-and-increment RPC (service_role only)
-- ---------------------------------------------------------------------------
-- Uses single-statement INSERT ... ON CONFLICT DO UPDATE so concurrent callers
-- serialize on the row lock with zero lost increments.
-- Caps stored request_count at (p_limit + 1) to prevent integer overflow under abuse.
CREATE OR REPLACE FUNCTION public.check_and_increment_submission_rate(
  p_bucket_key text,
  p_limit integer,
  p_window_seconds integer
)
RETURNS TABLE (
  allowed boolean,
  current_count integer,
  limit_value integer,
  retry_after_seconds integer,
  window_expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_bucket_key text := lower(btrim(coalesce(p_bucket_key, '')));
  v_now timestamptz := now();
  v_count integer;
  v_expires_at timestamptz;
BEGIN
  IF v_bucket_key !~ '^(ip|nim):[0-9]{4}-[0-9]{2}-[0-9]{2}:[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Format bucket_key rate limit tidak valid.' USING ERRCODE = '22023';
  END IF;

  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 1000 THEN
    RAISE EXCEPTION 'Batas rate limit harus antara 1 hingga 1000.' USING ERRCODE = '22023';
  END IF;

  IF p_window_seconds IS NULL OR p_window_seconds < 10 OR p_window_seconds > 86400 THEN
    RAISE EXCEPTION 'Durasi window rate limit harus antara 10 hingga 86400 detik.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.submission_rate_limits AS rl (
    bucket_key,
    request_count,
    window_started_at,
    window_expires_at,
    updated_at
  )
  VALUES (
    v_bucket_key,
    1,
    v_now,
    v_now + make_interval(secs => p_window_seconds),
    v_now
  )
  ON CONFLICT (bucket_key) DO UPDATE
  SET
    request_count = CASE
      WHEN rl.window_expires_at <= v_now THEN 1
      ELSE least(rl.request_count + 1, p_limit + 1)
    END,
    window_started_at = CASE
      WHEN rl.window_expires_at <= v_now THEN v_now
      ELSE rl.window_started_at
    END,
    window_expires_at = CASE
      WHEN rl.window_expires_at <= v_now THEN v_now + make_interval(secs => p_window_seconds)
      ELSE rl.window_expires_at
    END,
    updated_at = v_now
  RETURNING rl.request_count, rl.window_expires_at
  INTO v_count, v_expires_at;

  RETURN QUERY SELECT
    (v_count <= p_limit),
    v_count,
    p_limit,
    CASE
      WHEN v_count <= p_limit THEN 0
      ELSE greatest(1, ceil(extract(epoch FROM (v_expires_at - v_now)))::integer)
    END,
    v_expires_at;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Best-effort rate-slot release RPC on confirmed upload outage (service_role only)
-- ---------------------------------------------------------------------------
-- Prevents innocent participants from hitting a 10-minute NIM lockout solely due to
-- transient Storage 5xx outages. Never extends or resets active windows.
CREATE OR REPLACE FUNCTION public.release_submission_rate_slot(
  p_bucket_key text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_bucket_key text := lower(btrim(coalesce(p_bucket_key, '')));
BEGIN
  IF v_bucket_key !~ '^(ip|nim):[0-9]{4}-[0-9]{2}-[0-9]{2}:[0-9a-f]{64}$' THEN
    RETURN;
  END IF;

  DELETE FROM public.submission_rate_limits
  WHERE bucket_key = v_bucket_key
    AND window_expires_at > now()
    AND request_count <= 1;

  IF FOUND THEN
    RETURN;
  END IF;

  UPDATE public.submission_rate_limits
  SET
    request_count = request_count - 1,
    updated_at = now()
  WHERE bucket_key = v_bucket_key
    AND window_expires_at > now()
    AND request_count > 1;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Bounded expired-bucket pruning RPC (service_role only)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prune_expired_submission_rate_limits(
  p_batch_size integer DEFAULT 500
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_batch_size integer := least(greatest(coalesce(p_batch_size, 500), 1), 5000);
  v_deleted integer := 0;
BEGIN
  WITH expired AS (
    SELECT ctid
    FROM public.submission_rate_limits
    WHERE window_expires_at < now()
    ORDER BY window_expires_at ASC
    LIMIT v_batch_size
  )
  DELETE FROM public.submission_rate_limits rl
  USING expired e
  WHERE rl.ctid = e.ctid;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.check_and_increment_submission_rate(text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_increment_submission_rate(text, integer, integer)
  TO service_role;

REVOKE ALL ON FUNCTION public.release_submission_rate_slot(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_submission_rate_slot(text)
  TO service_role;

REVOKE ALL ON FUNCTION public.prune_expired_submission_rate_limits(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_expired_submission_rate_limits(integer)
  TO service_role;

COMMIT;
