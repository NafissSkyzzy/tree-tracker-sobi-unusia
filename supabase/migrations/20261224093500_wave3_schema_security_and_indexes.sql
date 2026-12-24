-- TREE TRACKER — Wave 3A DRAFT Migration 1 of 2 (REVISED — REVIEW ONLY, NOT EXECUTED)
-- Scope:
--   - P-04: Nullable client_request_id + request_fingerprint + UNIQUE constraint + immutability guard
--   - P-06/A-10: Replace legacy UTC planted_at CHECK with fixed WIB range 2026-01-01..2026-12-28 (NOT VALID)
--   - A-05: Column-level UPDATE grant (display_name, organization) + immutability trigger on public.admin_profiles
--   - A-09: Revoke direct DELETE on public.trees + append-only public.tree_status_audit_logs table + RLS
--   - A-19: Targeted indexes aligned with actual queries and deterministic pagination tie-breakers
--
-- Explicit non-changes in this migration:
--   - Does NOT drop tables, columns, or existing indexes.
--   - Does NOT touch storage.buckets or storage.objects policies (tree_photos_admin_delete audited separately).
--   - Does NOT add admin_replace_tree_photo (A-13 removed from Wave 3 per final decision).
--   - At current scale (600-2,000 rows), standard CREATE INDEX finishes in milliseconds.
--     For very large future tables under heavy writes, run new indexes standalone outside BEGIN/COMMIT
--     using CREATE INDEX CONCURRENTLY.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. P-04: Idempotency key & payload fingerprint columns on public.trees
-- ---------------------------------------------------------------------------
-- Both columns are nullable so historical records stay untouched (UNIQUE permits multiple NULLs).
-- request_fingerprint stores a SHA-256 hex digest (no extra plain-text PII) to detect accidental
-- or malicious reuse of the same client_request_id with a different payload.
ALTER TABLE public.trees
  ADD COLUMN IF NOT EXISTS client_request_id uuid,
  ADD COLUMN IF NOT EXISTS request_fingerprint text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'trees'
      AND c.conname = 'trees_client_request_id_key'
  ) THEN
    ALTER TABLE public.trees
      ADD CONSTRAINT trees_client_request_id_key UNIQUE (client_request_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'trees'
      AND c.conname = 'trees_idempotency_pair_chk'
  ) THEN
    ALTER TABLE public.trees
      ADD CONSTRAINT trees_idempotency_pair_chk
      CHECK ((client_request_id IS NULL) = (request_fingerprint IS NULL)) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'trees'
      AND c.conname = 'trees_request_fingerprint_format_chk'
  ) THEN
    ALTER TABLE public.trees
      ADD CONSTRAINT trees_request_fingerprint_format_chk
      CHECK (request_fingerprint IS NULL OR request_fingerprint ~ '^[0-9a-f]{64}$') NOT VALID;
  END IF;
END;
$$;

-- Extend trees immutability trigger so idempotency columns cannot be tampered with after insert.
CREATE OR REPLACE FUNCTION public.enforce_trees_immutability()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.id <> OLD.id THEN
    RAISE EXCEPTION 'id cannot be modified.' USING ERRCODE = '22023';
  END IF;
  IF NEW.tracking_code <> OLD.tracking_code THEN
    RAISE EXCEPTION 'tracking_code cannot be modified.' USING ERRCODE = '22023';
  END IF;
  IF NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'created_at cannot be modified.' USING ERRCODE = '22023';
  END IF;
  IF NEW.client_request_id IS DISTINCT FROM OLD.client_request_id THEN
    RAISE EXCEPTION 'client_request_id cannot be modified.' USING ERRCODE = '22023';
  END IF;
  IF NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint THEN
    RAISE EXCEPTION 'request_fingerprint cannot be modified.' USING ERRCODE = '22023';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_trees_immutability() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. P-06 / A-10: Align planted_at CHECK to fixed event range 2026-01-01..2026-12-28
-- ---------------------------------------------------------------------------
-- Remove legacy unnamed inline UTC constraint (planted_at <= CURRENT_DATE + 1) discovered via
-- pg_get_constraintdef so 2026-12-28 is never falsely rejected during UTC lag hours.
DO $$
DECLARE
  v_conname text;
BEGIN
  FOR v_conname IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'trees'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%planted_at%'
      AND pg_get_constraintdef(c.oid) ILIKE '%CURRENT_DATE%'
  LOOP
    EXECUTE format('ALTER TABLE public.trees DROP CONSTRAINT %I', v_conname);
  END LOOP;
END;
$$;

-- NOT VALID avoids failing rollout if legacy test rows sit outside range.
-- Validate manually after running pre-flight SELECT check:
--   ALTER TABLE public.trees VALIDATE CONSTRAINT trees_planted_at_range_chk;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'trees'
      AND c.conname = 'trees_planted_at_range_chk'
  ) THEN
    ALTER TABLE public.trees
      ADD CONSTRAINT trees_planted_at_range_chk
      CHECK (planted_at >= DATE '2026-01-01' AND planted_at <= DATE '2026-12-28') NOT VALID;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. A-05: Tighten public.admin_profiles UPDATE privileges & immutability
-- ---------------------------------------------------------------------------
REVOKE UPDATE ON TABLE public.admin_profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (display_name, organization) ON TABLE public.admin_profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_admin_profiles_immutability()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.id <> OLD.id THEN
    RAISE EXCEPTION 'admin_profiles.id cannot be modified.' USING ERRCODE = '22023';
  END IF;
  IF NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'admin_profiles.created_at cannot be modified.' USING ERRCODE = '22023';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_admin_profiles_immutability() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS admin_profiles_enforce_immutability ON public.admin_profiles;
CREATE TRIGGER admin_profiles_enforce_immutability
  BEFORE UPDATE ON public.admin_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_admin_profiles_immutability();

-- Reject whitespace-only organization values on future writes without blocking legacy rows.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'admin_profiles'
      AND c.conname = 'admin_profiles_organization_nonblank_chk'
  ) THEN
    ALTER TABLE public.admin_profiles
      ADD CONSTRAINT admin_profiles_organization_nonblank_chk
      CHECK (organization IS NULL OR char_length(btrim(organization)) > 0) NOT VALID;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. A-09: Revoke direct DELETE on public.trees & add append-only audit log
-- ---------------------------------------------------------------------------
-- Verified zero .delete() calls on public.trees across src/.
-- Future operational deletions must pass through an audited procedure/operator SQL.
-- Note: tree_photos_admin_delete on storage.objects is intentionally NOT changed here;
-- it is audited separately before any revocation migration.
REVOKE DELETE ON TABLE public.trees FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS trees_admin_delete ON public.trees;

-- tree_id uses ON DELETE SET NULL alongside a tracking_code snapshot so audit history survives
-- even if an operator later deletes a spam/test record via controlled maintenance SQL.
CREATE TABLE IF NOT EXISTS public.tree_status_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tree_id uuid REFERENCES public.trees (id) ON DELETE SET NULL,
  tracking_code text NOT NULL,
  admin_id uuid REFERENCES public.admin_profiles (id) ON DELETE SET NULL,
  old_status public.tree_status NOT NULL,
  new_status public.tree_status NOT NULL,
  review_note text CHECK (review_note IS NULL OR char_length(review_note) <= 1000),
  changed_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT tree_status_audit_logs_reject_note_chk CHECK (
    new_status <> 'rejected'::public.tree_status
    OR char_length(btrim(coalesce(review_note, ''))) > 0
  )
);

ALTER TABLE public.tree_status_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.tree_status_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.tree_status_audit_logs TO authenticated;

DROP POLICY IF EXISTS tree_status_audit_logs_admin_select ON public.tree_status_audit_logs;
CREATE POLICY tree_status_audit_logs_admin_select
  ON public.tree_status_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- No INSERT/UPDATE/DELETE policies or grants exist for any client role:
-- writes happen solely inside SECURITY DEFINER RPC public.admin_set_tree_status.

-- ---------------------------------------------------------------------------
-- 5. A-19: Targeted indexes aligned with real query patterns
-- ---------------------------------------------------------------------------
-- Deterministic pagination & export ordering (created_at DESC, id DESC).
CREATE INDEX IF NOT EXISTS trees_created_at_id_idx
  ON public.trees (created_at DESC, id DESC);

-- Normalized unique participant aggregation (COUNT(DISTINCT upper(btrim(nim)))).
CREATE INDEX IF NOT EXISTS trees_nim_normalized_idx
  ON public.trees (upper(btrim(nim)));

-- Partial FK index for admin_profiles joins / ON DELETE SET NULL maintenance.
CREATE INDEX IF NOT EXISTS trees_reviewed_by_idx
  ON public.trees (reviewed_by)
  WHERE reviewed_by IS NOT NULL;

-- Partial index serving get_public_tree_pins() (verified rows ordered by created_at DESC, id DESC).
CREATE INDEX IF NOT EXISTS trees_verified_created_at_id_idx
  ON public.trees (created_at DESC, id DESC)
  WHERE status = 'verified'::public.tree_status;

-- Audit history lookup per tree (newest first).
CREATE INDEX IF NOT EXISTS tree_status_audit_logs_tree_changed_at_idx
  ON public.tree_status_audit_logs (tree_id, changed_at DESC);

COMMIT;
