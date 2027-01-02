-- Breach Watch batch 2027-01-02: 1 officially reported breach.
-- It links to the company's own official notice. It loads as a draft
-- (published = false): review and switch it on at /admin/breach-catalog.
-- Safe to run more than once.

INSERT INTO public.breach_catalog (
  watch_key, name, company, breach_year, severity, exposed_fields, data_types, records_exposed, source_type, source_name, source_url, verified, active, published, status, disclosed_on, incident_start, incident_end, summary, notice_url, notice_source, lawsuit_summary, settlement_id, last_checked_at, notes_internal
) VALUES
  ('zapier-2026-03', 'Zapier data breach', 'Zapier', 2026, 'high', 'names, email addresses, hashed passwords, support ticket content, Zap configuration data, credentials typed directly into Zap steps', ARRAY['names', 'email addresses', 'hashed passwords', 'support ticket content', 'Zap configuration data', 'credentials typed directly into Zap steps']::text[], NULL, 'company', 'Breach Watch', 'https://help.zapier.com/hc/en-us/articles/51564498263181-Security-Bulletin-December-31-2026-Unauthorized-access-to-internal-analytics-tool', true, true, false, 'reported', '2026-12-31', '2026-03-30', '2026-07-27', 'Zapier, the workflow automation service, said an outsider used a Zapier employee''s account to query customer data in an internal analytics tool between March 30 and July 27, 2026. It found the activity on December 28 and disclosed it on December 31, 2026. Customer names, email addresses, hashed passwords, some support ticket content and Zap settings were involved, and Zapier says any passwords or API keys typed directly into Zap steps should be treated as exposed and changed. It has not said how many customers were affected.', 'https://help.zapier.com/hc/en-us/articles/51564498263181-Security-Bulletin-December-31-2026-Unauthorized-access-to-internal-analytics-tool', 'company', NULL, NULL, now(), 'Checked against the official security bulletin on 2027-01-02 (published 2026-12-31, updated 2027-01-01). Discovered 2026-12-28; confirmed customer data access 2026-12-30. No customer count given. Zapier says no evidence that App Connections credentials, Zap run data or customer account logins were affected; it is contacting organizations with flagged credentials directly.')
ON CONFLICT (watch_key) DO NOTHING;

SELECT company, status, disclosed_on, published FROM public.breach_catalog
WHERE watch_key IS NOT NULL ORDER BY disclosed_on DESC;
