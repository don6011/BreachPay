import {
  CalendarDays,
  ExternalLink,
  FileText,
  Gavel,
  ShieldCheck,
  Users,
} from "lucide-react";
import { EmailSignup } from "@/components/public/EmailSignup";
import { PartnerOffers } from "@/components/PartnerOffers";
import { BreachStatusBadge } from "@/components/public/BreachCard";
import { SettlementCard } from "@/components/public/SettlementCard";
import {
  breachAnchor,
  breachTitle,
  canWatch,
  dataTypesLabel,
  disclosedLabel,
  formatCount,
  incidentLabel,
  NOTICE_SOURCE_LABELS,
  protectionSteps,
  STATUS_INFO,
} from "@/lib/breaches/format";
import type { PublicBreach } from "@/lib/breaches/types";
import { formatDate, hostname, isOpen } from "@/lib/settlements/format";
import type { PublicSettlement } from "@/lib/settlements/types";

function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Users;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <Icon
        className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
        aria-hidden
      />
      <div>
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </dt>
        <dd className="mt-0.5 text-sm">{children}</dd>
      </div>
    </div>
  );
}

/**
 * Everything on record about one breach, plus what to do next: file a claim if
 * a linked settlement is open, otherwise sign up to hear when one opens.
 */
export function BreachDetail({
  breach,
  settlement,
}: {
  breach: PublicBreach;
  settlement?: PublicSettlement | null;
}) {
  const info = STATUS_INFO[breach.status];
  const count = formatCount(breach.records_exposed);
  const incident = incidentLabel(breach);
  const disclosed = disclosedLabel(breach);
  const exposed = dataTypesLabel(breach.data_types);
  const openSettlement = settlement && isOpen(settlement) ? settlement : null;
  const checked = formatDate(breach.last_checked_at ?? breach.updated_at);
  const anchor = breachAnchor(breach);
  const cta = openSettlement ? (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Open settlement
      </h3>
      <SettlementCard settlement={openSettlement} />
    </div>
  ) : canWatch(breach) ? (
    <EmailSignup
      kind="breach"
      breachId={breach.id}
      title="Email me if a settlement opens"
      description={`One email if a settlement opens for the ${breach.company} breach, with the deadline and where to file. Nothing else.`}
    />
  ) : breach.status === "settlement_closed" && !settlement ? (
      <EmailSignup
        kind="weekly"
        title="Don't miss the next one"
        description="This claim period has ended. Get one email a week with settlements you can still file, and their deadlines."
      />
    ) : settlement ? (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Settlement
      </h3>
      <SettlementCard settlement={settlement} />
    </div>
  ) : null;

  return (
    <article
      id={anchor}
      className="scroll-mt-24"
      aria-labelledby={`${anchor}-title`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2
          id={`${anchor}-title`}
          className="text-2xl font-semibold tracking-tight"
        >
          {breachTitle(breach)}
        </h2>
        <BreachStatusBadge
          status={openSettlement ? "settlement_open" : breach.status}
        />
      </div>
      <p className="mt-2 max-w-3xl text-muted-foreground">
        {openSettlement ? STATUS_INFO.settlement_open.explain : info.explain}
      </p>

      {/* DOM order is facts, call to action, details, so phones show the sign-up early. */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
        <dl className="glass-card grid gap-5 p-5 sm:grid-cols-2 lg:col-start-1 lg:row-start-1">
          {disclosed && (
            <Fact icon={CalendarDays} label="Reported">
              {disclosed}
            </Fact>
          )}
          {incident && (
            <Fact icon={CalendarDays} label="When it happened">
              {incident}
            </Fact>
          )}
          {count && (
            <Fact icon={Users} label="People affected">
              About {count}
            </Fact>
          )}
          {exposed && (
            <Fact icon={FileText} label="Information exposed">
              {exposed}
            </Fact>
          )}
        </dl>

        {cta && (
          <aside className="space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            {cta}
          </aside>
        )}

        <div className="space-y-6 lg:col-start-1 lg:row-start-2">
          {breach.summary && (
            <section aria-label="What happened">
              <h3 className="text-lg font-semibold">What happened</h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">
                {breach.summary}
              </p>
            </section>
          )}

          {breach.lawsuit_summary && (
            <section aria-label="Lawsuits">
              <h3 className="flex items-center gap-2 text-lg font-semibold">
                <Gavel className="h-4 w-4 text-muted-foreground" aria-hidden />{" "}
                Lawsuits
              </h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">
                {breach.lawsuit_summary}
              </p>
            </section>
          )}

          <section aria-label="What to do now">
            <h3 className="flex items-center gap-2 text-lg font-semibold">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden /> What
              to do now
            </h3>
            <ul className="mt-3 space-y-2">
              {protectionSteps(breach).map((step) => (
                <li
                  key={step}
                  className="flex gap-2 text-sm leading-relaxed text-muted-foreground"
                >
                  <span
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                    aria-hidden
                  />
                  {step}
                </li>
              ))}
            </ul>
          </section>

          <PartnerOffers placement="breach_page" heading="Services that can help" />

          {breach.notice_url && (
            <p className="text-sm text-muted-foreground">
              Source:{" "}
              <a
                href={breach.notice_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                official notice
                {hostname(breach.notice_url)
                  ? ` (${hostname(breach.notice_url)})`
                  : ""}
                <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
              {breach.notice_source
                ? `, from ${NOTICE_SOURCE_LABELS[breach.notice_source]}`
                : ""}
              .{checked ? ` Last checked ${checked}.` : ""}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
