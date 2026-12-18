import { describe, expect, it } from "vitest";
import { passwordProblem, pwnedCount } from "@/lib/passwordCheck";

// SHA-1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
const rangeFor = (body: string, ok = true) =>
  (async (url: string) => {
    expect(url).toBe("https://api.pwnedpasswords.com/range/5BAA6");
    return new Response(body, { status: ok ? 200 : 503 });
  }) as unknown as typeof fetch;

describe("pwned password check", () => {
  it("finds a breached password by hash suffix", async () => {
    const f = rangeFor("0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:9659365\r\n");
    expect(await pwnedCount("password", f)).toBe(9659365);
  });

  it("returns 0 when the suffix is absent", async () => {
    expect(await pwnedCount("password", rangeFor("0018A45C4D1DEF81644B54AB7F969B88D65:1"))).toBe(0);
  });

  it("returns null when the service is unavailable", async () => {
    expect(await pwnedCount("password", rangeFor("", false))).toBeNull();
  });

  it("rejects short and breached passwords, allows when the check can't run", async () => {
    expect(await passwordProblem("short")).toMatch(/at least 8/);
    expect(await passwordProblem("password", rangeFor("1E4C9B93F3F0682250B6CF8331B7EE68FD8:5"))).toMatch(/known data breach/);
    expect(await passwordProblem("password", rangeFor("", false))).toBeNull();
  });
});
