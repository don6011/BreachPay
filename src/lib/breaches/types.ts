/**
 * The public shape of a Breach Watch entry: only columns visitors may read
 * (the database grants exactly these to anonymous users).
 */
export type BreachStatus =
  | "reported"
  | "lawsuits_filed"
  | "settlement_pending"
  | "settlement_open"
  | "settlement_closed";

export type NoticeSource = "company" | "state_ag" | "hhs" | "sec" | "regulator" | "court";

export interface PublicBreach {
  id: string;
  name: string;
  company: string;
  breach_year: number | null;
  data_types: string[] | null;
  records_exposed: number | null;
  status: BreachStatus;
  disclosed_on: string | null;
  incident_start: string | null;
  incident_end: string | null;
  summary: string | null;
  notice_url: string | null;
  notice_source: NoticeSource | null;
  lawsuit_summary: string | null;
  settlement_id: string | null;
  last_checked_at: string | null;
  updated_at: string;
}

const COLUMNS: Array<keyof PublicBreach> = [
  "id",
  "name",
  "company",
  "breach_year",
  "data_types",
  "records_exposed",
  "status",
  "disclosed_on",
  "incident_start",
  "incident_end",
  "summary",
  "notice_url",
  "notice_source",
  "lawsuit_summary",
  "settlement_id",
  "last_checked_at",
  "updated_at",
];

export const PUBLIC_BREACH_COLUMNS = COLUMNS.join(",");

const STATUSES: BreachStatus[] = ["reported", "lawsuits_filed", "settlement_pending", "settlement_open", "settlement_closed"];

/** Keeps only public fields and drops rows that don't look like a breach entry. */
export function cleanBreaches(rows: unknown): PublicBreach[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .filter((r) => typeof r.id === "string" && typeof r.company === "string" && typeof r.name === "string")
    .filter((r) => STATUSES.includes(r.status as BreachStatus))
    .map((r) => Object.fromEntries(COLUMNS.map((c) => [c, r[c] ?? null])) as unknown as PublicBreach);
}
