# BreachPay

A free, independent directory of data breach class action settlements, with claim deadlines, breach pages and email alerts.

Live site: https://breachpay.app

## Stack

- React 18, Vite, TypeScript, Tailwind and shadcn/ui
- Supabase (database, auth, edge functions, scheduled jobs)
- Cloudflare Pages, deployed by GitHub Actions (`.github/workflows/deploy.yml`)
- Public pages are pre-rendered at build time, with sitemap.xml, robots.txt and llms.txt

## Run locally

```sh
npm ci
npm run dev
```

Tests: `npx vitest run`

## More

- Launch and trust rules: `docs/TRUST_AND_LAUNCH.md`
- Settlement and breach batches: `docs/`
- Partner offers (hidden until a tracking link is set): `src/config/offers.ts`
