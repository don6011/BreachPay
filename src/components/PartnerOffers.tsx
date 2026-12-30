import { ExternalLink, Fingerprint, KeyRound, LineChart, UserX } from "lucide-react";
import { Link } from "react-router-dom";
import { DISCLOSURE_PATH, liveOffers, type OfferCategory } from "@/config/offers";

const ICONS: Record<OfferCategory, typeof UserX> = {
  data_removal: UserX,
  identity_protection: Fingerprint,
  credit_monitoring: LineChart,
  password_manager: KeyRound,
};

type Props = {
  /** Where the box is shown (used for the heading id). */
  placement: "scan_results" | "settlement_page" | "claim_filed" | "breach_page";
  heading?: string;
  categories?: OfferCategory[];
  className?: string;
};

/**
 * Labeled partner offers. Renders nothing until at least one offer in
 * src/config/offers.ts has a link, so the site never shows an empty or fake box.
 */
export function PartnerOffers({ placement, heading = "Protect yourself after a breach", categories, className = "" }: Props) {
  const offers = liveOffers(categories);
  if (offers.length === 0) return null;

  return (
    <section className={`glass-card p-6 ${className}`} aria-labelledby={`offers-${placement}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`offers-${placement}`} className="text-lg font-semibold">
          {heading}
        </h2>
        <span className="rounded-full border border-border px-2 py-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">
          Paid links
        </span>
      </div>

      <ul className="mt-4 space-y-4">
        {offers.map((o) => {
          const Icon = ICONS[o.category];
          return (
            <li key={o.id} className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                  <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-medium">{o.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{o.why}</p>
                </div>
              </div>
              <a
                href={o.url}
                target="_blank"
                rel="sponsored noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-border px-3 py-2 text-sm font-medium hover:bg-muted sm:ml-4"
              >
                {o.cta}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </li>
          );
        })}
      </ul>

      <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
        BreachPay may earn a commission if you sign up through these links, at no extra cost to you. It never affects
        which settlements we list. You can also freeze your credit for free at Equifax, Experian and TransUnion.{" "}
        <Link to={DISCLOSURE_PATH} className="underline underline-offset-4 hover:text-foreground">
          How we make money
        </Link>
      </p>
    </section>
  );
}
