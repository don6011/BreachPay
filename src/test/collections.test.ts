import { describe, expect, it } from "vitest";
import site from "./fixtures/site.json";
import { COLLECTIONS, collectionMeta, collectionPath, findCollection, MIN_INDEXABLE } from "@/lib/settlements/collections";
import type { PublicSettlement } from "@/lib/settlements/types";
import { renderSite } from "@/prerender/entry";
import { buildLlmsTxt } from "@/prerender/llms";

// What the public query returns: published, non-demo rows.
const settlements = (site.settlements as Array<PublicSettlement & { is_demo?: boolean; verified?: boolean }>).filter(
  (s) => !s.is_demo && s.verified !== false && !["rejected", "pending_review", "pending"].includes(s.status),
);
const now = new Date("2026-12-29T12:00:00Z");

describe("settlement collections", () => {
  it("only lists open settlements with a no-documentation cash amount", () => {
    const picked = findCollection("no-proof-required")!.pick(settlements, now);
    expect(picked.map((s) => s.company)).toEqual(["Northwind Credit Union"]);
    expect(picked.every((s) => (s.payout_min ?? 0) > 0)).toBe(true);
  });

  it("ranks highest payouts by the documented-loss cap and skips closed ones", () => {
    const picked = findCollection("highest-payouts")!.pick(settlements, now);
    expect(picked[0].payout_max).toBeGreaterThanOrEqual(picked[picked.length - 1].payout_max ?? 0);
    expect(picked.some((s) => s.status === "closed")).toBe(false);
  });

  it("closing soon only includes deadlines within 30 days", () => {
    const soon = findCollection("closing-soon")!.pick(settlements, new Date("2027-01-20T00:00:00Z"));
    expect(soon.map((s) => s.company)).toContain("Northwind Credit Union");
    expect(findCollection("closing-soon")!.pick(settlements, now)).toHaveLength(0);
  });

  it("keeps thin lists out of search results", () => {
    const c = findCollection("no-proof-required")!;
    const meta = collectionMeta(c, c.pick(settlements, now));
    expect(c.pick(settlements, now).length).toBeLessThan(MIN_INDEXABLE);
    expect(meta.noindex).toBe(true);
    expect(meta.canonical).toMatch(/\/data-breach-settlements\/no-proof-required$/);
  });

  it("pre-renders every collection page and leaves noindexed ones out of llms.txt", () => {
    const pages = renderSite(site.settlements, now.toISOString(), site.breaches);
    for (const c of COLLECTIONS) expect(pages.some((p) => p.path === collectionPath(c))).toBe(true);
    const llms = buildLlmsTxt(pages, "https://breachpay.app");
    expect(llms).toMatch(/^# BreachPay/);
    expect(llms).toContain("https://breachpay.app/data-breach-settlements");
    for (const p of pages.filter((x) => x.meta.noindex)) expect(llms).not.toContain(`(https://breachpay.app${p.path})`);
  });
});
