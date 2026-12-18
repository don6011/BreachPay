import { companySlug, formatDate, parseDate } from "@/lib/settlements/format";
import type { BreachStatus, NoticeSource, PublicBreach } from "./types";

export const BREACHES_PATH = "/data-breaches";

export const STATUS_INFO: Record<BreachStatus, { label: string; short: string; tone: "neutral" | "warn" | "good" | "muted"; explain: string }> = {
  reported: {
    label: "No settlement yet",
    short: "Reported",
    tone: "neutral",
    explain:
      "The breach has been officially reported. We are not aware of a settlement. Lawsuits often follow large breaches, and settlements usually take one to three years.",
  },
  lawsuits_filed: {
    label: "Lawsuits filed",
    short: "Lawsuits filed",
    tone: "warn",
    explain:
      "Class action lawsuits have been filed over this breach. There is no settlement yet, and nothing to claim until one is approved by a court.",
  },
  settlement_pending: {
    label: "Settlement pending",
    short: "Settlement pending",
    tone: "warn",
    explain:
      "A settlement has been proposed but is not yet open for claims. Once a claim process opens, it will be listed here.",
  },
  settlement_open: {
    label: "Settlement open",
    short: "Settlement open",
    tone: "good",
    explain: "A settlement is open for claims. See who qualifies and the deadline below.",
  },
  settlement_closed: {
    label: "Settlement closed",
    short: "Closed",
    tone: "muted",
    explain: "A settlement was reached and its claim period has ended.",
  },
};

export const NOTICE_SOURCE_LABELS: Record<NoticeSource, string> = {
  company: "the company's own notice",
  state_ag: "a state attorney general's breach notice list",
  hhs: "the U.S. Department of Health and Human Services breach portal",
  sec: "an SEC filing",
  regulator: "a regulator's notice",
  court: "court records",
};

/** "May 2025" from the incident start, else the disclosure date, else the year. */
export function breachWhen(b: Pick<PublicBreach, "incident_start" | "disclosed_on" | "breach_year">): string | null {
  const d = parseDate(b.incident_start) ?? parseDate(b.disclosed_on);
  if (d) return d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return b.breach_year ? String(b.breach_year) : null;
}

/** "Columbia University data breach (May 2025)" */
export function breachTitle(b: Pick<PublicBreach, "company" | "incident_start" | "disclosed_on" | "breach_year">): string {
  const when = breachWhen(b);
  return `${b.company} data breach${when ? ` (${when})` : ""}`;
}

/** Anchor id on the company page, stable per breach. */
export function breachAnchor(b: Pick<PublicBreach, "id">): string {
  return `breach-${b.id.slice(0, 8)}`;
}

export function breachPath(b: Pick<PublicBreach, "company" | "id">): string {
  return `/breach/${companySlug(b.company)}#${breachAnchor(b)}`;
}

/** 870000 → "870,000"; 2400000 → "2.4 million". */
export function formatCount(n: number | null | undefined): string | null {
  if (!n || n <= 0) return null;
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `${m >= 100 ? Math.round(m) : Number(m.toFixed(1))} million`;
  }
  return n.toLocaleString("en-US");
}

export function disclosedLabel(b: Pick<PublicBreach, "disclosed_on">): string | null {
  return formatDate(b.disclosed_on);
}

export function incidentLabel(b: Pick<PublicBreach, "incident_start" | "incident_end">): string | null {
  const start = formatDate(b.incident_start);
  const end = formatDate(b.incident_end);
  if (start && end && start !== end) return `${start} to ${end}`;
  return start ?? end;
}

/** Newest disclosure first. */
export function sortBreaches(list: PublicBreach[]): PublicBreach[] {
  const key = (b: PublicBreach) => parseDate(b.disclosed_on)?.getTime() ?? parseDate(b.updated_at)?.getTime() ?? 0;
  return [...list].sort((a, b) => key(b) - key(a));
}

export function breachesForCompany(list: PublicBreach[], slug: string): PublicBreach[] {
  return sortBreaches(list.filter((b) => companySlug(b.company) === slug));
}

/** Can a visitor sign up to hear when a settlement opens? */
export function canWatch(b: Pick<PublicBreach, "status">): boolean {
  return b.status === "reported" || b.status === "lawsuits_filed" || b.status === "settlement_pending";
}

const has = (types: string[], ...words: string[]) =>
  types.some((t) => words.some((w) => t.toLowerCase().includes(w)));

/**
 * Practical steps matched to the kinds of data exposed. Free steps first.
 * Generic enough to be true for anyone affected; no promises.
 */
export function protectionSteps(b: Pick<PublicBreach, "data_types">): string[] {
  const types = b.data_types ?? [];
  const steps: string[] = [];
  if (has(types, "social security", "ssn", "tax", "passport", "driver", "government id", "date of birth")) {
    steps.push(
      "Freeze your credit at Equifax, Experian and TransUnion. It's free, and it stops new accounts being opened in your name.",
    );
    steps.push("Request an Identity Protection PIN from the IRS so no one else can file a tax return using your Social Security number.");
  }
  if (has(types, "bank", "account number", "card", "financial", "payment")) {
    steps.push("Check your bank and card statements for charges you don't recognize, and ask your bank about a new card number if card data was exposed.");
  }
  if (has(types, "medical", "health", "insurance", "diagnos", "treatment", "prescription")) {
    steps.push("Read the Explanation of Benefits letters from your health insurer and report any visits or treatments you didn't have.");
  }
  if (has(types, "password", "credential", "login")) {
    steps.push("Change the password for this account and anywhere you reused it, and turn on two-step sign-in.");
  }
  if (has(types, "email", "phone", "address", "name")) {
    steps.push("Expect targeted scam emails, texts and calls that mention this breach. Don't click links in them; go to the company's site directly.");
  }
  steps.push("If you get a breach notice letter, keep it. It often includes free credit monitoring and may help you prove you're eligible if a settlement opens.");
  return steps;
}

/** Joins data types into readable text: "names, addresses and Social Security numbers". */
export function dataTypesLabel(types: string[] | null | undefined): string | null {
  const list = (types ?? []).map((t) => t.trim()).filter(Boolean);
  if (list.length === 0) return null;
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}
