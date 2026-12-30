import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PageSpinner, PublicLayout } from "@/components/public/PublicLayout";
import { BreachGrid } from "@/components/public/BreachCard";
import { EmailSignup } from "@/components/public/EmailSignup";
import { breachesHubMeta } from "@/lib/breaches/content";
import { usePublicBreaches } from "@/lib/breaches/data";
import type { BreachStatus, PublicBreach } from "@/lib/breaches/types";
import { DIRECTORY_PATH } from "@/lib/settlements/format";
import { useSeo } from "@/lib/useSeo";
import { cn } from "@/lib/utils";

type Filter = "all" | "waiting" | "lawsuits" | "open" | "closed";

const FILTERS: Array<{ id: Filter; label: string; match: (s: BreachStatus) => boolean }> = [
  { id: "all", label: "All", match: () => true },
  { id: "waiting", label: "No settlement yet", match: (s) => s === "reported" },
  { id: "lawsuits", label: "In court or pending", match: (s) => s === "lawsuits_filed" || s === "settlement_pending" },
  { id: "open", label: "Settlement open", match: (s) => s === "settlement_open" },
  { id: "closed", label: "Settlement closed", match: (s) => s === "settlement_closed" },
];

function matches(b: PublicBreach, q: string) {
  const hay = `${b.company} ${b.name}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}

const Breaches = () => {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const filter = (FILTERS.some((f) => f.id === params.get("show")) ? params.get("show") : "all") as Filter;
  const { data, isLoading } = usePublicBreaches();
  const all = useMemo(() => data ?? [], [data]);
  useSeo(isLoading ? null : breachesHubMeta(all));

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f.id, all.filter((b) => f.match(b.status)).length])) as Record<Filter, number>,
    [all],
  );
  const visible = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter)!;
    return all.filter((b) => f.match(b.status) && matches(b, q));
  }, [all, filter, q]);

  const update = (key: string, value: string, fallback: string) => {
    const next = new URLSearchParams(params);
    if (!value || value === fallback) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
          <Link to="/" className="hover:text-foreground">Home</Link>
          <span className="mx-2" aria-hidden>/</span>
          <span className="text-foreground">Data breaches</span>
        </nav>

        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Recent data breaches</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Officially reported breaches, what was exposed, and whether there's a settlement yet. Most settlements come one
          to three years after a breach. Follow one and we'll email you if a settlement opens.
        </p>

        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by status">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => update("show", f.id, "all")}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm transition-colors",
                  filter === f.id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label} <span className="ml-1 text-xs opacity-70">{counts[f.id] ?? 0}</span>
              </button>
            ))}
          </div>
          <div className="relative sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <label htmlFor="breach-search" className="sr-only">Search breaches by company</label>
            <Input
              id="breach-search"
              type="search"
              value={q}
              onChange={(e) => update("q", e.target.value, "")}
              placeholder="Search by company name"
              className="h-10 rounded-xl pl-9"
            />
          </div>
        </div>

        <div className="mt-8">
          {isLoading ? (
            <PageSpinner />
          ) : visible.length > 0 ? (
            <BreachGrid breaches={visible} />
          ) : (
            <div className="glass-card p-8 text-center">
              <p className="font-medium">{q ? `No breaches match “${q}”.` : "No breaches to show here right now."}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                We only list breaches that have an official notice. Looking for money you can claim now?{" "}
                <Link to={DIRECTORY_PATH} className="text-primary hover:underline">See open settlements</Link>.
              </p>
            </div>
          )}
        </div>

        <section className="mt-14 grid gap-8 lg:grid-cols-2" aria-labelledby="how-heading">
          <div>
            <h2 id="how-heading" className="text-xl font-semibold">How we list breaches</h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground">
              <li>Every breach links to an official notice: the company's own statement, a state attorney general's breach list, the federal health breach portal or an SEC filing.</li>
              <li>We report what the notice says. We don't estimate payouts before a settlement states them.</li>
              <li>When a settlement opens, the breach links to it and everyone following it gets one email.</li>
            </ul>
            <p className="mt-4 text-sm">
              <Link to={DIRECTORY_PATH} className="text-primary hover:underline">Browse settlements open for claims</Link>
            </p>
          </div>
          <EmailSignup
            kind="weekly"
            title="Get the weekly update"
            description="New settlements and upcoming claim deadlines, once a week. No account needed."
          />
        </section>
      </div>
    </PublicLayout>
  );
};

export default Breaches;
