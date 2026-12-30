import { useMemo } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { EmailSignup } from "@/components/public/EmailSignup";
import { FaqList } from "@/components/public/FaqList";
import { LoadError, PageSpinner, PublicLayout } from "@/components/public/PublicLayout";
import { SettlementGrid } from "@/components/public/SettlementCard";
import { COLLECTIONS, collectionMeta, collectionPath, findCollection } from "@/lib/settlements/collections";
import { usePublicSettlements } from "@/lib/settlements/data";
import { DIRECTORY_PATH } from "@/lib/settlements/format";
import { useSeo } from "@/lib/useSeo";
import { cn } from "@/lib/utils";

const SettlementCollection = () => {
  const { collection: slug } = useParams<{ collection: string }>();
  const c = findCollection(slug);
  const { data, isLoading, isError, refetch } = usePublicSettlements();
  const picked = useMemo(() => (c && data ? c.pick(data, new Date()) : []), [c, data]);
  useSeo(c && !isLoading && !isError ? collectionMeta(c, picked) : null);

  if (!c) return <Navigate to={DIRECTORY_PATH} replace />;

  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
          <Link to="/" className="hover:text-foreground">Home</Link>
          <span className="mx-2" aria-hidden>/</span>
          <Link to={DIRECTORY_PATH} className="hover:text-foreground">Data breach settlements</Link>
          <span className="mx-2" aria-hidden>/</span>
          <span className="text-foreground">{c.label}</span>
        </nav>

        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">{c.h1}</h1>
        <p className="mt-3 max-w-3xl text-muted-foreground">{c.intro}</p>

        <nav aria-label="Other lists" className="mt-6 flex flex-wrap gap-2">
          <Link to={DIRECTORY_PATH} className="rounded-full border border-border px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground">
            All open settlements
          </Link>
          {COLLECTIONS.map((o) => (
            <Link
              key={o.slug}
              to={collectionPath(o)}
              aria-current={o.slug === c.slug ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm",
                o.slug === c.slug ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {o.label}
            </Link>
          ))}
        </nav>

        <div className="mt-8">
          {isLoading ? (
            <PageSpinner />
          ) : isError ? (
            <LoadError onRetry={() => refetch()} />
          ) : picked.length > 0 ? (
            <SettlementGrid settlements={picked} />
          ) : (
            <div className="glass-card p-8 text-center">
              <p className="font-medium">{c.empty}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                <Link to={DIRECTORY_PATH} className="text-primary hover:underline">Browse all open settlements</Link>, or get the weekly email below.
              </p>
            </div>
          )}
        </div>

        <section className="mt-14 grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="mb-4 text-xl font-semibold">Questions</h2>
            <FaqList faqs={c.faqs(picked)} />
          </div>
          <EmailSignup
            kind="weekly"
            title="Get new settlements every week"
            description="New settlements and upcoming deadlines in one short email. No account needed."
          />
        </section>
      </div>
    </PublicLayout>
  );
};

export default SettlementCollection;
