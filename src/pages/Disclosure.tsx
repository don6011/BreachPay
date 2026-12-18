import { Link } from "react-router-dom";
import { LegalPage, LegalSection } from "@/components/public/LegalPage";
import { DISCLOSURE_PATH, OFFERS, liveOffers } from "@/config/offers";
import type { PageMeta } from "@/lib/settlements/content";
import { SITE_NAME, SITE_URL } from "@/lib/settlements/format";

export const DISCLOSURE_META: PageMeta = {
  title: `How We Make Money | ${SITE_NAME}`,
  description:
    "BreachPay is free. Some pages show labeled links to privacy and identity-protection services, and BreachPay may earn a commission if you sign up.",
  canonical: `${SITE_URL}${DISCLOSURE_PATH}`,
  jsonLd: [],
};

const Disclosure = () => {
  const live = liveOffers();
  return (
    <LegalPage meta={DISCLOSURE_META} title="How BreachPay makes money" updated="December 17, 2026">
      <LegalSection heading="The short version">
        <p>
          BreachPay is free to use. Some pages show links to privacy and identity-protection services, marked
          <strong> Paid links</strong>. If you sign up through one, the company may pay BreachPay a commission. You pay
          the same price either way.
        </p>
      </LegalSection>

      <LegalSection heading="What commissions never change">
        <ul>
          <li>Which settlements are listed, the order they appear in, or the deadlines and payouts we show.</li>
          <li>Whether a settlement page links to the official claim site. Filing a claim is always free.</li>
          <li>Your settlement money. BreachPay never receives, holds or takes a cut of any settlement payment.</li>
        </ul>
        <p>
          No company pays to be listed as a settlement, and we do not accept payment from law firms or settlement
          administrators.
        </p>
      </LegalSection>

      <LegalSection heading="Which companies">
        {live.length > 0 ? (
          <p>We currently have affiliate links with: {live.map((o) => o.partner).join(", ")}.</p>
        ) : (
          <p>We do not have any active affiliate links right now.</p>
        )}
        <p>
          We only link to kinds of services that help after a breach: removing your details from data broker sites,
          identity and credit monitoring, and password managers.
          {OFFERS.length > 0 && " We describe what each kind of service does rather than ranking companies."}
        </p>
      </LegalSection>

      <LegalSection heading="Free things you can do first">
        <ul>
          <li>Freeze your credit at Equifax, Experian and TransUnion. It is free and stops new accounts in your name.</li>
          <li>Change any password that appeared in a breach, and turn on two-step sign-in where you can.</li>
          <li>
            Check whether a settlement covers you and file directly on the official site. See the{" "}
            <Link to="/data-breach-settlements" className="text-primary hover:underline">
              open settlements
            </Link>
            .
          </li>
        </ul>
      </LegalSection>
    </LegalPage>
  );
};

export default Disclosure;
