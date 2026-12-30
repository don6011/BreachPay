/**
 * Partner offers for privacy and identity-protection services.
 *
 * An offer appears on the site only when it has a `url`. Leave `url` empty
 * until the affiliate program has approved BreachPay and given you a tracking
 * link; paste that link in and redeploy to switch the offer on. Clear it to
 * switch the offer off again.
 *
 * Rules (see docs/TRUST_AND_LAUNCH.md):
 * - Every offer is labeled as a paid link, and /how-we-make-money explains it.
 * - Copy describes what the kind of service does. No ratings, prices, coverage
 *   amounts or claims we have not checked ourselves.
 * - Offers never change which settlements are listed or how they are ordered.
 */

export type OfferCategory = "data_removal" | "identity_protection" | "credit_monitoring" | "password_manager";

export type Offer = {
  id: string;
  category: OfferCategory;
  /** Company name shown on the button. */
  partner: string;
  title: string;
  why: string;
  cta: string;
  /** Affiliate tracking link. Empty means the offer is hidden. */
  url: string;
};

export const OFFERS: Offer[] = [
  {
    id: "optery",
    category: "data_removal",
    partner: "Optery",
    title: "Remove your details from data broker sites",
    why: "Data brokers sell profiles built from public records and leaked data. A removal service asks them to delete yours and checks again over time.",
    cta: "See Optery",
    url: "",
  },
  {
    id: "aura",
    category: "identity_protection",
    partner: "Aura",
    title: "Get alerts if your identity is misused",
    why: "Identity monitoring watches your credit, Social Security number and accounts for signs of fraud, which matters most after a breach that exposed them.",
    cta: "See Aura",
    url: "",
  },
  {
    id: "experian",
    category: "credit_monitoring",
    partner: "Experian",
    title: "Check your credit report for accounts you didn't open",
    why: "Fraud from a breach often shows up first as a new account or hard inquiry on your credit report. Experian has a free account that shows your Experian report and score.",
    cta: "See Experian",
    url: "",
  },
  {
    id: "1password",
    category: "password_manager",
    partner: "1Password",
    title: "Use a different password for every account",
    why: "When a breached password is reused, criminals try it on your other accounts. A password manager creates and remembers a unique one for each site.",
    cta: "See 1Password",
    url: "",
  },
];

/** Offers that have a link and can be shown. */
export function liveOffers(categories?: OfferCategory[]): Offer[] {
  return OFFERS.filter((o) => o.url.trim() !== "" && (!categories || categories.includes(o.category)));
}

export const DISCLOSURE_PATH = "/how-we-make-money";
