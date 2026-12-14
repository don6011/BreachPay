-- Database functions: only the people who need each one can call it.
--
-- Supabase's security advisor found about 30 SECURITY DEFINER functions that
-- anyone on the internet (and any signed-in user) could call through the API.
-- Most check the caller themselves, but several did not: the job runners
-- (proc_*), scan queueing, archiving, scraped-item processing and API-key
-- lookups. Scheduled jobs and backend functions are unaffected: pg_cron runs
-- as the database owner and backend functions use the service role.

-- 1. Internal-only: background jobs, triggers and helpers. Nobody calls these
--    through the API.
DO $$
DECLARE
  fn regprocedure;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'auto_archive_expired_settlements', 'auto_route_claim_to_queue', 'call_edge_function',
        'check_rate_limit', 'compute_fraud_score', 'enqueue_due_scan_jobs', 'handle_new_user',
        'normalize_raw_ingest', 'on_claim_status_change', 'proc_archive_expired_settlements',
        'proc_claim_outbox', 'proc_cron_scan_jobs', 'proc_enqueue_due_jobs', 'proc_run_scheduled_jobs',
        'proc_run_scheduled_scans_catalog_demo', 'trg_fraud_check_on_submit',
        'trg_update_settlement_metrics', 'validate_api_key'
      )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
  END LOOP;
END $$;

-- 2. Signed-in only: account, partner and admin actions. Each one checks the
--    caller itself; this just stops anonymous calls.
DO $$
DECLARE
  fn regprocedure;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'get_partner_id_for_user', 'get_partner_ids_for_user',
        'rpc_admin_generate_partner_invoices', 'rpc_admin_mark_claim_paid', 'rpc_admin_mark_invoice_paid',
        'rpc_admin_verify_settlement', 'rpc_can_start_claim', 'rpc_partner_add_claim_note',
        'rpc_partner_add_note', 'rpc_partner_request_document', 'rpc_partner_update_assignment',
        'rpc_partner_update_claim_status', 'rpc_start_claim_guarded', 'rpc_submit_claim_guarded'
      )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', fn);
  END LOOP;
END $$;

-- is_admin() stays callable by everyone: row rules on many tables use it.

-- 3. Admins process scraped items through a checked wrapper.
CREATE OR REPLACE FUNCTION public.admin_normalize_raw_ingest(p_ingest_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN public.normalize_raw_ingest(p_ingest_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_normalize_raw_ingest(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_normalize_raw_ingest(uuid) TO authenticated, service_role;
