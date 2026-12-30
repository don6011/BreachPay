import { abs, breadcrumbs, clip, companyMeta, type Faq, faqSchema, fitTitle, type PageMeta } from "@/lib/settlements/content";
import { DIRECTORY_PATH, companyPath, deadlineState, displayName, formatDate, isOpen } from "@/lib/settlements/format";
import type { PublicSettlement } from "@/lib/settlements/types";
import {
  BREACHES_PATH,
  breachWhen,
  dataTypesLabel,
  formatCount,
  NOTICE_SOURCE_LABELS,
  sortBreaches,
  STATUS_INFO,
} from "./format";
import type { PublicBreach } from "./types";

/**
 * Questions people search after a breach, answered only from what is on
 * record. Where we don't know something, the answer says so.
 */
export function breachFaqs(company: string, breaches: PublicBreach[], settlements: PublicSettlement[], now: Date = new Date()): Faq[] {
  const latest = sortBreaches(breaches)[0];
  if (!latest) return [];
  const open = settlements.filter((s) => isOpen(s, now));
  const faqs: Faq[] = [];

  let settlementAnswer: string;
  if (open.length > 0) {
    const s = open[0];
    const st = deadlineState(s, now);
    settlementAnswer = `Yes. ${displayName(s)} is open for claims${st.kind === "open" ? ` until ${st.date}` : ""}. Filing is free and done on the official settlement website.`;
  } else if (latest.status === "settlement_pending") {
    settlementAnswer = `A settlement has been proposed but is not open for claims yet. We'll list it as soon as a claim process opens, and you can ask us to email you when it does.`;
  } else if (latest.status === "lawsuits_filed") {
    settlementAnswer = `Not yet. Class action lawsuits have been filed over the ${company} breach, but no settlement has been reached. Settlements typically take one to three years.`;
  } else if (latest.status === "settlement_closed") {
    settlementAnswer = `There was a settlement, but its claim period has ended, so new claims are no longer accepted. Check the details above for any free services that are still available, and see the open settlements list for ones you can still file.`;
  } else {
    settlementAnswer = `Not that we know of. The breach has been officially reported, but we are not aware of a settlement. Lawsuits often follow large breaches; you can ask us to email you if a settlement opens.`;
  }
  faqs.push({ q: `Is there a ${company} data breach settlement?`, a: settlementAnswer });

  const what = dataTypesLabel(latest.data_types);
  if (what) faqs.push({ q: `What information was exposed in the ${company} data breach?`, a: `According to official records, the exposed information included ${what}.` });

  const count = formatCount(latest.records_exposed);
  if (count) faqs.push({ q: `How many people were affected by the ${company} data breach?`, a: `Official records put the number of people affected at about ${count}.` });

  faqs.push({
    q: `How do I know if I was affected?`,
    a: `Companies generally must notify affected people by mail or email. If you received a notice from ${company}, keep it. The official notice${
      latest.notice_source ? ` (from ${NOTICE_SOURCE_LABELS[latest.notice_source]})` : ""
    } describes who was affected.`,
  });

  faqs.push({
    q: `Do I need to join a lawsuit to get paid?`,
    a: `No. In a class action, people who qualify are included automatically. If a settlement is approved, you file a claim, which is free, on the official settlement website before the deadline.`,
  });
  return faqs;
}

/** Meta for /breach/:company, covering breaches with or without settlements. */
export function companyPageMeta(
  company: string,
  settlements: PublicSettlement[],
  breaches: PublicBreach[],
  now: Date = new Date(),
): PageMeta {
  const base = companyMeta(company, settlements, now);
  if (breaches.length === 0) return base;

  const latest = sortBreaches(breaches)[0];
  const open = settlements.filter((s) => isOpen(s, now));
  const when = breachWhen(latest);
  const count = formatCount(latest.records_exposed);
  const status = open.length > 0 ? "A settlement is open for claims" : STATUS_INFO[latest.status].label;

  const description = clip(
    `${company} reported a data breach${when ? ` in ${when}` : ""}${count ? ` affecting about ${count} people` : ""}. ${status}. ${
      open.length > 0 ? "See who can file and the deadline." : "Get an email if a settlement opens."
    }`,
    160,
  );
  const title =
    open.length > 0
      ? base.title
      : fitTitle(`${company} Data Breach`, latest.status === "lawsuits_filed" ? "Lawsuit and Settlement Status" : "Settlement Status");
  const faqs = breachFaqs(company, breaches, settlements, now);
  const path = companyPath(company);

  return {
    title,
    description,
    canonical: abs(path),
    noindex: false,
    jsonLd: [
      breadcrumbs([
        ["Home", "/"],
        ["Data breaches", BREACHES_PATH],
        [company, path],
      ]),
      ...(faqs.length > 0 ? [faqSchema(faqs)] : []),
    ],
  };
}

export function breachesHubMeta(breaches: PublicBreach[]): PageMeta {
  const newest = sortBreaches(breaches)[0];
  const since = newest ? formatDate(newest.disclosed_on) : null;
  return {
    title: fitTitle("Recent Data Breaches", "Lawsuit and Settlement Status"),
    description: clip(
      `${breaches.length > 0 ? `${breaches.length} officially reported data breaches` : "Officially reported data breaches"}, with what was exposed, who was affected and whether a settlement is open.${
        since ? ` Updated ${since}.` : ""
      }`,
      160,
    ),
    canonical: abs(BREACHES_PATH),
    jsonLd: [
      breadcrumbs([
        ["Home", "/"],
        ["Data breaches", BREACHES_PATH],
      ]),
    ],
  };
}

export { DIRECTORY_PATH };
