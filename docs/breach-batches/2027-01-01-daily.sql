-- Breach Watch batch 2027-01-01: 1 officially reported breach.
-- It links to the company's own official notice. It loads as a draft
-- (published = false): review and switch it on at /admin/breach-catalog.
-- Safe to run more than once.

INSERT INTO public.breach_catalog (
  watch_key, name, company, breach_year, severity, exposed_fields, data_types, records_exposed, source_type, source_name, source_url, verified, active, published, status, disclosed_on, incident_start, incident_end, summary, notice_url, notice_source, lawsuit_summary, settlement_id, last_checked_at, notes_internal
) VALUES
  ('plaud-2026-12', 'Plaud data breach', 'Plaud', 2026, 'high', 'voice recordings, transcriptions, AI summaries', ARRAY['voice recordings', 'transcriptions', 'AI summaries']::text[], NULL, 'company', 'Breach Watch', 'https://security.plaud.ai/notice', true, true, false, 'reported', '2026-12-31', NULL, NULL, 'Plaud, the maker of AI voice recorders such as the Plaud Note, said it spotted unauthorized activity in part of its cloud storage on December 15, 2026. On December 31 it confirmed that recordings, transcriptions and AI summaries from some customers'' personal and team workspaces had been accessed. Plaud says its devices were not affected, it has seen no misuse of the data so far, and it is emailing affected customers in stages with 90 days of free membership. It has not said how many customers were affected.', 'https://security.plaud.ai/notice', 'company', NULL, NULL, now(), 'Checked against the official notice on 2027-01-01 (last updated 2026-12-31). Discovery date 2026-12-15; access window not stated, so incident_start/end left NULL. No customer count given. Law enforcement notified.')
ON CONFLICT (watch_key) DO NOTHING;

SELECT company, status, disclosed_on, published FROM public.breach_catalog
WHERE watch_key IS NOT NULL ORDER BY disclosed_on DESC;
