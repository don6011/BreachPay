// Tells IndexNow search engines (Bing, Yandex, Seznam, Naver; Bing shares with
// DuckDuckGo, Yahoo and Copilot) which pages changed, right after a deploy.
//
// Reads dist/sitemap.xml and submits URLs whose <lastmod> is within the last
// two days, plus the hub pages. The key is public by design: the matching
// public/<key>.txt file proves we own the site.
//
// Usage: node scripts/indexnow.mjs   (SITE_URL from VITE_SITE_URL, default https://breachpay.app)
import fs from "node:fs/promises";
import path from "node:path";

const site = (process.env.VITE_SITE_URL || "https://breachpay.app").replace(/\/$/, "");
const host = new URL(site).host;
const all = process.argv.includes("--all");

const files = await fs.readdir("public");
const keyFile = files.find((f) => /^[a-f0-9]{32}\.txt$/.test(f));
if (!keyFile) {
  console.log("IndexNow: no key file in public/, skipping.");
  process.exit(0);
}
const key = keyFile.replace(".txt", "");

let xml;
try {
  xml = await fs.readFile(path.join("dist", "sitemap.xml"), "utf8");
} catch {
  console.log("IndexNow: no dist/sitemap.xml, skipping.");
  process.exit(0);
}

const cutoff = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
const hubs = new Set([`${site}/`, `${site}/data-breach-settlements`, `${site}/data-breaches`]);
const urls = [...xml.matchAll(/<url><loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod><\/url>/g)]
  .filter(([, loc, lastmod]) => all || lastmod >= cutoff || hubs.has(loc) || loc.startsWith(`${site}/data-breach-settlements/`))
  .map(([, loc]) => loc.replace(/&amp;/g, "&"))
  .filter((loc) => new URL(loc).host === host)
  .slice(0, 10_000);

if (urls.length === 0) {
  console.log("IndexNow: nothing changed recently.");
  process.exit(0);
}

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host, key, keyLocation: `${site}/${keyFile}`, urlList: urls }),
});
// 200/202 = accepted. Anything else is logged but never fails the deploy.
console.log(`IndexNow: submitted ${urls.length} URL(s), HTTP ${res.status}`);
