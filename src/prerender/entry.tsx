/**
 * Build-time rendering of the public pages. Compiled and run by the pre-render
 * step (vite-plugin-prerender.ts); never shipped to the browser.
 */
import { renderToString } from "react-dom/server";
import { Route, Routes, StaticRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Landing from "@/pages/Landing";
import Directory from "@/pages/Directory";
import SettlementPublic from "@/pages/SettlementPublic";
import BreachCompany from "@/pages/BreachCompany";
import Breaches from "@/pages/Breaches";
import SettlementCollection from "@/pages/SettlementCollection";
import { COLLECTIONS, collectionMeta, collectionPath } from "@/lib/settlements/collections";
import { breachesHubMeta, companyPageMeta } from "@/lib/breaches/content";
import { BREACHES_PATH, breachesForCompany, sortBreaches } from "@/lib/breaches/format";
import { cleanBreaches, PUBLIC_BREACH_COLUMNS, type PublicBreach } from "@/lib/breaches/types";
import Pricing, { PRICING_META } from "@/pages/Pricing";
import Help, { HELP_META } from "@/pages/Help";
import TermsOfService, { TERMS_META } from "@/pages/TermsOfService";
import PrivacyPolicy, { PRIVACY_META } from "@/pages/PrivacyPolicy";
import Disclosure, { DISCLOSURE_META } from "@/pages/Disclosure";
import {
  type PageMeta,
  companyMeta,
  directoryMeta,
  homeMeta,
  jsonLdGraph,
  safeJson,
  settlementMeta,
} from "@/lib/settlements/content";
import { filterCompany, pickRelated, seedQueryClient } from "@/lib/settlements/data";
import {
  DIRECTORY_PATH,
  SITE_NAME,
  SITE_URL,
  companyPath,
  companySlug,
  isOpen,
  settlementPath,
  sortByDeadline,
} from "@/lib/settlements/format";
import {
  PUBLIC_SETTLEMENT_COLUMNS,
  type PrerenderPayload,
  type PublicSettlement,
  toSummary,
} from "@/lib/settlements/types";

export interface RenderedPage {
  path: string;
  html: string;
  meta: PageMeta;
  payload: PrerenderPayload;
  lastmod: string;
}

export { PUBLIC_BREACH_COLUMNS, PUBLIC_SETTLEMENT_COLUMNS, SITE_NAME, SITE_URL, jsonLdGraph, safeJson };

function render(path: string, payload: PrerenderPayload): string {
  const client = new QueryClient();
  seedQueryClient(client, payload);
  return renderToString(
    <QueryClientProvider client={client}>
      <StaticRouter location={path}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/help" element={<Help />} />
          <Route path="/terms" element={<TermsOfService />} />
          <Route path="/how-we-make-money" element={<Disclosure />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path={DIRECTORY_PATH} element={<Directory />} />
          <Route path="/settlement/:slug" element={<SettlementPublic />} />
          <Route path="/breach/:company" element={<BreachCompany />} />
          <Route path={BREACHES_PATH} element={<Breaches />} />
          <Route path="/data-breach-settlements/:collection" element={<SettlementCollection />} />
        </Routes>
      </StaticRouter>
    </QueryClientProvider>,
  );
}

/** Renders every public page for the given approved settlements and published breaches. */
export function renderSite(input: PublicSettlement[], generatedAt: string, breachInput: unknown[] = []): RenderedPage[] {
  const full = sortByDeadline(input);
  const list = full.map(toSummary);
  const breaches: PublicBreach[] = sortBreaches(cleanBreaches(breachInput));
  const open = list.filter((s) => isOpen(s));
  const day = generatedAt.slice(0, 10);
  const pages: RenderedPage[] = [];

  const add = (path: string, meta: PageMeta, payload: PrerenderPayload, lastmod = day) =>
    pages.push({ path, meta, payload, lastmod, html: render(path, payload) });

  add("/", homeMeta(), { generatedAt, settlements: list, breaches: breaches.slice(0, 3) });
  add(DIRECTORY_PATH, directoryMeta(open), { generatedAt, settlements: list });
  add("/pricing", PRICING_META, { generatedAt });
  add("/help", HELP_META, { generatedAt });
  add("/terms", TERMS_META, { generatedAt });
  add("/privacy", PRIVACY_META, { generatedAt });
  add("/how-we-make-money", DISCLOSURE_META, { generatedAt });
  if (breaches.length > 0) add(BREACHES_PATH, breachesHubMeta(breaches), { generatedAt, breaches });
  for (const c of COLLECTIONS) {
    add(collectionPath(c), collectionMeta(c, c.pick(full, new Date(generatedAt))), { generatedAt, settlements: list });
  }

  for (const settlement of full) {
    const linked = breaches.filter((b) => b.settlement_id === settlement.id);
    add(
      settlementPath(settlement),
      settlementMeta(settlement),
      { generatedAt, settlement, related: pickRelated(settlement, list), ...(linked.length ? { breaches: linked } : {}) },
      (settlement.last_verified_at || settlement.updated_at || generatedAt).slice(0, 10),
    );
  }

  // One page per company that has a settlement or a published breach.
  const companies = new Map<string, string>();
  for (const b of breaches) if (!companies.has(companySlug(b.company))) companies.set(companySlug(b.company), b.company);
  for (const s of list) if (!companies.has(companySlug(s.company))) companies.set(companySlug(s.company), s.company);
  for (const [slug, company] of companies) {
    if (!slug) continue;
    const companyBreaches = breachesForCompany(breaches, slug);
    const linkedIds = new Set(companyBreaches.map((b) => b.settlement_id).filter(Boolean));
    const settlements = list.filter((s) => companySlug(s.company) === slug || linkedIds.has(s.id));
    const latest = companyBreaches[0];
    add(
      companyPath(company),
      companyBreaches.length > 0 ? companyPageMeta(company, settlements, companyBreaches) : companyMeta(company, settlements),
      // The page reads the full lists (it joins breaches to their settlements), so embed both.
      { generatedAt, settlements: list, breaches, company: { slug, settlements: filterCompany(list, slug) } },
      (latest?.last_checked_at || latest?.updated_at || generatedAt).slice(0, 10),
    );
  }

  return pages;
}
