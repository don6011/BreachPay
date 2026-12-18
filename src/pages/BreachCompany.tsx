import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LoadError, PageSpinner, PublicLayout } from "@/components/public/PublicLayout";
import { SettlementGrid } from "@/components/public/SettlementCard";
import { BreachDetail } from "@/components/public/BreachDetail";
import { FaqList } from "@/components/public/FaqList";
import { breachFaqs, companyPageMeta } from "@/lib/breaches/content";
import { usePublicBreaches } from "@/lib/breaches/data";
import { BREACHES_PATH, breachesForCompany } from "@/lib/breaches/format";
import { filterCompany, usePublicSettlements } from "@/lib/settlements/data";
import { DIRECTORY_PATH, isOpen, sortByDeadline } from "@/lib/settlements/format";
import { useSeo } from "@/lib/useSeo";

/** Turns "acme-bank" into "Acme Bank" for the brief moment before data arrives. */
function titleFromSlug(slug: string) {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

const BreachCompany = () => {
  const { company: slug = "" } = useParams<{ company: string }>();
  const settlementsQ = usePublicSettlements();
  const breachesQ = usePublicBreaches();

  const all = settlementsQ.data ?? [];
  const breaches = breachesForCompany(breachesQ.data ?? [], slug);
  const linkedIds = new Set(breaches.map((b) => b.settlement_id).filter((id): id is string => !!id));
  const list = sortByDeadline(all.filter((s) => filterCompany([s], slug).length > 0 || linkedIds.has(s.id)));
  const byId = new Map(all.map((s) => [s.id, s]));
  const company = breaches[0]?.company ?? list[0]?.company ?? titleFromSlug(slug);

  // Settlements already shown inside a breach section aren't repeated below.
  const rest = list.filter((s) => !linkedIds.has(s.id));
  const open = rest.filter((s) => isOpen(s));
  const closed = rest.filter((s) => !isOpen(s));

  const isLoading = settlementsQ.isLoading || breachesQ.isLoading;
  const empty = list.length === 0 && breaches.length === 0;
  useSeo(isLoading || (settlementsQ.isError && breaches.length === 0) ? null : companyPageMeta(company, list, breaches));
  const faqs = breachFaqs(company, breaches, list);

  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
          <Link to="/" className="hover:text-foreground">Home</Link>
          <span className="mx-2" aria-hidden>/</span>
          {breaches.length > 0 ? (
            <Link to={BREACHES_PATH} className="hover:text-foreground">Data breaches</Link>
          ) : (
            <Link to={DIRECTORY_PATH} className="hover:text-foreground">Data breach settlements</Link>
          )}
          <span className="mx-2" aria-hidden>/</span>
          <span className="text-foreground">{company}</span>
        </nav>

        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
          {breaches.length > 0 ? `${company} data breach: settlement and lawsuit status` : `${company} data breach settlements`}
        </h1>

        {isLoading ? (
          <PageSpinner />
        ) : settlementsQ.isError && breaches.length === 0 ? (
          <LoadError onRetry={() => settlementsQ.refetch()} />
        ) : empty ? (
          <div className="mt-8 max-w-xl">
            <p className="text-muted-foreground">
              We don't have a breach or settlement on record for {company}. That doesn't mean there isn't one: we only
              publish breaches that have an official notice, and settlements after they have been reviewed.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild className="rounded-xl">
                <Link to={DIRECTORY_PATH}>Browse open settlements</Link>
              </Button>
              <Button asChild variant="outline" className="rounded-xl">
                <Link to={BREACHES_PATH}>Recent data breaches</Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            {breaches.length === 0 && (
              <p className="mt-3 max-w-2xl text-muted-foreground">
                {open.length > 0
                  ? `${open.length} settlement${open.length === 1 ? "" : "s"} involving ${company} ${open.length === 1 ? "is" : "are"} open for claims. Filing is free and done on the official settlement site.`
                  : `No ${company} settlement on record is open for claims right now. Closed claim periods are listed below for reference.`}
              </p>
            )}

            {breaches.length > 0 && (
              <div className="mt-8 space-y-14">
                {breaches.map((b) => (
                  <BreachDetail key={b.id} breach={b} settlement={b.settlement_id ? byId.get(b.settlement_id) ?? null : null} />
                ))}
              </div>
            )}

            {open.length > 0 && (
              <section className="mt-12" aria-labelledby="open-heading">
                <h2 id="open-heading" className="mb-4 text-xl font-semibold">
                  {breaches.length > 0 ? `Other open ${company} settlements` : "Open for claims"}
                </h2>
                <SettlementGrid settlements={open} />
              </section>
            )}

            {closed.length > 0 && (
              <section className="mt-10" aria-labelledby="closed-heading">
                <h2 id="closed-heading" className="mb-4 text-xl font-semibold">Closed</h2>
                <SettlementGrid settlements={closed} />
              </section>
            )}

            {faqs.length > 0 && (
              <section className="mt-14 max-w-3xl" aria-labelledby="faq-heading">
                <h2 id="faq-heading" className="mb-4 text-xl font-semibold">Questions about the {company} breach</h2>
                <FaqList faqs={faqs} />
              </section>
            )}
          </>
        )}
      </div>
    </PublicLayout>
  );
};

export default BreachCompany;
