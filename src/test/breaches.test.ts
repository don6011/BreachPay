import { describe, expect, it } from "vitest";
import site from "./fixtures/site.json";
import { breachFaqs, breachesHubMeta, companyPageMeta } from "@/lib/breaches/content";
import {
  breachPath,
  breachTitle,
  breachesForCompany,
  canWatch,
  dataTypesLabel,
  formatCount,
  protectionSteps,
  sortBreaches,
} from "@/lib/breaches/format";
import { cleanBreaches } from "@/lib/breaches/types";
import type { PublicSettlement } from "@/lib/settlements/types";
import { renderSite } from "@/prerender/entry";

const breaches = cleanBreaches(site.breaches);
const settlements = site.settlements as unknown as PublicSettlement[];
const now = new Date("2026-12-18T12:00:00Z");

describe("breach data", () => {
  it("drops rows with an unknown status and keeps only public fields", () => {
    expect(breaches).toHaveLength(2);
    expect(Object.keys(breaches[0])).not.toContain("notes_internal");
  });

  it("sorts newest disclosure first and groups by company", () => {
    expect(sortBreaches(breaches)[0].company).toBe("Tailspin Toys");
    expect(breachesForCompany(breaches, "northwind-credit-union")).toHaveLength(1);
  });

  it("formats titles, counts and data types", () => {
    const nw = breaches.find((b) => b.company === "Northwind Credit Union")!;
    expect(breachTitle(nw)).toBe("Northwind Credit Union data breach (February 2026)");
    expect(breachPath(nw)).toBe("/breach/northwind-credit-union#breach-b1111111");
    expect(formatCount(2_400_000)).toBe("2.4 million");
    expect(formatCount(870_000)).toBe("870,000");
    expect(formatCount(0)).toBeNull();
    expect(dataTypesLabel(["names", "emails", "passwords"])).toBe("names, emails and passwords");
  });

  it("only offers alerts while no settlement is open or closed", () => {
    expect(canWatch({ status: "reported" })).toBe(true);
    expect(canWatch({ status: "lawsuits_filed" })).toBe(true);
    expect(canWatch({ status: "settlement_open" })).toBe(false);
    expect(canWatch({ status: "settlement_closed" })).toBe(false);
  });

  it("matches protection steps to what was exposed", () => {
    const ssn = protectionSteps({ data_types: ["Social Security numbers"] }).join(" ");
    expect(ssn).toMatch(/Freeze your credit/);
    const pw = protectionSteps({ data_types: ["passwords"] }).join(" ");
    expect(pw).toMatch(/Change the password/);
    expect(pw).not.toMatch(/Freeze your credit/);
  });
});

describe("breach page text", () => {
  it("answers 'is there a settlement' from the record", () => {
    const tail = breachesForCompany(breaches, "tailspin-toys");
    expect(breachFaqs("Tailspin Toys", tail, [], now)[0].a).toMatch(/^Not yet\. Class action lawsuits have been filed/);
    const nw = breachesForCompany(breaches, "northwind-credit-union");
    const open = settlements.filter((s) => s.id === "11111111-aaaa-4aaa-8aaa-000000000001");
    expect(breachFaqs("Northwind Credit Union", nw, open, now)[0].a).toMatch(/^Yes\./);
  });

  it("builds indexable meta with FAQ schema for breach-only companies", () => {
    const meta = companyPageMeta("Tailspin Toys", [], breachesForCompany(breaches, "tailspin-toys"), now);
    expect(meta.noindex).toBe(false);
    expect(meta.title).toMatch(/^Tailspin Toys Data Breach/);
    expect(meta.description).toMatch(/870,000 people/);
    expect(meta.jsonLd.some((j) => j["@type"] === "FAQPage")).toBe(true);
    expect(breachesHubMeta(breaches).canonical).toMatch(/\/data-breaches$/);
  });
});

describe("pre-rendering with breaches", () => {
  const pages = renderSite(settlements, "2026-12-18T00:00:00.000Z", site.breaches);
  const byPath = new Map(pages.map((p) => [p.path, p]));

  it("adds the hub page and a page for a company that only has a breach", () => {
    expect(byPath.has("/data-breaches")).toBe(true);
    const tail = byPath.get("/breach/tailspin-toys");
    expect(tail).toBeDefined();
    expect(tail!.html).toContain("Email me if a settlement opens");
    expect(tail!.html).toContain("https://tailspin.example/security");
  });

  it("shows the linked open settlement inside the breach section, not an alert form", () => {
    const nw = byPath.get("/breach/northwind-credit-union")!;
    expect(nw.html).toContain("Open settlement");
    expect(nw.html).not.toContain("Email me if a settlement opens");
  });

  it("never renders the malformed row", () => {
    expect(pages.some((p) => p.html.includes("not-a-status"))).toBe(false);
    expect(byPath.has("/breach/bad")).toBe(false);
  });
});
