import { abs, breadcrumbs, clip, type Faq, faqSchema, fitTitle, type PageMeta } from "./content";
import { DIRECTORY_PATH, daysUntil, displayName, effectiveDeadline, formatMoney, isOpen, settlementPath, sortByDeadline } from "./format";
import type { PublicSettlement } from "./types";

/**
 * Lists built from settlement data for searches people actually make
 * ("settlements with no proof required", "closing soon"). Every rule uses
 * fields we verified on the official site, so a page never claims more than
 * the data shows.
 */
export interface Collection {
  slug: string;
  h1: string;
  title: [string, string];
  intro: string;
  empty: string;
  /** Short label for links between collections. */
  label: string;
  pick: (list: PublicSettlement[], now: Date) => PublicSettlement[];
  faqs: (picked: PublicSettlement[]) => Faq[];
}

/** Fewer listings than this and the page is kept out of search results as thin. */
export const MIN_INDEXABLE = 2;

export const COLLECTIONS: Collection[] = [
  {
    slug: "no-proof-required",
    label: "No proof required",
    h1: "Data breach settlements with no proof required",
    title: ["Data Breach Settlements With No Proof Required", "Open Now"],
    intro:
      "Each of these settlements offers a cash payment you can claim without receipts or other documents. You still need to be a class member, usually shown by the notice you were sent, and you file on the official settlement site. Cash amounts are often reduced if many people file.",
    empty: "None of the open settlements we list has a no-documentation cash option right now.",
    pick: (list, now) =>
      sortByDeadline(list.filter((s) => isOpen(s, now) && (s.payout_min ?? 0) > 0), now),
    faqs: (picked) => [
      {
        q: "Can I really get paid without proof?",
        a: "Yes, if the settlement offers a no-documentation option and you are a class member. Those payments are usually a flat amount or a share of a fund, and they are often reduced when many people file. If you have receipts for losses, the documented option can pay much more.",
      },
      {
        q: "How do I know if I'm a class member?",
        a: "Most class members were sent a notice by mail or email, often with a claim ID. Each listing explains who qualifies; the official settlement site has the final word.",
      },
      ...(picked.length
        ? [{ q: "Which one closes first?", a: `${displayName(picked[0])} is the next to close among these settlements.` }]
        : []),
    ],
  },
  {
    slug: "closing-soon",
    label: "Closing soon",
    h1: "Data breach settlements closing soon",
    title: ["Data Breach Settlements Closing Soon", "Deadlines in 30 Days"],
    intro:
      "These settlements stop taking claims within the next 30 days. Late claims are almost never accepted, so if one applies to you, file now on the official settlement site. It usually takes a few minutes.",
    empty: "No listed settlement closes in the next 30 days.",
    pick: (list, now) =>
      sortByDeadline(
        list.filter((s) => {
          const d = daysUntil(effectiveDeadline(s), now);
          return isOpen(s, now) && d !== null && d <= 30;
        }),
        now,
      ),
    faqs: () => [
      {
        q: "What happens if I miss the deadline?",
        a: "Claims sent after the deadline are generally rejected, and you are still bound by the settlement, so you can't sue separately. Ask for a reminder on any settlement page so you don't miss the next one.",
      },
    ],
  },
  {
    slug: "highest-payouts",
    label: "Highest payouts",
    h1: "Highest-paying data breach settlements open now",
    title: ["Highest-Paying Data Breach Settlements", "Open Now"],
    intro:
      "Open settlements ranked by the most a single person can claim, which is almost always for documented out-of-pocket losses such as fraud charges or time spent fixing identity theft. Most people receive the smaller no-documentation amount instead.",
    empty: "No open settlement lists a maximum payout right now.",
    pick: (list, now) =>
      list
        .filter((s) => isOpen(s, now) && (s.payout_max ?? 0) > 0)
        .sort((a, b) => (b.payout_max ?? 0) - (a.payout_max ?? 0))
        .slice(0, 25),
    faqs: (picked) => [
      {
        q: "Will I get the maximum amount?",
        a: "Only if you have documents showing losses up to that amount. The maximum is a cap on documented losses, not a typical payment.",
      },
      ...(picked.length
        ? [
            {
              q: "Which open settlement pays the most?",
              a: `${displayName(picked[0])} allows claims of up to ${formatMoney(picked[0].payout_max ?? 0)} for documented losses.`,
            },
          ]
        : []),
    ],
  },
];

export function collectionPath(c: Pick<Collection, "slug">): string {
  return `${DIRECTORY_PATH}/${c.slug}`;
}

export function findCollection(slug: string | undefined): Collection | undefined {
  return COLLECTIONS.find((c) => c.slug === slug);
}

export function collectionMeta(c: Collection, picked: PublicSettlement[]): PageMeta {
  const path = collectionPath(c);
  const faqs = c.faqs(picked);
  return {
    title: fitTitle(...c.title),
    description: clip(
      picked.length > 0
        ? `${picked.length} open data breach settlement${picked.length === 1 ? "" : "s"}: ${c.intro}`
        : c.intro,
      160,
    ),
    canonical: abs(path),
    noindex: picked.length < MIN_INDEXABLE,
    jsonLd: [
      breadcrumbs([
        ["Home", "/"],
        ["Data breach settlements", DIRECTORY_PATH],
        [c.label, path],
      ]),
      {
        "@type": "ItemList",
        name: c.h1,
        numberOfItems: picked.length,
        itemListElement: picked.slice(0, 50).map((s, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: displayName(s),
          url: abs(settlementPath(s)),
        })),
      },
      ...(faqs.length ? [faqSchema(faqs)] : []),
    ],
  };
}
