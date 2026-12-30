import type { ReactNode } from "react";
import type { Decision } from "../provider";
import { providers } from "../router";
import { type MockLocale, type MockSession, returnPath } from "./links";
import { mockStrings } from "./strings";

type Props = { locale: MockLocale; session: MockSession };

const button =
  "inline-flex min-h-12 items-center justify-center rounded-full px-5 text-base font-semibold transition-colors";
const styles: Record<Decision, string> = {
  approve: `${button} bg-lagoon-700 text-white shadow-soft hover:bg-lagoon-800`,
  cancel: `${button} border border-lagoon-700 bg-white text-lagoon-800 hover:bg-lagoon-50`,
};

/** A GET form: the provider sends the guest back to the site's return page with its own query, as real ones do. */
function DecisionForm({
  locale,
  session,
  decision,
  className = "",
}: Props & { decision: Decision; className?: string }) {
  const query = providers[session.method].returnQuery(session.session, session.amountYen, decision);
  return (
    <form method="get" action={returnPath(locale, session.bookingId)} className={className}>
      {Object.entries(query).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" data-decision={decision} className={`${styles[decision]} w-full`}>
        {mockStrings[locale][decision]}
      </button>
    </form>
  );
}

/** Cancel and Approve, for the page and for a phone's bottom bar. */
export function MockProviderActions(props: Props & { className?: string }) {
  return (
    <div className={["flex items-center gap-3", props.className].filter(Boolean).join(" ")}>
      <DecisionForm {...props} decision="cancel" className="flex-1" />
      <DecisionForm {...props} decision="approve" className="flex-1" />
    </div>
  );
}

/** The stand-in provider page. `amount` is the site's own tax-inclusive price display. */
export function MockProviderPage({ amount, ...props }: Props & { amount: ReactNode }) {
  const { locale, session } = props;
  const t = mockStrings[locale];
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:py-16">
      <section
        aria-labelledby="mock-provider-title"
        className="overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-lift"
      >
        <p className="bg-sand-100 px-6 py-3 text-sm font-semibold text-sand-700">{t.testMode}</p>
        <div className="space-y-6 px-6 py-6">
          <div className="flex items-center gap-4">
            <span
              aria-hidden="true"
              className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-lagoon-50 text-xl font-bold text-lagoon-800"
            >
              {t.title[session.method].slice(0, 1)}
            </span>
            <h1 id="mock-provider-title" className="text-2xl font-bold">
              {t.title[session.method]}
            </h1>
          </div>
          <p className="text-ink-600">{t.prompt[session.method]}</p>
          <dl className="divide-y divide-sand-200 rounded-xl border border-sand-200">
            <div className="flex items-baseline justify-between gap-4 px-4 py-3">
              <dt className="text-sm text-ink-600">{t.merchant}</dt>
              <dd className="font-semibold">Araha Stay</dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
              <dt className="text-sm text-ink-600">{t.amount}</dt>
              <dd>{amount}</dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
              <dt className="text-sm text-ink-600">{t.paymentId}</dt>
              <dd className="font-mono text-sm break-all text-ink-900">{session.session}</dd>
            </div>
          </dl>
          <MockProviderActions {...props} className="hidden md:flex" />
          <p className="text-sm text-ink-600">{t.afterwards}</p>
        </div>
      </section>
    </div>
  );
}
