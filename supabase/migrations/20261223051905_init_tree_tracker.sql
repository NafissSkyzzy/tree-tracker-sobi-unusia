-- TREE TRACKER Phase 4 draft migration.
-- Scope: enum, tables, indexes, tracking code generator, RPCs, RLS policies, and private Storage bucket.
-- Review carefully before running in Supabase SQL Editor or via Supabase CLI.
-- Do NOT expect any admin accounts to be created automatically by this file.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Extensions
-- ---------------------------------------------------------------------------
-- Supabase normally installs pgcrypto in the `extensions` schema.
-- Functions below include `extensions` in search_path so gen_random_bytes works cleanly.
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- 2. Enum types
-- ---------------------------------------------------------------------------
-- Guarded with DO block because PostgreSQL lacks CREATE TYPE IF NOT EXISTS.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'tree_status'
  ) THEN
    CREATE TYPE public.tree_status AS ENUM ('pending', 'verified', 'rejected');
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Shared helper trigger functions
-- ---------------------------------------------------------------------------
-- Keeps updated_at current on row modifications.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Protects immutable audit/identity columns on public.trees during updates.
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
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Generates a high-entropy, human-readable tracking code (TT-XXXX-XXXX-XXXX).
-- Uses a 32-character alphabet without ambiguous 0/O/1/I so byte & 31 has zero modulo bias.
-- 12 characters * 5 bits = 60 bits of entropy.
CREATE OR REPLACE FUNCTION public.generate_tracking_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_alphabet CONSTANT text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_chars text := '';
  v_i integer;
  v_idx integer;
BEGIN
  v_bytes := gen_random_bytes(12);
  FOR v_i IN 0..11 LOOP
    v_idx := (get_byte(v_bytes, v_i) & 31) + 1;
    v_chars := v_chars || substr(v_alphabet, v_idx, 1);
  END LOOP;

  RETURN 'TT-'
    || substr(v_chars, 1, 4) || '-'
    || substr(v_chars, 5, 4) || '-'
    || substr(v_chars, 9, 4);
END;
$$;

-- Lock down internal helper functions so clients cannot invoke them directly.
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_trees_immutability() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_tracking_code() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Tables
-- ---------------------------------------------------------------------------
-- Administrator profiles linked 1:1 with auth.users.
-- Provision rows manually via Supabase Dashboard or operator SQL after creating Auth users.
CREATE TABLE IF NOT EXISTS public.admin_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 120),
  organization text CHECK (organization IS NULL OR char_length(btrim(organization)) <= 160),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS admin_profiles_set_updated_at ON public.admin_profiles;
CREATE TRIGGER admin_profiles_set_updated_at
  BEFORE UPDATE ON public.admin_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Primary tree documentation table (one tree = one record).
-- Contains participant PII; direct SELECT/UPDATE/DELETE by anon is strictly forbidden.
CREATE TABLE IF NOT EXISTS public.trees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_code text NOT NULL DEFAULT public.generate_tracking_code(),
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 120),
  nim text NOT NULL CHECK (
    char_length(btrim(nim)) BETWEEN 5 AND 30
    AND btrim(nim) ~ '^[A-Za-z0-9.-]+$'
  ),
  study_program text NOT NULL CHECK (
    study_program IN (
      'Hukum Keluarga Islam',
      'Ilmu Hukum',
      'Ekonomi Syariah',
      'Akuntansi',
      'PAI',
      'Tadris',
      'PGMI',
      'PGPAUD',
      'Teknik Informatika',
      'Teknologi AgroIndustri',
      'Psikologi'
    )
  ),
  species_common_name text NOT NULL CHECK (
    species_common_name IN ('Mahoni', 'Sengon', 'Nangka')
  ),
  latitude double precision NOT NULL CHECK (
    latitude NOT IN ('NaN'::double precision, 'Infinity'::double precision, '-Infinity'::double precision)
    AND latitude BETWEEN -90 AND 90
  ),
  longitude double precision NOT NULL CHECK (
    longitude NOT IN ('NaN'::double precision, 'Infinity'::double precision, '-Infinity'::double precision)
    AND longitude BETWEEN -180 AND 180
  ),
  -- Mirrors MAX_GPS_ACCURACY_METERS = 30 in src/features/participant/constants/formOptions.ts.
  accuracy_meters double precision NOT NULL CHECK (
    accuracy_meters NOT IN ('NaN'::double precision, 'Infinity'::double precision, '-Infinity'::double precision)
    AND accuracy_meters >= 0
    AND accuracy_meters <= 30
  ),
  gps_captured_at timestamptz NOT NULL,
  planted_at date NOT NULL CHECK (planted_at <= (CURRENT_DATE + 1)),
  -- Path must live under submissions/ with a UUID filename and image extension (no PII in filenames).
  photo_storage_path text NOT NULL CHECK (
    photo_storage_path ~ '^submissions/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp)$'
  ),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  -- Auto-verified upon successful submission via submit_tree; admins may later mark rejected.
  status public.tree_status NOT NULL DEFAULT 'verified',
  reviewed_by uuid REFERENCES public.admin_profiles (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_note text CHECK (review_note IS NULL OR char_length(review_note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT trees_tracking_code_key UNIQUE (tracking_code),
  CONSTRAINT trees_tracking_code_format_chk CHECK (
    tracking_code ~ '^TT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$'
  ),
  CONSTRAINT trees_photo_storage_path_key UNIQUE (photo_storage_path)
);

DROP TRIGGER IF EXISTS trees_enforce_immutability ON public.trees;
CREATE TRIGGER trees_enforce_immutability
  BEFORE UPDATE ON public.trees
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_trees_immutability();

-- Indexes tailored to admin review queues, analytics, participant lookup, and public map queries.
CREATE INDEX IF NOT EXISTS trees_status_created_at_idx
  ON public.trees (status, created_at DESC);

CREATE INDEX IF NOT EXISTS trees_planted_at_idx
  ON public.trees (planted_at DESC);

CREATE INDEX IF NOT EXISTS trees_study_program_idx
  ON public.trees (study_program);

CREATE INDEX IF NOT EXISTS trees_nim_idx
  ON public.trees (nim);

-- ---------------------------------------------------------------------------
-- 5. Admin authorization helper (non-recursive RLS)
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER executes as the migration owner (which bypasses RLS on admin_profiles),
-- preventing recursive RLS evaluation when policies on admin_profiles, trees, or storage call it.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.admin_profiles ap
      WHERE ap.id = auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Row Level Security & table privileges
-- ---------------------------------------------------------------------------
ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trees ENABLE ROW LEVEL SECURITY;

-- Explicit defense-in-depth privilege tightening.
-- Direct INSERT and UPDATE on public.trees are revoked even for authenticated users:
-- submissions must go through public.submit_tree and status changes through public.admin_set_tree_status.
REVOKE ALL ON TABLE public.admin_profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.trees FROM PUBLIC, anon, authenticated;

GRANT SELECT, UPDATE ON TABLE public.admin_profiles TO authenticated;
GRANT SELECT, DELETE ON TABLE public.trees TO authenticated;

-- admin_profiles policies: self-read and self-update only (no client INSERT/DELETE).
-- Direct comparison (id = auth.uid()) avoids any function call or recursion risk.
DROP POLICY IF EXISTS admin_profiles_select_self ON public.admin_profiles;
CREATE POLICY admin_profiles_select_self
  ON public.admin_profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS admin_profiles_update_self ON public.admin_profiles;
CREATE POLICY admin_profiles_update_self
  ON public.admin_profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- trees policies: administrators may SELECT and DELETE directly; INSERT/UPDATE are RPC-only.
DROP POLICY IF EXISTS trees_admin_select ON public.trees;
CREATE POLICY trees_admin_select
  ON public.trees
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Ensure no direct UPDATE policy remains that could bypass admin_set_tree_status auditing.
DROP POLICY IF EXISTS trees_admin_update ON public.trees;

DROP POLICY IF EXISTS trees_admin_delete ON public.trees;
CREATE POLICY trees_admin_delete
  ON public.trees
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ---------------------------------------------------------------------------
-- 7. Public & submission RPC contracts
-- ---------------------------------------------------------------------------
-- Submits one tree record on behalf of an anonymous (or signed-in) participant.
-- Server generates tracking_code, forces status = 'verified', and leaves review fields NULL.
-- Verifies that the referenced image already exists in private bucket `tree-photos`.
CREATE OR REPLACE FUNCTION public.submit_tree(
  p_full_name text,
  p_nim text,
  p_study_program text,
  p_species_common_name text,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_meters double precision,
  p_gps_captured_at timestamptz,
  p_planted_at date,
  p_photo_storage_path text,
  p_notes text DEFAULT NULL
)
RETURNS TABLE (
  tracking_code text,
  status public.tree_status,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_full_name text := btrim(coalesce(p_full_name, ''));
  v_nim text := btrim(coalesce(p_nim, ''));
  v_study_program text := btrim(coalesce(p_study_program, ''));
  v_species text := btrim(coalesce(p_species_common_name, ''));
  v_photo_path text := btrim(coalesce(p_photo_storage_path, ''));
  v_notes text := NULLIF(btrim(coalesce(p_notes, '')), '');
  v_tracking_code text;
  v_attempt integer := 0;
  v_max_attempts CONSTANT integer := 10;
  v_created_at timestamptz;
BEGIN
  -- Input validation with readable errors (defense in depth alongside table CHECKs).
  IF char_length(v_full_name) < 2 OR char_length(v_full_name) > 120 THEN
    RAISE EXCEPTION 'Nama lengkap harus antara 2 hingga 120 karakter.' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_nim) < 5 OR char_length(v_nim) > 30 OR v_nim !~ '^[A-Za-z0-9.-]+$' THEN
    RAISE EXCEPTION 'Format NIM tidak valid.' USING ERRCODE = '22023';
  END IF;

  IF v_study_program NOT IN (
    'Hukum Keluarga Islam',
    'Ilmu Hukum',
    'Ekonomi Syariah',
    'Akuntansi',
    'PAI',
    'Tadris',
    'PGMI',
    'PGPAUD',
    'Teknik Informatika',
    'Teknologi AgroIndustri',
    'Psikologi'
  ) THEN
    RAISE EXCEPTION 'Program studi tidak terdaftar.' USING ERRCODE = '22023';
  END IF;

  IF v_species NOT IN ('Mahoni', 'Sengon', 'Nangka') THEN
    RAISE EXCEPTION 'Jenis pohon harus Mahoni, Sengon, atau Nangka.' USING ERRCODE = '22023';
  END IF;

  IF p_latitude IS NULL
     OR p_latitude IN ('NaN'::double precision, 'Infinity'::double precision, '-Infinity'::double precision)
     OR p_latitude < -90 OR p_latitude > 90 THEN
    RAISE EXCEPTION 'Latitude tidak valid.' USING ERRCODE = '22023';
  END IF;

  IF p_longitude IS NULL
     OR p_longitude IN ('NaN'::double precision, 'Infinity'::double precision, '-Infinity'::double precision)
     OR p_longitude < -180 OR p_longitude > 180 THEN
    RAISE EXCEPTION 'Longitude tidak valid.' USING ERRCODE = '22023';
  END IF;

  IF p_accuracy_meters IS NULL
     OR p_accuracy_meters IN ('NaN'::double precision, 'Infinity'::double precision, '-Infinity'::double precision)
     OR p_accuracy_meters < 0 OR p_accuracy_meters > 30 THEN
    RAISE EXCEPTION 'Akurasi GPS harus antara 0 hingga 30 meter.' USING ERRCODE = '22023';
  END IF;

  IF p_gps_captured_at IS NULL OR p_gps_captured_at > (now() + interval '10 minutes') THEN
    RAISE EXCEPTION 'Waktu pengambilan GPS tidak valid.' USING ERRCODE = '22023';
  END IF;

  IF p_planted_at IS NULL OR p_planted_at > (CURRENT_DATE + 1) THEN
    RAISE EXCEPTION 'Tanggal penanaman tidak valid.' USING ERRCODE = '22023';
  END IF;

  IF v_photo_path !~ '^submissions/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp)$' THEN
    RAISE EXCEPTION 'Path foto tidak valid.' USING ERRCODE = '22023';
  END IF;

  IF v_notes IS NOT NULL AND char_length(v_notes) > 1000 THEN
    RAISE EXCEPTION 'Catatan maksimal 1.000 karakter.' USING ERRCODE = '22023';
  END IF;

  -- Confirm the referenced photo object was actually uploaded to tree-photos.
  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects o
    WHERE o.bucket_id = 'tree-photos'
      AND o.name = v_photo_path
  ) THEN
    RAISE EXCEPTION 'Foto belum ditemukan di penyimpanan tree-photos.' USING ERRCODE = '22023';
  END IF;

  -- Retry only on the vanishingly unlikely chance of a tracking_code collision.
  LOOP
    v_attempt := v_attempt + 1;
    v_tracking_code := public.generate_tracking_code();

    BEGIN
      INSERT INTO public.trees (
        tracking_code,
        full_name,
        nim,
        study_program,
        species_common_name,
        latitude,
        longitude,
        accuracy_meters,
        gps_captured_at,
        planted_at,
        photo_storage_path,
        notes,
        status,
        reviewed_by,
        reviewed_at,
        review_note
      )
      VALUES (
        v_tracking_code,
        v_full_name,
        v_nim,
        v_study_program,
        v_species,
        p_latitude,
        p_longitude,
        p_accuracy_meters,
        p_gps_captured_at,
        p_planted_at,
        v_photo_path,
        v_notes,
        'verified',
        NULL,
        NULL,
        NULL
      )
      RETURNING public.trees.created_at INTO v_created_at;

      RETURN QUERY SELECT v_tracking_code, 'verified'::public.tree_status, v_created_at;
      RETURN;
    EXCEPTION
      WHEN unique_violation THEN
        IF EXISTS (
          SELECT 1 FROM public.trees t WHERE t.photo_storage_path = v_photo_path
        ) THEN
          RAISE EXCEPTION 'Foto ini sudah digunakan pada dokumentasi lain.' USING ERRCODE = '23505';
        END IF;
        IF v_attempt >= v_max_attempts THEN
          RAISE EXCEPTION 'Gagal membuat kode dokumentasi unik. Silakan coba lagi.' USING ERRCODE = '23505';
        END IF;
    END;
  END LOOP;
END;
$$;

-- Audited admin-only status transition RPC.
-- Sets reviewed_by = auth.uid() and reviewed_at = now() server-side so callers cannot spoof audit fields.
CREATE OR REPLACE FUNCTION public.admin_set_tree_status(
  p_tree_id uuid,
  p_status public.tree_status,
  p_review_note text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  tracking_code text,
  status public.tree_status,
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_note text := NULLIF(btrim(coalesce(p_review_note, '')), '');
  v_id uuid;
  v_tracking_code text;
  v_status public.tree_status;
  v_reviewed_by uuid;
  v_reviewed_at timestamptz;
  v_review_note text;
  v_updated_at timestamptz;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Akses ditolak. Hanya admin terdaftar yang dapat mengubah status.'
      USING ERRCODE = '42501';
  END IF;

  IF p_tree_id IS NULL THEN
    RAISE EXCEPTION 'ID dokumentasi wajib diisi.' USING ERRCODE = '22023';
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('verified', 'rejected') THEN
    RAISE EXCEPTION 'Status review hanya boleh verified atau rejected.' USING ERRCODE = '22023';
  END IF;

  IF v_note IS NOT NULL AND char_length(v_note) > 1000 THEN
    RAISE EXCEPTION 'Catatan review maksimal 1.000 karakter.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.trees AS t
  SET
    status = p_status,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    review_note = v_note
  WHERE t.id = p_tree_id
  RETURNING
    t.id,
    t.tracking_code,
    t.status,
    t.reviewed_by,
    t.reviewed_at,
    t.review_note,
    t.updated_at
  INTO
    v_id,
    v_tracking_code,
    v_status,
    v_reviewed_by,
    v_reviewed_at,
    v_review_note,
    v_updated_at;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Dokumentasi pohon tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  RETURN QUERY SELECT
    v_id,
    v_tracking_code,
    v_status,
    v_reviewed_by,
    v_reviewed_at,
    v_review_note,
    v_updated_at;
END;
$$;

-- Non-PII history lookup by exact tracking_code.
-- Never returns full_name, nim, study_program, notes, review_note, photo_storage_path, or reviewed_by.
-- Drop first in case an earlier draft with review_note in the return signature exists.
DROP FUNCTION IF EXISTS public.lookup_tree_by_tracking_code(text);
CREATE OR REPLACE FUNCTION public.lookup_tree_by_tracking_code(p_code text)
RETURNS TABLE (
  tracking_code text,
  species_common_name text,
  latitude double precision,
  longitude double precision,
  accuracy_meters double precision,
  planted_at date,
  status public.tree_status,
  reviewed_at timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code text := upper(btrim(coalesce(p_code, '')));
BEGIN
  IF char_length(v_code) < 4 OR char_length(v_code) > 40 OR v_code !~ '^[A-Z0-9-]+$' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    t.tracking_code,
    t.species_common_name,
    t.latitude,
    t.longitude,
    t.accuracy_meters,
    t.planted_at,
    t.status,
    t.reviewed_at,
    t.created_at
  FROM public.trees t
  WHERE t.tracking_code = v_code
  LIMIT 1;
END;
$$;

-- Non-PII map feed containing verified entries only.
-- Never exposes tracking_code, full_name, nim, study_program, notes, or photo_storage_path.
CREATE OR REPLACE FUNCTION public.get_public_tree_pins()
RETURNS TABLE (
  id uuid,
  species_common_name text,
  latitude double precision,
  longitude double precision,
  accuracy_meters double precision,
  planted_at date,
  status public.tree_status
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    t.id,
    t.species_common_name,
    t.latitude,
    t.longitude,
    t.accuracy_meters,
    t.planted_at,
    t.status
  FROM public.trees t
  WHERE t.status = 'verified'
  ORDER BY t.created_at DESC;
$$;

-- Restrict RPC execute permissions explicitly.
REVOKE ALL ON FUNCTION public.submit_tree(
  text, text, text, text, double precision, double precision, double precision,
  timestamptz, date, text, text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_tree(
  text, text, text, text, double precision, double precision, double precision,
  timestamptz, date, text, text
) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.admin_set_tree_status(
  uuid, public.tree_status, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_tree_status(
  uuid, public.tree_status, text
) TO authenticated;

REVOKE ALL ON FUNCTION public.lookup_tree_by_tracking_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_tree_by_tracking_code(text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.get_public_tree_pins() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_tree_pins() TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8. Private Storage bucket & policies (tree-photos)
-- ---------------------------------------------------------------------------
-- Bucket is private (public = false). Admins retrieve images via short-lived signed URLs.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'tree-photos',
  'tree-photos',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Allow insert-only uploads under submissions/<uuid>.<ext>.
-- Clients must NOT pass upsert: true because anon has no SELECT/UPDATE policy.
DROP POLICY IF EXISTS tree_photos_public_insert ON storage.objects;
CREATE POLICY tree_photos_public_insert
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    bucket_id = 'tree-photos'
    AND name ~ '^submissions/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp)$'
  );

-- Administrators may read (createSignedUrl) and delete photos inside tree-photos.
DROP POLICY IF EXISTS tree_photos_admin_select ON storage.objects;
CREATE POLICY tree_photos_admin_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'tree-photos'
    AND public.is_admin()
  );

DROP POLICY IF EXISTS tree_photos_admin_delete ON storage.objects;
CREATE POLICY tree_photos_admin_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'tree-photos'
    AND public.is_admin()
  );

COMMIT;
