-- TREE TRACKER - Wave 3C least-privilege grants for submit-tree Edge Function (service_role)
-- Root cause found during live Staging E2E verification:
--   1. REVOKE ALL ON TABLE public.trees FROM PUBLIC, anon, authenticated left service_role without
--      SELECT on the two non-PII columns queried by submit-tree (idempotency lookup and concurrent
--      duplicate race cleanup).
--   2. submit_tree (13 args) granted EXECUTE only to anon and authenticated, leaving service_role
--      without EXECUTE permission.
--
-- Scope:
--   - Grants SELECT ONLY on (client_request_id, photo_storage_path) of public.trees to service_role.
--   - Grants EXECUTE on public.submit_tree (13 args) to service_role.
--   - Does NOT modify anon/authenticated privileges, RLS policies, Storage policies, or table data.

BEGIN;

GRANT SELECT (client_request_id, photo_storage_path)
  ON TABLE public.trees TO service_role;

GRANT EXECUTE ON FUNCTION public.submit_tree(
  text,
  text,
  text,
  text,
  double precision,
  double precision,
  double precision,
  timestamptz,
  date,
  text,
  text,
  uuid,
  text
) TO service_role;

COMMIT;
