# BreachPay: what changed and what to do before launch

BreachPay is now a free, independent directory of data breach settlements, plus
an optional free account for a breach check (Have I Been Pwned) and a personal
claim tracker. Everything that promised something the product can't deliver is
switched off rather than deleted, so it can come back when it's real.

## Before you deploy

1. **Cron secret.** Follow `docs/SECURITY_HARDENING.md`. Until then, notification
   emails and daily discovery get `401`.
2. **Set these environment variables** where the site is built:
   - `VITE_SITE_URL`: the real domain, e.g. `https://breachpay.com`. Canonical
     links, the sitemap and social cards use it. It defaults to
     `https://breachpay.com`, so set it if that isn't your domain.
   - `VITE_SUPPORT_EMAIL`: a monitored inbox. When set, it appears in the footer,
     Help and legal pages. When unset, no contact address is shown.
3. **Stop the demo scan job.** The hourly scheduled scan creates breach results
   from the internal catalog, not from a real lookup. The app now hides its
   output, but it should not run. In the SQL editor:
   ```sql
   select jobid, jobname, schedule from cron.job;   -- find the scheduled-scan job
   select cron.unschedule('<that job name>');
   ```
4. **Read the new Terms and Privacy pages** (`/terms`, `/privacy`) and adjust
   anything that doesn't match how you run the service. They are plain-language
   descriptions, not legal review.

## How the public pages work

- `vite build` now pre-renders the home page, the directory
  (`/data-breach-settlements`), every published settlement, every company page,
  and the Pricing, Help, Terms and Privacy pages to static HTML, and writes
  `sitemap.xml` and `robots.txt`.
- At build time it reads published settlements from Supabase with the public
  key: `verified = true`, not demo, not test, not rejected, not pending review.
  Only public columns reach the HTML.
- If Supabase can't be reached during the build, the build still succeeds and
  pages load their data in the browser. Set `PRERENDER_STRICT=1` to make that a
  failure instead, or `PRERENDER=0` to skip it.
- **Rebuild regularly** (daily is plenty) so new listings get their own static
  pages and enter the sitemap. Pages also refresh their data in the browser, so
  deadlines stay current between builds.
- Submit `https://<your domain>/sitemap.xml` in Google Search Console.

## Trust rules the code now follows

- Payouts are shown exactly as recorded; missing amounts say "not listed".
- Deadlines come from the record; missing ones say so. Expired or closed
  settlements are labeled closed.
- Claim links show their web address before you click. Links not confirmed as
  the official administrator site are flagged.
- Review badges describe how many editorial checks a listing passed. They no
  longer claim a court or administrator confirmed anything.
- A "match" is always described as possibly related, never as eligibility.
- Every page says BreachPay is not a law firm or administrator and filing is free.
- Emails no longer mention payouts, approvals or "estimated" amounts.

## What's switched off (`src/config/features.ts`)

| Switch | Why it's off |
| --- | --- |
| `payouts` | Administrators pay claimants directly; BreachPay never holds money. Wallet, payouts and bank-detail screens are hidden, and payout emails are skipped unless the `PAYOUTS_ENABLED=true` function secret is set. |
| `paidPlans` | No payment provider is connected. Pricing now says the service is free. |
| `partnerOffers` | No partner agreements or links exist. |
| `referralRewards` | There is no way to pay a reward. |
| `scheduledScans` | The scheduled job doesn't query a real breach source. |
| `documentUploads` | Claims are filed on the administrator's site; storing ID documents adds risk without helping. |
| `claimPackets` | The wizard collected personal details and marked claims "submitted" without filing anything. Users now file on the official site and click "I've filed this". |
| `aiSupport` | It told people questions were escalated to a team. `/support` now goes to `/help`. |

The `submit-claim-partner` function now refuses instead of faking a submission.

## Other fixes in this round

- Breach-to-settlement matching was very loose (any shared substring, any
  status). It now matches on company name or website, only against published
  settlements open for claims.
- A 10-minute cooldown between breach checks protects the HIBP quota.
- Account deletion now also removes uploaded files and the remaining user tables.
- The signed-in app works on phones (slide-out menu).
- New pages: Help, a real 404, and redirects from old `/settlements/:id`,
  `/check/:slug` and claim-wizard links.

## Email reminders and the weekly digest

- Settlement pages offer "Get a reminder before it closes" (emails 7 days and
  1 day before the deadline). The home page and directory offer one weekly email
  with new or updated settlements and deadlines in the next two weeks.
- No account needed. Every address confirms by email first (double opt-in),
  the confirm and unsubscribe pages wait for a click so mail scanners can't act
  for people, and every email has one-click unsubscribe headers.
- Abuse limits: 10 sign-ups per hour per network address, one confirmation
  email per address every 10 minutes, unconfirmed sign-ups deleted after 7 days.
- Needs `RESEND_API_KEY`, `RESEND_FROM_EMAIL` and `APP_BASE_URL` function
  secrets, plus the two cron jobs in `docs/SECURITY_HARDENING.md`.

## Hosting

The site runs on Cloudflare Pages and the backend on Supabase. Lovable is no
longer part of deploying. `.github/workflows/deploy.yml` does it:

- Every push to main: run tests, build (with pre-rendered pages and the
  sitemap), upload to Cloudflare Pages, and deploy the Supabase functions.
- Nightly at 09:17 UTC: rebuild and upload the site, so new listings get
  their own pages and enter the sitemap.
- Any time: the Actions tab, "Deploy", "Run workflow".

It needs repository secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`
and `SUPABASE_ACCESS_TOKEN`, and repository variables `VITE_SITE_URL` and
(optionally) `VITE_SUPPORT_EMAIL`. Security and caching headers are in
`public/_headers`.

## Breach Watch

Public pages for officially reported data breaches, before and after a
settlement exists: `/data-breaches` (hub) and `/breach/<company>` (one page
per company, breaches and settlements together, with an FAQ for search).

Setup (once): run `docs/breach-watch-setup.sql` in the Supabase SQL Editor.
It adds the database fields and loads the first breaches as drafts. Review
and publish them at `/admin/breach-catalog`.

Rules:
- A breach is published only with an official notice: the company's own
  statement, a state attorney general filing, the HHS breach portal or an SEC
  filing. Rumors, leak-site claims and press-only statements don't count. The
  database refuses to publish an entry without a notice link, source, date
  and summary.
- Report what the notice says. No payout estimates before a settlement.
- Counts are only shown when the notice or a regulator states them.

Alerts: visitors can ask for one email if a settlement opens. When an admin
links an open settlement and sets the status to "Settlement open", the daily
email run (`send-subscription-emails`) emails everyone waiting, once.

New breaches arrive weekly from the Sunday scheduled task as
`docs/breach-batches/<date>.sql` files, loaded as drafts.

## Monetization

### 1. Affiliate offers (built, waiting for links)

Offers live in `src/config/offers.ts`: Optery (data removal), Aura (identity
monitoring) and 1Password (password manager). Each one stays hidden until
its `url` is filled in, so nothing shows until a program approves BreachPay.

Where they appear: breach check results, every settlement page (after "How
to file") and the claim-filed screen. Each box is labeled "Paid links", links
use `rel="sponsored"`, and `/how-we-make-money` explains the arrangement and
lists active partners automatically.

To switch one on: get approved, paste the tracking link from the program
into `url`, push to main. To switch it off, clear `url`.

Where to apply (all accept content sites; approval needs a live site):
- Optery: optery.com/affiliate (PartnerStack). 30% for 12 months.
- 1Password: CJ Affiliate. $2 per sign-up plus 25% of the first payment.
- Aura: aura.com/affiliate-program.
- One CJ Affiliate account also covers DeleteMe and LifeLock if wanted later.

Rules: describe what the kind of service does, never ratings, prices or
coverage amounts we have not checked; offers never influence listings.

### 2. Later

- One labeled sponsor slot in the weekly email once it has subscribers.
- Display ads on settlement pages once traffic is meaningful, kept away
  from the claim button.
- Possibly: class action law firm leads (needs legal advice first) and
  selling the settlement data through the enterprise API.

Never charge for filing, sell "premium" filing help, or sell placement in
the settlement list.

## Still open

- **Partner intake consent.** Before turning on the partner APIs, change
  intake so it invites people instead of creating accounts for them.
- **Listing quality is the growth lever.** Traffic depends on having many
  accurate, current settlements with official claim links. Check that the
  discovery job's output is being reviewed and published.
