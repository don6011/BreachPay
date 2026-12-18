-- Breach Watch: public pages for officially reported data breaches, before and
-- after a settlement exists, plus "email me if a settlement opens" alerts.
--
-- Safe to run more than once.
--
-- breach_catalog now holds two kinds of rows:
--   * Breach Watch entries, curated by an admin from an official notice
--     (company statement, state attorney general list, HHS breach portal, SEC
--     filing). Public only when published = true.
--   * Breaches found by the Have I Been Pwned check for signed-in users,
--     keyed by hibp_name. Never public.

-- 1. Fix the breach check's catalog writes ------------------------------------
-- hibp-scan saved rows with source_type 'hibp' and upserted on a key that had
-- no unique index, so every write failed and the catalog stayed empty.
ALTER TABLE public.breach_catalog DROP CONSTRAINT IF EXISTS breach_catalog_source_type_check;
ALTER TABLE public.breach_catalog ADD CONSTRAINT breach_catalog_source_type_check
  CHECK (source_type IN ('public', 'regulator', 'court', 'press', 'company', 'hibp'));
ALTER TABLE public.breach_catalog ADD COLUMN IF NOT EXISTS hibp_name text;
CREATE UNIQUE INDEX IF NOT EXISTS breach_catalog_hibp_name_key ON public.breach_catalog (hibp_name);

-- 2. Breach Watch fields -------------------------------------------------------
ALTER TABLE public.breach_catalog
  ADD COLUMN IF NOT EXISTS watch_key text,
  ADD COLUMN IF NOT EXISTS published boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'reported',
  ADD COLUMN IF NOT EXISTS disclosed_on date,
  ADD COLUMN IF NOT EXISTS incident_start date,
  ADD COLUMN IF NOT EXISTS incident_end date,
  ADD COLUMN IF NOT EXISTS summary text,
  ADD COLUMN IF NOT EXISTS notice_url text,
  ADD COLUMN IF NOT EXISTS notice_source text,
  ADD COLUMN IF NOT EXISTS lawsuit_summary text,
  ADD COLUMN IF NOT EXISTS settlement_id uuid REFERENCES public.settlements(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS notes_internal text;

ALTER TABLE public.breach_catalog DROP CONSTRAINT IF EXISTS breach_catalog_status_check;
ALTER TABLE public.breach_catalog ADD CONSTRAINT breach_catalog_status_check
  CHECK (status IN ('reported', 'lawsuits_filed', 'settlement_pending', 'settlement_open', 'settlement_closed'));

ALTER TABLE public.breach_catalog DROP CONSTRAINT IF EXISTS breach_catalog_notice_source_check;
ALTER TABLE public.breach_catalog ADD CONSTRAINT breach_catalog_notice_source_check
  CHECK (notice_source IS NULL OR notice_source IN ('company', 'state_ag', 'hhs', 'sec', 'regulator', 'court'));

-- A published entry must point to an official notice and say when it was disclosed.
ALTER TABLE public.breach_catalog DROP CONSTRAINT IF EXISTS breach_catalog_published_needs_notice;
ALTER TABLE public.breach_catalog ADD CONSTRAINT breach_catalog_published_needs_notice
  CHECK (NOT published OR (notice_url ~ '^https://' AND notice_source IS NOT NULL AND disclosed_on IS NOT NULL AND summary IS NOT NULL));

-- "Settlement open" only makes sense with a linked settlement.
ALTER TABLE public.breach_catalog DROP CONSTRAINT IF EXISTS breach_catalog_open_needs_settlement;
ALTER TABLE public.breach_catalog ADD CONSTRAINT breach_catalog_open_needs_settlement
  CHECK (status <> 'settlement_open' OR settlement_id IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS breach_catalog_watch_key_key ON public.breach_catalog (watch_key);
CREATE INDEX IF NOT EXISTS breach_catalog_published_idx ON public.breach_catalog (disclosed_on DESC) WHERE published;
CREATE INDEX IF NOT EXISTS breach_catalog_settlement_idx ON public.breach_catalog (settlement_id) WHERE settlement_id IS NOT NULL;

-- 3. Public read access ------------------------------------------------------
-- Visitors (anon) may read published entries, and only these columns.
-- Signed-in users keep their existing access (the breach check page uses it).
DROP POLICY IF EXISTS "breach_catalog_select_published" ON public.breach_catalog;
CREATE POLICY "breach_catalog_select_published" ON public.breach_catalog
  FOR SELECT TO anon, authenticated
  USING (published AND active);

REVOKE ALL ON public.breach_catalog FROM anon;
GRANT SELECT (
  id, name, company, breach_year, severity, data_types, records_exposed,
  status, published, active, disclosed_on, incident_start, incident_end,
  summary, notice_url, notice_source, lawsuit_summary, settlement_id,
  last_checked_at, created_at, updated_at
) ON public.breach_catalog TO anon;

-- 4. "Email me if a settlement opens" ---------------------------------------
ALTER TABLE public.email_subscriptions
  ADD COLUMN IF NOT EXISTS breach_id uuid REFERENCES public.breach_catalog(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS breach_notified_at timestamptz;

ALTER TABLE public.email_subscriptions DROP CONSTRAINT IF EXISTS email_subscriptions_kind_check;
ALTER TABLE public.email_subscriptions ADD CONSTRAINT email_subscriptions_kind_check
  CHECK (kind IN ('deadline', 'weekly', 'breach'));

ALTER TABLE public.email_subscriptions DROP CONSTRAINT IF EXISTS email_subscriptions_settlement_matches_kind;
ALTER TABLE public.email_subscriptions ADD CONSTRAINT email_subscriptions_settlement_matches_kind CHECK (
  (kind = 'deadline' AND settlement_id IS NOT NULL AND breach_id IS NULL)
  OR (kind = 'weekly' AND settlement_id IS NULL AND breach_id IS NULL)
  OR (kind = 'breach' AND breach_id IS NOT NULL AND settlement_id IS NULL)
);

DROP INDEX IF EXISTS public.email_subscriptions_unique;
CREATE UNIQUE INDEX email_subscriptions_unique ON public.email_subscriptions (
  email, kind,
  coalesce(settlement_id, '00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(breach_id, '00000000-0000-0000-0000-000000000000'::uuid)
);
CREATE INDEX IF NOT EXISTS email_subscriptions_breach_pending
  ON public.email_subscriptions (breach_id)
  WHERE kind = 'breach' AND confirmed_at IS NOT NULL AND unsubscribed_at IS NULL AND breach_notified_at IS NULL;

-- Admins see how many people are waiting on each breach (no addresses).
CREATE OR REPLACE FUNCTION public.admin_breach_alert_counts()
RETURNS TABLE (breach_id uuid, waiting bigint, notified bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'admin only' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT s.breach_id,
           count(*) FILTER (WHERE s.breach_notified_at IS NULL),
           count(*) FILTER (WHERE s.breach_notified_at IS NOT NULL)
    FROM public.email_subscriptions s
    WHERE s.kind = 'breach' AND s.confirmed_at IS NOT NULL AND s.unsubscribed_at IS NULL
    GROUP BY s.breach_id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_breach_alert_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_breach_alert_counts() TO authenticated;
