import { Link } from "react-router-dom";
import { ArrowRight, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { breachPath, breachWhen, disclosedLabel, formatCount, STATUS_INFO } from "@/lib/breaches/format";
import type { BreachStatus, PublicBreach } from "@/lib/breaches/types";

const TONES: Record<(typeof STATUS_INFO)[BreachStatus]["tone"], string> = {
  good: "border-primary/30 bg-primary/10 text-primary",
  warn: "border-warning/30 bg-warning/10 text-warning",
  neutral: "border-border bg-muted text-foreground",
  muted: "border-border bg-muted/50 text-muted-foreground",
};

export function BreachStatusBadge({ status, className }: { status: BreachStatus; className?: string }) {
  const info = STATUS_INFO[status];
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium", TONES[info.tone], className)}>
      {info.label}
    </span>
  );
}

export function BreachCard({ breach }: { breach: PublicBreach }) {
  const count = formatCount(breach.records_exposed);
  const when = breachWhen(breach);
  const disclosed = disclosedLabel(breach);
  return (
    <Link
      to={breachPath(breach)}
      className="glass-card group flex h-full flex-col p-5 transition-colors hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{breach.company}</p>
        <BreachStatusBadge status={breach.status} className="shrink-0" />
      </div>
      <h3 className="mt-1 text-base font-semibold leading-snug group-hover:text-primary">
        {breach.company} data breach{when ? ` (${when})` : ""}
      </h3>
      {count && (
        <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Users className="h-3.5 w-3.5" aria-hidden /> About {count} people affected
        </p>
      )}
      <div className="mt-auto flex items-center justify-between gap-3 pt-4">
        <span className="text-xs text-muted-foreground">{disclosed ? `Reported ${disclosed}` : "Officially reported"}</span>
        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden />
      </div>
    </Link>
  );
}

export function BreachGrid({ breaches, columns = 3 }: { breaches: PublicBreach[]; columns?: 2 | 3 }) {
  return (
    <ul className={cn("grid gap-4 sm:grid-cols-2", columns === 3 && "lg:grid-cols-3")}>
      {breaches.map((b) => (
        <li key={b.id}>
          <BreachCard breach={b} />
        </li>
      ))}
    </ul>
  );
}
