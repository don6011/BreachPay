-- BreachPay: Breach Watch setup. Paste into the Supabase SQL Editor and run once.
-- Part 1 is the database change, part 2 loads the first 6 breaches as drafts.
-- Safe to run more than once.

-- ===== Part 1: database change =====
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

-- ===== Part 2: first breaches (drafts) =====
-- Breach Watch batch 2026-12-18: 6 officially reported breaches.
-- Each one links to an official notice (state attorney general filing or the
-- company's own notice). They load as drafts (published = false): review and
-- switch each on at /admin/breach-catalog. Safe to run more than once.

INSERT INTO public.breach_catalog (
  watch_key, name, company, breach_year, severity, exposed_fields, data_types, records_exposed, source_type, source_name, source_url, verified, active, published, status, disclosed_on, incident_start, incident_end, summary, notice_url, notice_source, lawsuit_summary, settlement_id, last_checked_at, notes_internal
) VALUES
  ('instructure-canvas-2026-05', 'Instructure (Canvas) data breach', 'Instructure (Canvas)', 2026, 'high', 'names, email addresses, student ID numbers, messages', ARRAY['names', 'email addresses', 'student ID numbers', 'messages']::text[], NULL, 'company', 'Breach Watch', 'https://www.instructure.com/incident_update', true, true, false, 'lawsuits_filed', '2026-05-01', '2026-04-29', '2026-05-07', 'Instructure, the company behind the Canvas learning platform, detected unauthorized activity on April 29, 2026 and found more on May 7, when attackers also changed pages some users saw after logging in. Schools around the world were affected. Instructure said user information such as names, email addresses, student ID numbers and messages was involved; the attackers claimed far larger numbers than the company has confirmed.', 'https://www.instructure.com/incident_update', 'company', 'Several federal class actions were filed in May 2026, most of them in federal court in Utah. No settlement has been reached.', NULL, now(), 'Checked against the official notice on 2026-12-18.'),
  ('dentaquest-2026-05', 'DentaQuest data breach', 'DentaQuest', 2026, 'high', 'names, addresses, Social Security numbers, member ID numbers, Medicaid or Medicare numbers, dental or vision health information', ARRAY['names', 'addresses', 'Social Security numbers', 'member ID numbers', 'Medicaid or Medicare numbers', 'dental or vision health information']::text[], 15000000, 'regulator', 'Breach Watch', 'https://oag.ca.gov/system/files/DentaQuest%20-%20Adult%20Notification%20Letter.pdf', true, true, false, 'lawsuits_filed', '2026-07-16', '2026-05-17', '2026-05-20', 'DentaQuest, which runs dental and vision benefits for health plans, found on May 20, 2026 that unauthorized people had accessed its network between May 17 and May 20. It reported about 15 million affected people to federal health regulators and began mailing notices on July 17, 2026, offering 24 months of identity monitoring. The exposed details vary by person.', 'https://oag.ca.gov/system/files/DentaQuest%20-%20Adult%20Notification%20Letter.pdf', 'state_ag', 'Proposed class actions have been filed in federal court in Massachusetts. No settlement has been reached.', NULL, now(), 'Checked against the official notice on 2026-12-18.'),
  ('carnival-2026-04', 'Carnival Corporation data breach', 'Carnival Corporation', 2026, 'high', 'names, addresses, email addresses, phone numbers, dates of birth, driver''s license and passport numbers', ARRAY['names', 'addresses', 'email addresses', 'phone numbers', 'dates of birth', 'driver''s license and passport numbers']::text[], 5995277, 'regulator', 'Breach Watch', 'https://www.maine.gov/agviewer/content/ag/985235c7-cb95-4be2-8792-a1252b4f8318/d6729ef2-7bb3-42d3-abdd-99a1dd8f2415.html', true, true, false, 'reported', '2026-05-27', '2026-04-10', NULL, 'Carnival Corporation, the cruise company, said an attacker tricked an employee and used that account to copy files from part of its IT system in April 2026. It began notifying about 6 million people on May 27, 2026 and is offering two years of free credit monitoring.', 'https://www.maine.gov/agviewer/content/ag/985235c7-cb95-4be2-8792-a1252b4f8318/d6729ef2-7bb3-42d3-abdd-99a1dd8f2415.html', 'state_ag', NULL, NULL, now(), 'Checked against the official notice on 2026-12-18.'),
  ('live-nation-2026', 'Live Nation data breach', 'Live Nation', 2026, 'high', 'Social Security numbers, government ID numbers, health records', ARRAY['Social Security numbers', 'government ID numbers', 'health records']::text[], NULL, 'regulator', 'Breach Watch', 'https://ago.vermont.gov/categories/security-breach-notices', true, true, false, 'lawsuits_filed', '2026-10-01', NULL, NULL, 'Live Nation Entertainment reported a data breach to the Vermont Attorney General on October 1, 2026, listing Social Security numbers, government ID numbers and health records among the information involved. This is separate from the 2024 Ticketmaster customer breach. Live Nation has not published a total number of people affected.', 'https://ago.vermont.gov/categories/security-breach-notices', 'state_ag', 'At least three proposed class actions were filed in federal court in Los Angeles in October 2026. No settlement has been reached.', NULL, now(), 'Checked against the official notice on 2026-12-18.'),
  ('conduent-2024-10', 'Conduent data breach', 'Conduent', 2024, 'high', 'names, Social Security numbers, health insurance information, medical information', ARRAY['names', 'Social Security numbers', 'health insurance information', 'medical information']::text[], NULL, 'regulator', 'Breach Watch', 'https://www.maine.gov/agviewer/content/ag/985235c7-cb95-4be2-8792-a1252b4f8318/389e9d0d-8e23-497d-aaab-1c4c8a80707f.html', true, true, false, 'settlement_pending', '2025-10-24', '2024-10-21', '2025-01-13', 'Conduent, which processes paperwork for state agencies and health insurers, found in January 2025 that attackers had been in its network since October 2024. Notices went out on behalf of many insurers and state programs from late 2025, and the total affected is one of the largest health data breaches on record.', 'https://www.maine.gov/agviewer/content/ag/985235c7-cb95-4be2-8792-a1252b4f8318/389e9d0d-8e23-497d-aaab-1c4c8a80707f.html', 'state_ag', 'Conduent has agreed to a proposed $80 million class settlement, which is waiting for approval from the federal court in New Jersey. There is no claim process yet.', NULL, now(), 'Checked against the official notice on 2026-12-18.'),
  ('columbia-university-2025-05', 'Columbia University data breach', 'Columbia University', 2025, 'high', 'names, Social Security numbers, dates of birth, contact details, academic history, financial aid information, insurance information', ARRAY['names', 'Social Security numbers', 'dates of birth', 'contact details', 'academic history', 'financial aid information', 'insurance information']::text[], NULL, 'company', 'Breach Watch', 'https://www.cuit.columbia.edu/node/2035', true, true, false, CASE WHEN (SELECT id FROM public.settlements WHERE canonical_key = 'columbiauniversity:columbiauniversitydatabreachsettlement:20270121') IS NULL THEN 'settlement_pending' ELSE 'settlement_open' END, '2025-08-07', '2025-05-16', NULL, 'An unauthorized party got into Columbia University''s network in May 2025, took files and later disrupted its systems in June. Columbia began notifying students, applicants, employees and some family members in August 2025, added more people over the following months, and offered two years of credit monitoring.', 'https://www.cuit.columbia.edu/node/2035', 'company', 'Columbia agreed to settle the class action over this breach. The settlement is open for claims.', (SELECT id FROM public.settlements WHERE canonical_key = 'columbiauniversity:columbiauniversitydatabreachsettlement:20270121'), now(), 'Checked against the official notice on 2026-12-18.')
ON CONFLICT (watch_key) DO NOTHING;

SELECT company, status, disclosed_on, published FROM public.breach_catalog
WHERE watch_key IS NOT NULL ORDER BY disclosed_on DESC;
