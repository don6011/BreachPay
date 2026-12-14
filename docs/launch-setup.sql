-- BreachPay launch setup: paste this whole file into the Supabase SQL editor
-- for the BreachPay project and click Run. It is safe to run more than once.
--
-- It does three things:
--   A. Applies the three new database changes from pull request #1.
--   B. Creates the shared cron secret (if it doesn't exist yet).
--   C. Replaces the scheduled jobs: removes the demo scan jobs and sets up the
--      notification, discovery, reminder and weekly-email jobs.
--
-- After running it, copy the value printed at the very end: that's the cron
-- secret, which also goes into the CRON_SECRET function secret.

-- ============================================================================
-- A1. Lock settlements to published rows and public columns
--     (from supabase/migrations/20261117160000_lock_settlements_public_access.sql)
-- ============================================================================

-- Settlements: public visitors see only published listings and only public columns.
--
-- Before this migration a policy let anon and authenticated users select every
-- row and every column, so internal notes, credibility scores and unreviewed,
-- rejected, demo and test listings were readable through the public API.
--
-- After it:
--   * Rows: non-admins see only published listings (verified, not demo/test,
--     not rejected or awaiting review). Admins keep full access through the
--     existing settlements_select_admin_full policy.
--   * Columns: anon and authenticated can no longer select notes_internal,
--     verification_notes, credibility_score, created_by or source_id. Admins
--     read those through public.admin_settlement_internal().
--   * Backend functions use the service role and are unaffected.

-- 1. Rows -------------------------------------------------------------------
DROP POLICY IF EXISTS "settlements_select_safe_view" ON public.settlements;
DROP POLICY IF EXISTS "settlements_select_published" ON public.settlements;
CREATE POLICY "settlements_select_published" ON public.settlements
  FOR SELECT TO anon, authenticated
  USING (
    verified = true
    AND coalesce(is_demo, false) = false
    AND coalesce(is_test, false) = false
    AND status NOT IN ('rejected', 'pending_review', 'pending')
  );

-- 2. Columns ----------------------------------------------------------------
REVOKE SELECT ON public.settlements FROM anon, authenticated;
GRANT SELECT (
  id, name, company, status, breach_year, payout_min, payout_max,
  deadline, url, description, tags, created_at, updated_at,
  verified, verification_level, jurisdiction, case_number,
  administrator_name, official_source_url, claims_filing_url,
  claim_deadline, source_type, source_name, source_url,
  last_verified_at, category, final_approval_date,
  eligibility_summary, claim_url, canonical_key,
  verification_status, media_references, verification_sources,
  submission_mode, is_test, is_demo, discovered_at,
  last_checked_at, lifecycle_status, closed_at, eligibility_rules
) ON public.settlements TO anon, authenticated;

-- 3. The old "safe" view ran with its owner's rights, so it ignored row rules
-- and exposed unpublished listings. Nothing in the app reads it.
REVOKE SELECT ON public.v_settlements_safe FROM anon, authenticated;

-- 4. Admin-only access to internal columns -------------------------------------
CREATE OR REPLACE FUNCTION public.admin_settlement_internal(p_ids uuid[])
RETURNS TABLE (id uuid, internal jsonb)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT s.id,
         jsonb_build_object(
           'notes_internal', s.notes_internal,
           'verification_notes', s.verification_notes,
           'credibility_score', s.credibility_score,
           'created_by', s.created_by,
           'source_id', s.source_id
         )
  FROM public.settlements s
  WHERE s.id = ANY (p_ids);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_settlement_internal(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_settlement_internal(uuid[]) TO authenticated;

-- 5. The scraper's source list is only used by the admin console.
DROP POLICY IF EXISTS "ss_read_auth" ON public.settlement_sources;
DROP POLICY IF EXISTS "ss_read_admin" ON public.settlement_sources;
CREATE POLICY "ss_read_admin" ON public.settlement_sources
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

-- ============================================================================
-- A2. Email reminders and weekly digest table
--     (from supabase/migrations/20261117170000_email_subscriptions.sql)
-- ============================================================================

-- Email reminders and a weekly digest for people without an account.
--
-- Every address is confirmed by email before anything else is sent to it
-- (double opt-in). Each email carries a one-click unsubscribe link.
-- Only backend functions (service role) touch this table: row level security
-- is on and there are deliberately no policies for anon or authenticated.

CREATE TABLE IF NOT EXISTS public.email_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (email = lower(email) AND length(email) <= 254),
  kind text NOT NULL CHECK (kind IN ('deadline', 'weekly')),
  -- Set for deadline reminders, empty for the weekly digest.
  settlement_id uuid REFERENCES public.settlements(id) ON DELETE CASCADE,
  -- SHA-256 of the confirmation token; the token itself is only in the email.
  confirm_token_hash text,
  confirm_sent_at timestamptz,
  confirmed_at timestamptz,
  -- Random token in every email's unsubscribe link. It can only unsubscribe.
  unsubscribe_token text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(24), 'hex'),
  unsubscribed_at timestamptz,
  -- Deadline reminders already sent, as days-before (e.g. {7,1}).
  reminders_sent integer[] NOT NULL DEFAULT '{}',
  last_sent_at timestamptz,
  -- Hashed requester address, used only to limit sign-up abuse.
  requester_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT email_subscriptions_settlement_matches_kind CHECK (
    (kind = 'deadline' AND settlement_id IS NOT NULL) OR (kind = 'weekly' AND settlement_id IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS email_subscriptions_unique
  ON public.email_subscriptions (email, kind, coalesce(settlement_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX IF NOT EXISTS email_subscriptions_confirm_token
  ON public.email_subscriptions (confirm_token_hash) WHERE confirm_token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS email_subscriptions_active
  ON public.email_subscriptions (kind) WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL;
CREATE INDEX IF NOT EXISTS email_subscriptions_requester
  ON public.email_subscriptions (requester_hash, created_at);

ALTER TABLE public.email_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_subscriptions FROM anon, authenticated;

-- Admins can see subscriber counts in the console.
DROP POLICY IF EXISTS "email_subscriptions_admin_read" ON public.email_subscriptions;
CREATE POLICY "email_subscriptions_admin_read" ON public.email_subscriptions
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
GRANT SELECT ON public.email_subscriptions TO authenticated;

-- ============================================================================
-- A3. Restrict who can call database functions
--     (from supabase/migrations/20261214180000_restrict_function_execute.sql)
-- ============================================================================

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

-- ============================================================================
-- B. Cron secret, stored in Vault
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'cron_secret') THEN
    PERFORM vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret');
  END IF;
END $$;

-- ============================================================================
-- C. Scheduled jobs
-- ============================================================================

-- Remove the demo scan jobs, the old scan pipeline and every job that calls a
-- backend function (they are recreated below with the cron secret).
DO $$
DECLARE
  j record;
BEGIN
  FOR j IN
    SELECT jobid, jobname FROM cron.job
    WHERE jobname IN (
            'catalog_scheduled_scans_hourly', 'demo_scheduled_scans_hourly',
            'enqueue_due_jobs_5m', 'run_scheduled_jobs_5m',
            'dispatch_notifications_2m', 'daily-settlement-discovery',
            'subscription-deadline-reminders', 'subscription-weekly-digest'
          )
       OR command ILIKE '%catalog_demo%'
       OR command ILIKE '%proc_run_scheduled_jobs%'
       OR command ILIKE '%proc_enqueue_due_jobs%'
       OR command ILIKE '%call_edge_function%'
       OR command ILIKE '%/functions/v1/%'
  LOOP
    PERFORM cron.unschedule(j.jobid);
    RAISE NOTICE 'Removed scheduled job: %', j.jobname;
  END LOOP;
END $$;

-- Each job reads the secret from Vault when it runs, so the value never
-- appears in the job list.
SELECT cron.schedule('dispatch_notifications_2m', '*/2 * * * *', $job$
  SELECT net.http_post(
    url := 'https://zmjikithlaxeldvsmklz.supabase.co/functions/v1/dispatch-notifications',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')),
    body := '{}'::jsonb);
$job$);

SELECT cron.schedule('daily-settlement-discovery', '0 3 * * *', $job$
  SELECT net.http_post(
    url := 'https://zmjikithlaxeldvsmklz.supabase.co/functions/v1/run-settlement-discovery',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000);
$job$);

SELECT cron.schedule('subscription-deadline-reminders', '0 15 * * *', $job$
  SELECT net.http_post(
    url := 'https://zmjikithlaxeldvsmklz.supabase.co/functions/v1/send-subscription-emails',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
$job$);

SELECT cron.schedule('subscription-weekly-digest', '0 14 * * 1', $job$
  SELECT net.http_post(
    url := 'https://zmjikithlaxeldvsmklz.supabase.co/functions/v1/send-subscription-emails?mode=weekly',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
$job$);

-- The nightly archive of expired settlements is plain SQL and is kept as is.

-- ============================================================================
-- Results: the scheduled jobs now in place, then the cron secret to copy.
-- ============================================================================
SELECT jobname, schedule, active FROM cron.job ORDER BY jobname;

SELECT decrypted_secret AS cron_secret_copy_this_into_CRON_SECRET
FROM vault.decrypted_secrets WHERE name = 'cron_secret';
