/**
 * Checks a password against Have I Been Pwned's list of breached passwords
 * using k-anonymity: only the first 5 characters of the SHA-1 hash leave the
 * browser, never the password. Free and keyless (api.pwnedpasswords.com).
 *
 * Returns how many times the password appears in known breaches, or null if
 * the check could not run (offline, blocked), in which case callers let the
 * password through rather than lock people out.
 */
export async function pwnedCount(password: string, fetchImpl: typeof fetch = fetch): Promise<number | null> {
  try {
    const bytes = new TextEncoder().encode(password);
    const digest = await crypto.subtle.digest("SHA-1", bytes);
    const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetchImpl(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true" },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    for (const line of (await res.text()).split("\n")) {
      const [s, count] = line.trim().split(":");
      if (s === suffix) return Number(count) || 0;
    }
    return 0;
  } catch {
    return null;
  }
}

export const MIN_PASSWORD_LENGTH = 8;

/** Error message for a password that should be refused, or null if it's acceptable. */
export async function passwordProblem(password: string, fetchImpl?: typeof fetch): Promise<string | null> {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  const count = await pwnedCount(password, fetchImpl);
  if (count && count > 0) {
    return "This password has appeared in a known data breach, so attackers already have it. Please choose a different one.";
  }
  return null;
}
