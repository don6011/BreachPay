-- BreachPay cleanup (2026-12-17)
-- 1. Hides the 10 old sample listings (Target, Equifax, Yahoo, ...) that came
--    with the original build. Their details were never checked against court
--    records, so they come off the public site and the sitemap.
--    They are not deleted: status becomes 'rejected', so you can restore one later.
-- 2. Shortens 5 listing names so their page addresses don't repeat the company.
-- Safe to run more than once.

BEGIN;

UPDATE public.settlements
SET status = 'rejected',
    verified = false,
    lifecycle_status = 'archived',
    notes_internal = concat_ws(' ', notes_internal, '[2026-12-17] Hidden: unverified sample listing from the original build.')
WHERE canonical_key NOT IN ('columbiauniversity:columbiauniversitydatabreachsettlement:20270121', 'johnsoncontrols:johnsoncontrolsdatabreachsettlement:20270201', 'vidaysaludhealthsystems:vidaysaludhealthsystemsdatabreachsettlement:20270118', 'friedfrank:friedfrankdatabreachsettlement:20270210', 'thecoffeebeantealeaf:coffeebeantealeafinternationalcoffeeteadatabreachsettlement:20270210', 'cnhi:cnhidatabreachsettlement:20270215', 'heritageholdings:heritageholdingsdatabreachsettlement:20270216', 'fatherjoesvillagessvdpmanagement:fatherjoesvillagesdatabreachsettlement:20270216', 'foodforthepoor:foodforthepoordatabreachsettlement:20270217', 'berrybrosgeneralcontractors:berrybrosgeneralcontractorsdatabreachsettlement:20270223', 'wearhowellwhsq:wearhowelldatabreachsettlement:20270224', 'daedongusa:daedongusadatabreachsettlement:20270301', 'insightpartners:insightpartnersinsightventuremanagementdatabreachsettlement:20270301', 'kronickmoskovitztiedemanngirard:kronickmoskovitztiedemanngirarddatabreachsettlement:20270308')
  AND status <> 'rejected'
  AND COALESCE(claim_deadline, deadline) < CURRENT_DATE;

UPDATE public.settlements SET company = 'The Coffee Bean & Tea Leaf', name = 'The Coffee Bean & Tea Leaf Data Breach Settlement' WHERE canonical_key = 'thecoffeebeantealeaf:coffeebeantealeafinternationalcoffeeteadatabreachsettlement:20270210';
UPDATE public.settlements SET company = 'Father Joe''s Villages', name = 'Father Joe''s Villages Data Breach Settlement' WHERE canonical_key = 'fatherjoesvillagessvdpmanagement:fatherjoesvillagesdatabreachsettlement:20270216';
UPDATE public.settlements SET company = 'Wear Howell', name = 'Wear Howell Data Breach Settlement' WHERE canonical_key = 'wearhowellwhsq:wearhowelldatabreachsettlement:20270224';
UPDATE public.settlements SET company = 'Insight Partners', name = 'Insight Partners Data Breach Settlement' WHERE canonical_key = 'insightpartners:insightpartnersinsightventuremanagementdatabreachsettlement:20270301';
UPDATE public.settlements SET company = 'Kronick, Moskovitz, Tiedemann & Girard', name = 'Kronick, Moskovitz, Tiedemann & Girard Data Breach Settlement' WHERE canonical_key = 'kronickmoskovitztiedemanngirard:kronickmoskovitztiedemanngirarddatabreachsettlement:20270308';

COMMIT;

-- What the public can now see (should be exactly 14, all open):
SELECT company, name, COALESCE(claim_deadline, deadline) AS deadline
FROM public.settlements
WHERE verified AND NOT is_demo AND NOT is_test
  AND status NOT IN ('rejected','pending_review','pending')
ORDER BY 3;
