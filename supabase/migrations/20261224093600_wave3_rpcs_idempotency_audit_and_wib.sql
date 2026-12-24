-- TREE TRACKER — Wave 3A DRAFT Migration 2 of 2 (REVISED — REVIEW ONLY, NOT EXECUTED)
-- Prerequisite: 20261224093500_wave3_schema_security_and_indexes.sql
-- Scope:
--   - P-04 & P-06/A-10: Idempotent submit_tree (13 args, p_notes, p_client_request_id, p_photo_sha256 DEFAULT NULL),
--     SHA-256 request_fingerprint mismatch guard (uses photo content hash when supplied so concurrent
--     uploads with distinct Storage UUID paths still deduplicate safely), fixed WIB event range 2026-01-01..2026-12-28
--   - A-09: Audited admin_set_tree_status (mandatory reject reason, skips no-op, writes audit log atomically)
--   - A-06: Admin-only get_admin_display_names() RPC (least privilege: id + display_name only)
--   - A-01: Server-side get_admin_tree_stats() + paginated deterministic get_public_tree_pins(p_limit, p_offset)
--
-- PostgREST overload safety:
--   Old 11-arg submit_tree and 0-arg get_public_tree_pins are DROPPED and replaced by single
--   functions with DEFAULT parameters so legacy clients avoid PGRST203 ambiguous overload errors.
--
-- Note on A-02 Turnstile cutover:
--   During this migration, anon/authenticated EXECUTE on submit_tree stays open ONLY until the
--   submit-tree Edge Function (Turnstile + rate limiting + magic-byte validation) is deployed.
--   A separate Wave 3C cutover migration then revokes anon/authenticated EXECUTE and drops
--   storage.objects policy tree_photos_public_insert so direct API bypass is completely closed.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. P-04 & P-06/A-10: Idempotent submit_tree with fingerprint & fixed date bounds
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.submit_tree(
  text, text, text, text, double precision, double precision, double precision,
  timestamptz, date, text, text
);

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
  p_notes text DEFAULT NULL,
  p_client_request_id uuid DEFAULT NULL,
  p_photo_sha256 text DEFAULT NULL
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
  v_photo_sha256 text := NULLIF(lower(btrim(coalesce(p_photo_sha256, ''))), '');
  v_notes text := NULLIF(btrim(coalesce(p_notes, '')), '');
  v_min_planted_at CONSTANT date := DATE '2026-01-01';
  v_max_planted_at CONSTANT date := DATE '2026-12-28';
  v_lat_norm double precision;
  v_lng_norm double precision;
  v_acc_norm double precision;
  v_gps_utc text;
  v_planted_iso text;
  v_canonical_json text;
  v_request_fingerprint text;
  v_existing_fingerprint text;
  v_tracking_code text;
  v_status public.tree_status;
  v_created_at timestamptz;
  v_constraint_name text;
  v_attempt integer := 0;
  v_max_attempts CONSTANT integer := 10;
BEGIN
  -- Validate numeric finiteness before jsonb_build_array because jsonb rejects NaN/Infinity.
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

  IF v_photo_sha256 IS NOT NULL AND v_photo_sha256 !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Hash foto tidak valid.' USING ERRCODE = '22023';
  END IF;

  -- Canonicalize IEEE-754 signed zero (-0.0 -> 0.0), UTC microsecond timestamp, and ISO date.
  v_lat_norm := CASE WHEN p_latitude = 0 THEN 0::double precision ELSE p_latitude END;
  v_lng_norm := CASE WHEN p_longitude = 0 THEN 0::double precision ELSE p_longitude END;
  v_acc_norm := CASE WHEN p_accuracy_meters = 0 THEN 0::double precision ELSE p_accuracy_meters END;
  v_gps_utc := CASE
    WHEN p_gps_captured_at IS NULL THEN NULL
    ELSE to_char(p_gps_captured_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  END;
  v_planted_iso := CASE
    WHEN p_planted_at IS NULL THEN NULL
    ELSE to_char(p_planted_at, 'YYYY-MM-DD')
  END;

  -- Unambiguous structured JSON array serialization (preserves NULL vs string, escapes control
  -- chars/delimiters/quotes/backslashes, version-tagged 'v2') hashed with SHA-256.
  -- Uses tagged photo content hash ('sha256', v_photo_sha256) when supplied so two concurrent
  -- uploads of identical photo bytes to different random Storage UUID paths still produce the
  -- same fingerprint, while swapping in different photo bytes is rejected (23505).
  -- Falls back to ('path', v_photo_path) only when legacy callers omit p_photo_sha256.
  v_canonical_json := jsonb_build_array(
    'v2',
    v_full_name,
    v_nim,
    v_study_program,
    v_species,
    v_lat_norm,
    v_lng_norm,
    v_acc_norm,
    v_gps_utc,
    v_planted_iso,
    CASE WHEN v_photo_sha256 IS NOT NULL THEN 'sha256' ELSE 'path' END,
    coalesce(v_photo_sha256, v_photo_path),
    v_notes
  )::text;

  v_request_fingerprint := encode(
    extensions.digest(convert_to(v_canonical_json, 'UTF8'), 'sha256'),
    'hex'
  );

  -- Fast idempotent path: runs BEFORE storage.objects existence check so retries after a dropped
  -- cellular response recover the original tracking_code cleanly even if orphan cleanup ran later.
  IF p_client_request_id IS NOT NULL THEN
    SELECT t.tracking_code, t.status, t.created_at, t.request_fingerprint
    INTO v_tracking_code, v_status, v_created_at, v_existing_fingerprint
    FROM public.trees t
    WHERE t.client_request_id = p_client_request_id;

    IF FOUND THEN
      IF v_existing_fingerprint IS DISTINCT FROM v_request_fingerprint THEN
        RAISE EXCEPTION 'ID permintaan sudah digunakan untuk data dokumentasi berbeda. Muat ulang formulir untuk mengirim pohon baru.'
          USING ERRCODE = '23505';
      END IF;
      RETURN QUERY SELECT v_tracking_code, v_status, v_created_at;
      RETURN;
    END IF;
  END IF;

  -- Input validation (defense in depth alongside table CHECK constraints).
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

  -- Absolute timestamp check (WIB lower bound + 10 min future clock-skew tolerance).
  -- Server intentionally does not enforce a strict 15-min stale cap so delayed retries after
  -- outdoor cellular drops remain recoverable; client/API enforce the 15-min freshness limit.
  IF p_gps_captured_at IS NULL
     OR p_gps_captured_at < timestamptz '2026-01-01 00:00:00+07'
     OR p_gps_captured_at > (now() + interval '10 minutes') THEN
    RAISE EXCEPTION 'Waktu pengambilan GPS tidak valid.' USING ERRCODE = '22023';
  END IF;

  -- Fixed calendar range synchronized identically with frontend, API, and table CHECK constraint.
  IF p_planted_at IS NULL
     OR p_planted_at < v_min_planted_at
     OR p_planted_at > v_max_planted_at THEN
    RAISE EXCEPTION 'Tanggal penanaman harus antara 2026-01-01 hingga 2026-12-28 (WIB).'
      USING ERRCODE = '22023';
  END IF;

  IF v_photo_path !~ '^submissions/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp)$' THEN
    RAISE EXCEPTION 'Path foto tidak valid.' USING ERRCODE = '22023';
  END IF;

  IF v_notes IS NOT NULL AND char_length(v_notes) > 1000 THEN
    RAISE EXCEPTION 'Catatan maksimal 1.000 karakter.' USING ERRCODE = '22023';
  END IF;

  -- Confirm the referenced photo object already exists in private bucket `tree-photos`.
  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects o
    WHERE o.bucket_id = 'tree-photos'
      AND o.name = v_photo_path
  ) THEN
    RAISE EXCEPTION 'Foto belum ditemukan di penyimpanan tree-photos.' USING ERRCODE = '22023';
  END IF;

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
        review_note,
        client_request_id,
        request_fingerprint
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
        NULL,
        p_client_request_id,
        CASE WHEN p_client_request_id IS NOT NULL THEN v_request_fingerprint ELSE NULL END
      )
      RETURNING public.trees.created_at INTO v_created_at;

      RETURN QUERY SELECT v_tracking_code, 'verified'::public.tree_status, v_created_at;
      RETURN;
    EXCEPTION
      WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS v_constraint_name = CONSTRAINT_NAME;

        -- Concurrent retry race: another request with the same client_request_id committed first.
        IF p_client_request_id IS NOT NULL THEN
          SELECT t.tracking_code, t.status, t.created_at, t.request_fingerprint
          INTO v_tracking_code, v_status, v_created_at, v_existing_fingerprint
          FROM public.trees t
          WHERE t.client_request_id = p_client_request_id;

          IF FOUND THEN
            IF v_existing_fingerprint IS DISTINCT FROM v_request_fingerprint THEN
              RAISE EXCEPTION 'ID permintaan sudah digunakan untuk data dokumentasi berbeda. Muat ulang formulir untuk mengirim pohon baru.'
                USING ERRCODE = '23505';
            END IF;
            RETURN QUERY SELECT v_tracking_code, v_status, v_created_at;
            RETURN;
          END IF;
        END IF;

        IF v_constraint_name = 'trees_photo_storage_path_key' THEN
          RAISE EXCEPTION 'Foto ini sudah digunakan pada dokumentasi lain.' USING ERRCODE = '23505';
        END IF;

        IF v_attempt >= v_max_attempts THEN
          RAISE EXCEPTION 'Gagal membuat kode dokumentasi unik. Silakan coba lagi.' USING ERRCODE = '23505';
        END IF;
    END;
  END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. A-09: Audited admin_set_tree_status (mandatory reject reason + atomic log)
-- ---------------------------------------------------------------------------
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
  v_admin_id uuid := auth.uid();
  v_now timestamptz := now();
  v_old_status public.tree_status;
  v_old_note text;
  v_old_reviewed_by uuid;
  v_old_reviewed_at timestamptz;
  v_old_updated_at timestamptz;
  v_tracking_code text;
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

  IF p_status = 'rejected'::public.tree_status AND v_note IS NULL THEN
    RAISE EXCEPTION 'Alasan penolakan wajib diisi saat mengubah status menjadi Ditolak.'
      USING ERRCODE = '22023';
  END IF;

  IF v_note IS NOT NULL AND char_length(v_note) > 1000 THEN
    RAISE EXCEPTION 'Catatan review maksimal 1.000 karakter.' USING ERRCODE = '22023';
  END IF;

  SELECT t.tracking_code, t.status, t.review_note, t.reviewed_by, t.reviewed_at, t.updated_at
  INTO v_tracking_code, v_old_status, v_old_note, v_old_reviewed_by, v_old_reviewed_at, v_old_updated_at
  FROM public.trees t
  WHERE t.id = p_tree_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Dokumentasi pohon tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  -- Skip no-op updates so audit history stays clean and reviewed_at is not overwritten.
  IF v_old_status = p_status AND coalesce(v_old_note, '') = coalesce(v_note, '') THEN
    RETURN QUERY SELECT
      p_tree_id,
      v_tracking_code,
      v_old_status,
      v_old_reviewed_by,
      v_old_reviewed_at,
      v_old_note,
      v_old_updated_at;
    RETURN;
  END IF;

  UPDATE public.trees AS t
  SET
    status = p_status,
    reviewed_by = v_admin_id,
    reviewed_at = v_now,
    review_note = v_note
  WHERE t.id = p_tree_id
  RETURNING t.updated_at INTO v_updated_at;

  INSERT INTO public.tree_status_audit_logs (
    tree_id,
    tracking_code,
    admin_id,
    old_status,
    new_status,
    review_note,
    changed_at
  )
  VALUES (
    p_tree_id,
    v_tracking_code,
    v_admin_id,
    v_old_status,
    p_status,
    v_note,
    v_now
  );

  RETURN QUERY SELECT
    p_tree_id,
    v_tracking_code,
    p_status,
    v_admin_id,
    v_now,
    v_note,
    v_updated_at;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. A-06: Admin-only reviewer display name directory (least privilege)
-- ---------------------------------------------------------------------------
-- Returns strictly (id, display_name) for authenticated admins; keeps admin_profiles RLS narrow
-- and never exposes organization, timestamps, email, or credentials across accounts.
CREATE OR REPLACE FUNCTION public.get_admin_display_names()
RETURNS TABLE (
  id uuid,
  display_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Akses ditolak. Hanya admin terdaftar yang dapat membaca daftar pemeriksa.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT ap.id, ap.display_name
  FROM public.admin_profiles ap
  ORDER BY ap.display_name ASC;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. A-01: Server-side admin KPI aggregation (bypasses PostgREST 1,000-row cap)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_admin_tree_stats()
RETURNS TABLE (
  total_trees bigint,
  verified_trees bigint,
  rejected_trees bigint,
  pending_trees bigint,
  unique_participants bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Akses ditolak. Hanya admin terdaftar yang dapat membaca statistik.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    count(*)::bigint,
    count(*) FILTER (WHERE t.status = 'verified'::public.tree_status)::bigint,
    count(*) FILTER (WHERE t.status = 'rejected'::public.tree_status)::bigint,
    count(*) FILTER (WHERE t.status = 'pending'::public.tree_status)::bigint,
    count(DISTINCT NULLIF(upper(btrim(t.nim)), ''))::bigint
  FROM public.trees t;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. A-01: Deterministic paginated public tree pins (backwards-compatible)
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_public_tree_pins();

CREATE OR REPLACE FUNCTION public.get_public_tree_pins(
  p_limit integer DEFAULT 1000,
  p_offset integer DEFAULT 0
)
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
  WHERE t.status = 'verified'::public.tree_status
  ORDER BY t.created_at DESC, t.id DESC
  LIMIT least(greatest(coalesce(p_limit, 1000), 1), 1000)
  OFFSET greatest(coalesce(p_offset, 0), 0);
$$;

-- ---------------------------------------------------------------------------
-- 6. Explicit RPC execute privileges
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.submit_tree(
  text, text, text, text, double precision, double precision, double precision,
  timestamptz, date, text, text, uuid, text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_tree(
  text, text, text, text, double precision, double precision, double precision,
  timestamptz, date, text, text, uuid, text
) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.admin_set_tree_status(
  uuid, public.tree_status, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_tree_status(
  uuid, public.tree_status, text
) TO authenticated;

REVOKE ALL ON FUNCTION public.get_admin_display_names() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_display_names() TO authenticated;

REVOKE ALL ON FUNCTION public.get_admin_tree_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_tree_stats() TO authenticated;

REVOKE ALL ON FUNCTION public.get_public_tree_pins(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_tree_pins(integer, integer) TO anon, authenticated;

COMMIT;
