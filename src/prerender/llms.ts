export interface LlmsPage {
  path: string;
  meta: { title: string; description: string; noindex?: boolean };
}

/**
 * llms.txt: a short plain-text guide to the site for AI assistants and AI
 * search (llmstxt.org). Lists every indexable page with its description.
 */
export function buildLlmsTxt(pages: LlmsPage[], siteUrl: string): string {
  const indexable = pages.filter((p) => !p.meta.noindex);
  const group = (test: (path: string) => boolean) => indexable.filter((p) => test(p.path));
  const line = (p: LlmsPage) => `- [${p.meta.title.replace(/\s*\|\s*BreachPay$/, "")}](${siteUrl}${p.path === "/" ? "/" : p.path}): ${p.meta.description}`;
  const section = (title: string, list: LlmsPage[]) => (list.length ? [`## ${title}`, "", ...list.map(line), ""] : []);
  return [
    "# BreachPay",
    "",
    "> Free directory of open data breach class action settlements and officially reported data breaches. Each settlement lists the claim deadline, who qualifies and the payout stated in the official notice, with a link to file on the official settlement website. Filing is always free. BreachPay is not a law firm and does not file claims.",
    "",
    "Every settlement is checked against its official settlement website, and every breach links to an official notice (company statement, state attorney general filing, HHS breach portal or SEC filing). Payout figures are only shown when the official notice states them.",
    "",
    ...section("Main pages", group((x) => x === "/" || x === "/data-breach-settlements" || x === "/data-breaches")),
    ...section("Settlement lists", group((x) => x.startsWith("/data-breach-settlements/"))),
    ...section("Open and recent settlements", group((x) => x.startsWith("/settlement/"))),
    ...section("Breaches by company", group((x) => x.startsWith("/breach/"))),
    ...section("About", group((x) => ["/help", "/how-we-make-money", "/privacy", "/terms", "/pricing"].includes(x))),
  ].join("\n");
}
